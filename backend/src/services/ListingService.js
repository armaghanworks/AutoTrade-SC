'use strict';
const fs = require('fs');
const path = require('path');
const v = require('../utils/validators');
const vehicleView = require('../utils/vehicleView');
const ProximitySorter = require('../utils/ProximitySorter');
const { parseCoords } = require('../utils/geo');
const { floorBounds } = require('../utils/negotiation');
const rental = require('../utils/rental');
const { parseDay, diffDays } = require('../utils/dates');
const { isFree } = require('../utils/availability');
const VehicleFactory = require('../models/VehicleFactory');
const { ValidationError, ForbiddenError, NotFoundError, ConflictError } = require('../errors');

const MAX_OPEN_ADS = 10; // BR-9

// BR-2: the only allowed status changes, kept in one Map so the rules are easy to read and change.
const TRANSITIONS = new Map([
  ['PENDING', ['ACTIVE', 'REJECTED']],
  ['ACTIVE', ['SOLD', 'INACTIVE']],   // INACTIVE = the seller or admin hid the ad
  ['INACTIVE', ['ACTIVE', 'SOLD']],   // seller can show self-hidden ads; admin-deactivated ads need admin approval
  ['SOLD', []],
  ['REJECTED', []],
]);

class ListingService {
  constructor({ vehicleRepo, lookupRepo, offerRepo, notificationService, bookingService, phoneService, uploadDir }) {
    this.phone = phoneService; // the owner's number is private: see PhoneService
    this.vehicles = vehicleRepo;
    this.bookings = bookingService; // rentals: availability and what happens to bookings when an ad is hidden or deleted
    this.lookup = lookupRepo;
    this.offers = offerRepo;
    this.notifications = notificationService;
    this.uploadDir = uploadDir;
  }

  // ---------- helpers ----------
  async #ownedRow(user, id) {
    const row = await this.vehicles.findRowById(v.id(id, 'Vehicle id'));
    if (!row) throw new NotFoundError('Vehicle not found.');
    if (row.owner_id !== user.id) throw new ForbiddenError('Only the owner can change this ad.');
    return row;
  }
  #blank(x) { return x === undefined || x === null || x === ''; }
  #removePhoto(url) {
    if (url && url.startsWith('/uploads/vehicles/')) fs.unlink(path.join(this.uploadDir, 'vehicles', path.basename(url)), () => {});
  }
  // Validates the form and builds the right Car or Bike (polymorphic validation, BR-5).
  // forceType: when editing, the ad keeps the type it was posted with.
  async #buildVehicle(user, input, photoUrl, id = null, forceType = null) {
    const listingType = forceType || v.oneOf(String(input.listingType || 'SALE').toUpperCase(), 'Listing type', rental.LISTING_TYPES);
    const isRent = listingType === 'RENT';
    const category = await this.lookup.categoryByName(v.oneOf(input.category, 'Category', ['Car', 'Bike']));
    const location = await this.lookup.locationById(v.id(input.locationId, 'Location'));
    if (!location) throw new ValidationError('Choose a location from the list.', 'locationId');
    const data = {
      id, ownerId: user.id, categoryId: category.id, locationId: location.id,
      title: v.string(input.title, 'Title', { min: 3, max: 120 }),
      brand: v.string(input.brand, 'Brand', { max: 60 }),
      model: v.string(input.model, 'Model', { max: 60 }),
      year: v.number(input.year, 'Year', { integer: true }),
      listingType,
      // Sale ads carry a price and a hidden lowest price; rental ads carry a price per day and the shortest / longest booking.
      price: isRent ? undefined : v.number(input.price, 'Price', { gt: 0, max: 1e9 }),
      rentPricePerDay: isRent ? v.number(input.rentPricePerDay, 'Rent per day', { gt: 0, max: rental.MAX_RATE_PER_DAY }) : undefined,
      rentMinDays: isRent ? v.number(this.#blank(input.rentMinDays) ? rental.DEFAULT_MIN_DAYS : input.rentMinDays, 'Minimum days', { integer: true, min: 1, max: rental.MAX_DAYS_LIMIT }) : undefined,
      rentMaxDays: isRent ? v.number(this.#blank(input.rentMaxDays) ? rental.DEFAULT_MAX_DAYS : input.rentMaxDays, 'Maximum days', { integer: true, min: 1, max: rental.MAX_DAYS_LIMIT }) : undefined,
      fuelAverage: v.number(input.fuelAverage, 'Fuel average', { gt: 0, max: 200 }),
      kilometers: v.number(input.kilometers ?? 0, 'Kilometers', { integer: true, min: 0, max: 2000000 }),
      fuelType: v.oneOf(input.fuelType || 'Petrol', 'Fuel type', ['Petrol', 'Diesel', 'Hybrid', 'Electric', 'CNG']),
      // Hidden lowest acceptable price (BR-10). If the seller leaves it empty it defaults to the lowest allowed value.
      lowestPrice: isRent || this.#blank(input.lowestPrice)
        ? undefined : v.number(input.lowestPrice, 'Lowest price you will accept', { gt: 0, max: 1e9 }),
      description: typeof input.description === 'string' ? input.description.trim().slice(0, 1000) : '',
      photoUrl,
      bodyType: input.bodyType,
      seats: input.seats === undefined || input.seats === '' ? undefined : Number(input.seats),
      engineCC: input.engineCC === undefined || input.engineCC === '' ? undefined : Number(input.engineCC),
    };
    if (!isRent && data.lowestPrice === undefined && data.price > 0) data.lowestPrice = floorBounds(data.price).lowest;
    const vehicle = VehicleFactory.fromInput(category.name, data);
    vehicle.validateCommon();
    vehicle.validateSpecs();
    return vehicle;
  }

  // ---------- create / edit / delete ----------
  async createAd(user, input, file) {
    try {
      if (!user.can('post_ad')) {
        throw new ForbiddenError(user.role === 'admin' ? 'Admins cannot post ads.' : 'Please verify your CNIC first.');
      }
      const photoUrl = file ? `/uploads/vehicles/${file.filename}` : null;
      const vehicle = await this.#buildVehicle(user, input, photoUrl);
      if ((await this.vehicles.countOpenByOwner(user.id)) >= MAX_OPEN_ADS) {
        throw new ConflictError(`You already have ${MAX_OPEN_ADS} ads waiting or live. Mark one as sold or delete one first.`);
      }
      const id = await this.vehicles.create(vehicle.toRow());
      await this.notifications.notifyAdmins('AD_SUBMITTED', `New ad waiting for approval: ${vehicle.title}`, '#/admin');
      return { id, status: 'PENDING', listingFee: vehicle.calculateListingFee() };
    } catch (err) {
      if (file) this.#removePhoto(`/uploads/vehicles/${file.filename}`);
      throw err;
    }
  }

  async updateAd(user, id, input, file) {
    const row = await this.#ownedRow(user, id);
    if (!['PENDING', 'ACTIVE', 'INACTIVE'].includes(row.listing_status)) {
      throw new ConflictError('Sold or rejected ads cannot be edited.'); // BR-4
    }
    // An ad cannot switch between sale and rent: offers and bookings belong to one kind. Post a new ad instead.
    if (!this.#blank(input.listingType) && String(input.listingType).toUpperCase() !== row.listing_type) {
      throw new ConflictError('An ad cannot change between sale and rent after it is posted. Post a new ad instead.');
    }
    const photoUrl = file ? `/uploads/vehicles/${file.filename}` : row.photo_url;
    try {
      const vehicle = await this.#buildVehicle(user, input, photoUrl, row.vehicle_id, row.listing_type);
      await this.vehicles.update(row.vehicle_id, vehicle.toRow());
      if (file) this.#removePhoto(row.photo_url);
      return { id: row.vehicle_id, status: row.listing_status };
    } catch (err) {
      if (file) this.#removePhoto(photoUrl);
      throw err;
    }
  }

  async deleteAd(user, id) {
    const row = await this.vehicles.findRowById(v.id(id, 'Vehicle id'));
    if (!row) throw new NotFoundError('Vehicle not found.');
    if (row.owner_id !== user.id && !user.can('remove_any_ad')) throw new ForbiddenError('Only the owner can delete this ad.');
    await this.bookings.onListingClosing(row, { byAdmin: row.owner_id !== user.id, deleting: true }); // refuses if bookings are running, tells renters otherwise
    await this.vehicles.delete(row.vehicle_id);
    this.#removePhoto(row.photo_url);
    if (row.owner_id !== user.id) {
      await this.notifications.notify(row.owner_id, 'AD_REMOVED', `An admin removed your ad: ${row.title}`, '#/my-ads');
    }
    return { deleted: true };
  }

  // ---------- lifecycle ----------
  // The single place where status changes are checked against the transition map (FR-AD-7).
  #assertTransition(row, next) {
    const allowed = TRANSITIONS.get(row.listing_status) || [];
    if (!allowed.includes(next)) {
      throw new ConflictError(`An ad that is ${row.listing_status.toLowerCase()} cannot become ${next.toLowerCase()}.`);
    }
  }
  async changeStatus(row, next, reason = null, meta = {}) {
    this.#assertTransition(row, next);
    await this.vehicles.setStatus(row.vehicle_id, next, reason, meta);
  }

  // The seller (or an admin) hides a live ad (it leaves the listings and gets no new offers).
  async deactivate(user, id, reason = null) {
    const row = await this.vehicles.findRowById(v.id(id, 'Vehicle id'));
    if (!row) throw new NotFoundError('Vehicle not found.');
    if (row.owner_id !== user.id && !user.can('deactivate_any_ad') && !user.can('remove_any_ad')) {
      throw new ForbiddenError('Only the owner can deactivate this ad.');
    }
    const byAdmin = row.owner_id !== user.id;
    this.#assertTransition(row, 'INACTIVE'); // check first, so bookings are not touched for a change that is refused anyway
    await this.bookings.onListingClosing(row, { byAdmin });
    const note = byAdmin && typeof reason === 'string' && reason.trim() ? reason.trim().slice(0, 255) : null;
    await this.changeStatus(row, 'INACTIVE', note, { deactivatedBy: byAdmin ? 'ADMIN' : 'SELLER', reactivationNote: null });
    if (byAdmin) {
      await this.notifications.notify(
        row.owner_id,
        'AD_DEACTIVATED',
        `An admin deactivated your ad "${row.title}"${note ? `: ${note}` : '.'}`,
        '#/my-ads'
      );
    }
    return { id: row.vehicle_id, status: 'INACTIVE', deactivatedBy: byAdmin ? 'ADMIN' : 'SELLER' };
  }

  async activate(user, id) {
    const row = await this.#ownedRow(user, id);
    if (row.listing_status !== 'INACTIVE') {
      throw new ConflictError(`An ad that is ${row.listing_status.toLowerCase()} cannot be activated.`);
    }
    if (row.deactivated_by === 'ADMIN') {
      throw new ForbiddenError('This ad was deactivated by an admin. Submit a reactivation request for admin approval.');
    }
    if ((await this.vehicles.countOpenByOwner(user.id)) >= MAX_OPEN_ADS) { // BR-9 also applies when an ad comes back
      throw new ConflictError(`You already have ${MAX_OPEN_ADS} ads waiting or live. Mark one as sold, hide one or delete one first.`);
    }
    await this.changeStatus(row, 'ACTIVE', null, { deactivatedBy: null, reactivationNote: null });
    return { id: row.vehicle_id, status: 'ACTIVE' };
  }

  async requestReactivation(user, id, message) {
    const row = await this.#ownedRow(user, id);
    if (row.listing_status !== 'INACTIVE') {
      throw new ConflictError('Only inactive ads can request reactivation.');
    }
    if (row.deactivated_by !== 'ADMIN') {
      throw new ConflictError('You can activate this ad directly without admin approval.');
    }
    const note = v.string(message, 'Request message', { min: 5, max: 500 });
    await this.vehicles.setReactivationNote(row.vehicle_id, note);
    await this.notifications.notifyAdmins(
      'REACTIVATION_REQUESTED',
      `Reactivation requested for "${row.title}": ${note}`,
      '#/admin'
    );
    return { id: row.vehicle_id, status: 'INACTIVE', reactivationNote: note };
  }

  async reviewReactivation(admin, id, decision, reason) {
    if (!admin.can('moderate_ads')) throw new ForbiddenError();
    const row = await this.vehicles.findRowById(v.id(id, 'Vehicle id'));
    if (!row) throw new NotFoundError('Vehicle not found.');
    if (row.listing_status !== 'INACTIVE' || row.deactivated_by !== 'ADMIN') {
      throw new ConflictError('This ad is not waiting for admin reactivation.');
    }
    v.oneOf(decision, 'Decision', ['approve', 'reject']);
    if (decision === 'approve') {
      if ((await this.vehicles.countOpenByOwner(row.owner_id)) >= MAX_OPEN_ADS) {
        throw new ConflictError(`The seller already has ${MAX_OPEN_ADS} live or pending ads.`);
      }
      await this.changeStatus(row, 'ACTIVE', null, { deactivatedBy: null, reactivationNote: null });
      await this.notifications.notify(
        row.owner_id,
        'REACTIVATION_APPROVED',
        `Your reactivation request was approved. "${row.title}" is live again.`,
        `#/vehicle/${row.vehicle_id}`
      );
      return { id: row.vehicle_id, status: 'ACTIVE' };
    }
    const why = v.string(reason, 'Reason', { max: 255 });
    await this.vehicles.setStatus(row.vehicle_id, 'INACTIVE', why, { deactivatedBy: 'ADMIN', reactivationNote: null });
    await this.notifications.notify(
      row.owner_id,
      'REACTIVATION_REJECTED',
      `Your reactivation request for "${row.title}" was declined: ${why}`,
      '#/my-ads'
    );
    return { id: row.vehicle_id, status: 'INACTIVE' };
  }

  async markSold(user, id) {
    const row = await this.#ownedRow(user, id);
    if (row.listing_type === 'RENT') throw new ConflictError('A rental ad cannot be marked as sold. Hide it instead.');
    await this.changeStatus(row, 'SOLD');
    // Open offers on a sold ad are declined (BR-4).
    for (const o of await this.offers.declineOpenExcept(row.vehicle_id)) {
      await this.notifications.notify(o.buyer_id, 'OFFER_DECLINED', `"${row.title}" was sold, so your offer was closed.`, `#/vehicle/${row.vehicle_id}`);
    }
    return { id: row.vehicle_id, status: 'SOLD' };
  }

  async moderate(admin, id, decision, reason) {
    if (!admin.can('moderate_ads')) throw new ForbiddenError();
    const row = await this.vehicles.findRowById(v.id(id, 'Vehicle id'));
    if (!row) throw new NotFoundError('Vehicle not found.');
    v.oneOf(decision, 'Decision', ['approve', 'reject']);
    if (decision === 'approve') {
      await this.changeStatus(row, 'ACTIVE');
      await this.notifications.notify(row.owner_id, 'AD_APPROVED', `Your ad is live: ${row.title}`, `#/vehicle/${row.vehicle_id}`);
      return { status: 'ACTIVE' };
    }
    const why = v.string(reason, 'Reason', { max: 255 });
    await this.changeStatus(row, 'REJECTED', why);
    await this.notifications.notify(row.owner_id, 'AD_REJECTED', `Your ad "${row.title}" was not approved: ${why}`, '#/my-ads');
    return { status: 'REJECTED' };
  }

  // ---------- read ----------
  async search(query) {
    const filters = {
      categoryId: query.categoryId ? v.id(query.categoryId, 'Category') : null,
      locationId: query.locationId ? v.id(query.locationId, 'City') : null,
      minPrice: query.minPrice !== undefined && query.minPrice !== '' ? v.number(query.minPrice, 'Minimum price', { min: 0 }) : null,
      maxPrice: query.maxPrice !== undefined && query.maxPrice !== '' ? v.number(query.maxPrice, 'Maximum price', { min: 0 }) : null,
      q: typeof query.q === 'string' ? query.q.trim().slice(0, 60) : '',
      sort: query.sort,
      brand: typeof query.brand === 'string' ? query.brand.trim().slice(0, 60) : '',
      minYear: query.minYear ? v.number(query.minYear, 'From year', { min: 1900 }) : null,
      maxYear: query.maxYear ? v.number(query.maxYear, 'To year', { min: 1900 }) : null,
      verifiedOnly: query.verifiedOnly === '1' || query.verifiedOnly === 'true',
      // SALE, RENT or ALL (default). For rentals the price filters and price sort mean "per day".
      listingType: v.oneOf(String(query.listingType || 'ALL').toUpperCase(), 'Listing type', ['SALE', 'RENT', 'ALL']),
    };
    // Optional: only rentals that are free for every day of a date range
    const wanted = this.#wantedDates(query, filters.listingType);
    let rows = await this.vehicles.search(filters);
    // "Near me" / "near this place": lat and lon give the starting point, radiusKm (optional) the largest distance.
    const hasNear = ['lat', 'lon'].some((k) => query[k] !== undefined && query[k] !== '');
    if (hasNear) {
      const origin = parseCoords(query.lat, query.lon, 'Near');
      const radius = query.radiusKm !== undefined && query.radiusKm !== '' ? v.number(query.radiusKm, 'Radius', { gt: 0, max: 2000 }) : null;
      rows = ProximitySorter.withDistance(rows, origin, 1);
      if (radius !== null) rows = rows.filter((r) => r.distanceKm <= radius);
      if (query.sort !== 'price_asc' && query.sort !== 'price_desc') rows.sort((a, b) => a.distanceKm - b.distanceKm);
    } else if (query.sort === 'distance') {
      const origin = await this.lookup.locationById(v.id(query.fromLocationId, 'From city'));
      if (!origin) throw new ValidationError('Choose a city to sort by distance.', 'fromLocationId');
      rows = ProximitySorter.sortByDistance(rows, origin);
    }
    let index = null;
    if (rows.some((r) => r.listing_type === 'RENT')) index = await this.bookings.availabilityIndex();
    const avail = (r) => (r.listing_type === 'RENT' && index ? index.get(r.vehicle_id) : undefined);
    if (wanted) {
      if (wanted.from < this.bookings.today()) throw new ValidationError('Choose dates from today onward.', 'availableFrom');
      rows = rows.filter((r) => isFree(avail(r).ranges, wanted.from, wanted.to));
    }
    return rows.map((r) => ({ ...vehicleView(r, { availability: avail(r) }), distanceKm: r.distanceKm }));
  }

  #wantedDates(query, listingType) {
    if (this.#blank(query.availableFrom) && this.#blank(query.availableTo)) return null;
    if (listingType !== 'RENT') throw new ValidationError('Date availability only applies to rentals.', 'availableFrom');
    const from = parseDay(query.availableFrom, 'availableFrom');
    const to = parseDay(this.#blank(query.availableTo) ? query.availableFrom : query.availableTo, 'availableTo');
    if (to < from) throw new ValidationError('The end date must be on or after the start date.', 'availableTo');
    if (diffDays(from, to) + 1 > rental.MAX_DAYS_LIMIT) throw new ValidationError(`Choose at most ${rental.MAX_DAYS_LIMIT} days.`, 'availableTo');
    return { from, to };
  }

  async getById(id, viewer) {
    const row = await this.vehicles.findRowById(v.id(id, 'Vehicle id'));
    if (!row) throw new NotFoundError('Vehicle not found.');
    const mayView = row.listing_status === 'ACTIVE' || (viewer && (viewer.id === row.owner_id || viewer.role === 'admin'));
    if (!mayView) throw new NotFoundError('Vehicle not found.');
    const isOwner = Boolean(viewer && viewer.id === row.owner_id);
    const availability = row.listing_type === 'RENT' ? await this.bookings.summaryFor(row.vehicle_id) : undefined;
    // No phone number is on the public ad. A logged-in buyer sees whether they may ask for it, or the number if the owner allowed it.
    const contact = viewer && !isOwner && viewer.role !== 'admin'
      ? await this.phone.contactFor(viewer, { vehicleId: row.vehicle_id, ownerId: row.owner_id, ownerPhone: row.seller_phone }, viewer.id)
      : null;
    return { ...vehicleView(row, { withFloor: isOwner, availability }), contact };
  }

  async listMine(user) { return (await this.vehicles.findByOwner(user.id)).map((r) => vehicleView(r, { withFloor: true })); }
  async listPending() { return (await this.vehicles.findByStatus('PENDING')).map(vehicleView); }
  async listByStatus(status = 'ACTIVE') {
    const allowed = v.oneOf(String(status).toUpperCase(), 'Status', ['PENDING', 'ACTIVE', 'INACTIVE', 'SOLD', 'REJECTED']);
    return (await this.vehicles.findByStatus(allowed)).map(vehicleView);
  }
  stats() { return this.vehicles.stats(); }
}
ListingService.TRANSITIONS = TRANSITIONS;
module.exports = ListingService;