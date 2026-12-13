'use strict';
const v = require('../utils/validators');
const rules = require('../utils/rental');
const { ForbiddenError, NotFoundError, ConflictError } = require('../errors');

// A private shortlist: a buyer or renter saves a vehicle and may add a note to themselves
// ("1st priority, call on Friday"). The seller / owner never sees the list or the notes.
class WishlistService {
  constructor({ wishlistRepo, vehicleRepo }) {
    this.wishlist = wishlistRepo;
    this.vehicles = vehicleRepo;
  }

  #need(user) {
    if (!user.can('use_wishlist')) throw new ForbiddenError('Only buyers and sellers with an account can keep a wishlist.');
  }

  // undefined = "not given" (keep what is saved); '' or blank = clear the note
  #note(input) {
    if (input === undefined) return undefined;
    if (input === null || String(input).trim() === '') return null;
    return v.string(input, 'Note', { max: rules.WISH_NOTE_MAX });
  }

  async list(user) {
    this.#need(user);
    const rows = await this.wishlist.listByUser(user.id);
    return rows.map((r) => ({
      vehicleId: r.vehicle_id, note: r.note || null, savedAt: r.created_at, updatedAt: r.updated_at,
      // an ad can be switched off or sold after it was saved: the note stays, the link stops working
      available: r.listing_status === 'ACTIVE', adStatus: r.listing_status,
      vehicle: {
        id: r.vehicle_id, title: r.title, brand: r.brand, model: r.model_name, year: r.model_year, photoUrl: r.photo_url, category: r.category_name,
        bodyType: r.body_type, city: r.city, listingType: r.listing_type, price: r.price === null ? null : Number(r.price),
        rentPricePerDay: r.rent_price_per_day === null ? null : Number(r.rent_price_per_day),
      },
    }));
  }

  async get(user, vehicleId) {
    this.#need(user);
    const row = await this.wishlist.find(user.id, v.id(vehicleId, 'Vehicle id'));
    return row ? { saved: true, note: row.note || null } : { saved: false, note: null };
  }

  // Saving twice is fine: it just keeps the vehicle saved (and updates the note if one is given).
  async save(user, vehicleId, noteInput) {
    this.#need(user);
    const id = v.id(vehicleId, 'Vehicle id');
    const note = this.#note(noteInput);
    const existing = await this.wishlist.find(user.id, id);
    if (existing) return this.#update(user, id, note);

    const vehicle = await this.vehicles.findRowById(id);
    if (!vehicle || vehicle.listing_status !== 'ACTIVE') throw new NotFoundError('Vehicle not found.');
    if (vehicle.owner_id === user.id) throw new ForbiddenError('You cannot save your own ad.');
    if (await this.wishlist.count(user.id) >= rules.MAX_WISHLIST) throw new ConflictError(`Your wishlist is full (${rules.MAX_WISHLIST} vehicles). Remove one to save another.`);
    try {
      await this.wishlist.insert(user.id, id, note ?? null);
    } catch (err) {
      if (!(err instanceof ConflictError)) throw err;
      return this.#update(user, id, note); // two taps at once: the other one won, keep the result
    }
    return { saved: true, note: note ?? null };
  }

  // Edit the note of a saved vehicle (blank clears it).
  async updateNote(user, vehicleId, noteInput) {
    this.#need(user);
    const note = this.#note(noteInput);
    if (note === undefined) throw new NotFoundError('Nothing to update.');
    return this.#update(user, v.id(vehicleId, 'Vehicle id'), note);
  }

  async #update(user, id, note) {
    if (note !== undefined && !(await this.wishlist.updateNote(user.id, id, note))) throw new NotFoundError('This vehicle is not in your wishlist.');
    return this.get(user, id);
  }

  // Removing something that is not saved is not an error (the end result is what the person wanted).
  async remove(user, vehicleId) {
    this.#need(user);
    await this.wishlist.remove(user.id, v.id(vehicleId, 'Vehicle id'));
    return { saved: false, note: null };
  }
}
module.exports = WishlistService;
