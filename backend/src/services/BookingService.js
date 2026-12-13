'use strict';
const v = require('../utils/validators');
const rules = require('../utils/rental');
const { parseDay, addDays, lastDay, overlaps, todayIn } = require('../utils/dates');
const { blockedRanges, summarize, isFree } = require('../utils/availability');
const { ForbiddenError, NotFoundError, ConflictError, ValidationError } = require('../errors');

const rs = (n) => 'Rs ' + Math.round(Number(n)).toLocaleString('en-PK');
const nice = (s) => new Date(`${s}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const span = (a, b) => (a === b ? nice(a) : `${nice(a)} to ${nice(b)}`);
const PICKUP_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const END_LABEL = { DECLINED: 'declined', CANCELLED: 'cancelled', EXPIRED: 'expired', COMPLETED: 'completed', ACTIVE: 'already picked up', CONFIRMED: 'already confirmed', REQUESTED: 'waiting for an answer' };

// Renting a vehicle out, step by step (all dates are whole days):
//   REQUESTED  renter asks for dates
//   CONFIRMED  owner accepts and sets the pickup time  -> the days now show as "booked" to everyone
//   (payment)  owner records the payment received from the renter (cash / bank / JazzCash ...)
//   ACTIVE     owner hands the vehicle over (only after payment is recorded)
//   COMPLETED  owner marks it returned                 -> the days after the return are free again
// Side exits: DECLINED (owner), CANCELLED (renter / owner / admin), EXPIRED (nobody acted in time).
// AutoTrade records the payment; the money itself changes hands between the two people (no payment gateway).
class BookingService {
  constructor({ bookingRepo, vehicleRepo, notificationService, phoneService, timezone = 'Asia/Karachi', now = () => Date.now() }) {
    this.phone = phoneService; // who may see whose phone number
    this.bookings = bookingRepo;
    this.vehicles = vehicleRepo;
    this.notifications = notificationService;
    this.timezone = timezone;
    this.now = now;
  }

  today() { return todayIn(this.timezone, this.now()); }

  // ---------------------------------------------------------------- public availability
  async availability(vehicleId) {
    const id = v.id(vehicleId, 'Vehicle id');
    const row = await this.vehicles.findRowById(id);
    if (!row || row.listing_status !== 'ACTIVE') throw new NotFoundError('Vehicle not found.');
    if (row.listing_type !== 'RENT') throw new ConflictError('This vehicle is for sale, not for rent.');
    await this.#sweep();
    const today = this.today();
    const ranges = blockedRanges(await this.bookings.blockingForVehicle(id), today);
    return {
      vehicleId: id, today, ratePerDay: Number(row.rent_price_per_day), minDays: row.rent_min_days, maxDays: row.rent_max_days,
      maxAdvanceDays: rules.MAX_ADVANCE_DAYS, ...summarize(ranges, today),
    };
  }

  // The same picture without the checks (used by the ad page, which has already decided who may look).
  async summaryFor(vehicleId) {
    const today = this.today();
    return summarize(blockedRanges(await this.bookings.blockingForVehicle(vehicleId), today), today);
  }

  // One query that decorates a whole search result: index.get(vehicleId) -> the public summary.
  async availabilityIndex() {
    const today = this.today();
    const groups = new Map();
    for (const r of await this.bookings.blockingAll(today)) {
      if (!groups.has(r.vehicle_id)) groups.set(r.vehicle_id, []);
      groups.get(r.vehicle_id).push(r);
    }
    return { today, get: (id) => summarize(blockedRanges(groups.get(id) || [], today), today) };
  }

  // ---------------------------------------------------------------- renter: send a request
  async request(user, vehicleId, input = {}) {
    if (!user.can('request_booking')) throw new ForbiddenError('Please verify your CNIC first.');
    const id = v.id(vehicleId, 'Vehicle id');
    await this.#sweep();
    const row = await this.vehicles.findRowById(id);
    if (!row) throw new NotFoundError('Vehicle not found.');
    if (row.listing_type !== 'RENT') throw new ConflictError('This vehicle is for sale, not for rent.');
    if (row.owner_id === user.id) throw new ForbiddenError('You cannot rent your own vehicle.');
    if (row.listing_status !== 'ACTIVE') throw new ConflictError('This vehicle is no longer available.');

    const today = this.today();
    const start = parseDay(input.startDate, 'startDate');
    if (start < today) throw new ValidationError('The start date cannot be in the past.', 'startDate');
    if (start > addDays(today, rules.MAX_ADVANCE_DAYS)) throw new ValidationError(`You can book at most ${rules.MAX_ADVANCE_DAYS} days ahead.`, 'startDate');
    const days = v.number(input.days, 'Number of days', { integer: true, min: 1, max: rules.MAX_DAYS_LIMIT });
    if (days < row.rent_min_days || days > row.rent_max_days) {
      throw new ValidationError(`This vehicle can be rented for ${row.rent_min_days} to ${row.rent_max_days} days.`, 'days');
    }
    const note = this.#optionalNote(input.note, 'Note');
    const end = lastDay(start, days);
    const rate = Number(row.rent_price_per_day);
    const total = Math.round(rate * days * 100) / 100;

    if (await this.bookings.countOpenRequestsByRenter(user.id) >= rules.MAX_OPEN_REQUESTS) {
      throw new ConflictError(`You already have ${rules.MAX_OPEN_REQUESTS} requests waiting for an answer. Wait for replies or cancel some first.`);
    }

    const bookingId = await this.bookings.transaction(async () => {
      await this.bookings.lockVehicle(id); // requests and confirmations on one vehicle happen one after the other
      const busy = blockedRanges(await this.bookings.blockingForVehicle(id), today).filter((r) => overlaps(r.startDate, r.endDate, start, end));
      if (busy.length) throw new ConflictError(`This vehicle is already booked on ${busy.map((r) => span(r.startDate, r.endDate)).join(', ')}. Please choose other dates.`);
      const mine = (await this.bookings.listByRenter(user.id)).some((b) => b.vehicle_id === id && b.status === 'REQUESTED' && overlaps(b.start_date, b.end_date, start, end));
      if (mine) throw new ConflictError('You already have a request for these dates on this vehicle.');
      return this.bookings.create({ vehicleId: id, renterId: user.id, startDate: start, endDate: end, days, dailyRate: rate, totalPrice: total, renterNote: note });
    });

    await this.notifications.notify(row.owner_id, 'BOOKING_REQUESTED',
      `${user.name} wants to rent ${row.title} for ${span(start, end)} (${days} day${days > 1 ? 's' : ''}, ${rs(total)}).`, '#/my-ads');
    return this.#viewOne(bookingId, user.id);
  }

  // ---------------------------------------------------------------- lists
  async listMine(user) {
    await this.#sweep();
    const asked = await this.phone.byVehicleForBuyer(user.id); // the phone requests this person made, by vehicle
    return (await this.bookings.listByRenter(user.id)).map((b) => this.#view(b, user.id, this.#contactFrom(b, user.id, asked.get(b.vehicle_id))));
  }

  async listForVehicle(user, vehicleId) {
    const id = v.id(vehicleId, 'Vehicle id');
    const row = await this.vehicles.findRowById(id);
    if (!row) throw new NotFoundError('Vehicle not found.');
    if (row.owner_id !== user.id) throw new ForbiddenError('You can only see bookings for your own vehicles.');
    await this.#sweep();
    const asked = await this.phone.byBuyerForVehicle(id); // the phone requests on this vehicle, by person
    return (await this.bookings.listByVehicle(id)).map((b) => this.#view(b, user.id, this.#contactFrom(b, user.id, asked.get(b.renter_id))));
  }

  // ---------------------------------------------------------------- owner: answer a request
  async accept(user, bookingId, input = {}) {
    const b = await this.#ownerBooking(user, bookingId);
    if (b.status !== 'REQUESTED') throw new ConflictError(`This request is ${END_LABEL[b.status] || 'closed'}.`);
    if (b.listing_status !== 'ACTIVE') throw new ConflictError('Activate your ad before confirming bookings.');
    const pickupTime = this.#pickupTime(input.pickupTime);
    const ownerNote = this.#optionalNote(input.note, 'Note');

    const clashed = [];
    await this.bookings.transaction(async () => {
      await this.bookings.lockVehicle(b.vehicle_id);
      const busy = blockedRanges(await this.bookings.blockingForVehicle(b.vehicle_id), this.today()).filter((r) => overlaps(r.startDate, r.endDate, b.start_date, b.end_date));
      if (busy.length) throw new ConflictError('These dates now overlap another booking, so this request cannot be confirmed.');
      const moved = await this.bookings.transition(b.booking_id, { from: ['REQUESTED'], to: 'CONFIRMED', set: { owner_note: ownerNote, pickup_time: pickupTime } });
      if (!moved) throw new ConflictError('This request was already answered.');
      // Other waiting requests for the same days can no longer be served
      for (const o of await this.bookings.listOpenRequests(b.vehicle_id)) {
        if (o.booking_id === b.booking_id || !overlaps(o.start_date, o.end_date, b.start_date, b.end_date)) continue;
        if (await this.bookings.transition(o.booking_id, { from: ['REQUESTED'], to: 'DECLINED', set: { cancelled_by: 'SYSTEM', owner_note: 'Those dates were booked by someone else.' } })) clashed.push(o);
      }
    });

    const when = pickupTime ? ` Pickup time: ${pickupTime}.` : '';
    await this.notifications.notify(b.renter_id, 'BOOKING_CONFIRMED',
      `${b.owner_name} confirmed your booking of ${b.title} for ${span(b.start_date, b.end_date)}.${when} You pay ${rs(b.total_price)} to the owner at pickup.`, '#/my-bookings');
    for (const o of clashed) {
      await this.notifications.notify(o.renter_id, 'BOOKING_DECLINED', `Your request for ${o.title} (${span(o.start_date, o.end_date)}) was not possible: those dates were booked by someone else.`, '#/my-bookings');
    }
    return (await this.#viewOne(b.booking_id, user.id));
  }

  async decline(user, bookingId, input = {}) {
    const b = await this.#ownerBooking(user, bookingId);
    const reason = this.#optionalNote(input.reason, 'Reason');
    const moved = await this.bookings.transition(b.booking_id, { from: ['REQUESTED'], to: 'DECLINED', set: { cancelled_by: 'OWNER', owner_note: reason } });
    if (!moved) throw new ConflictError(`This request is ${END_LABEL[(await this.bookings.findById(b.booking_id)).status] || 'closed'}.`);
    await this.notifications.notify(b.renter_id, 'BOOKING_DECLINED',
      `${b.owner_name} declined your request for ${b.title} (${span(b.start_date, b.end_date)}).${reason ? ` Reason: ${reason}` : ''}`, '#/my-bookings');
    return (await this.#viewOne(b.booking_id, user.id));
  }

  // ---------------------------------------------------------------- owner: payment, handover, return
  async recordPayment(user, bookingId, input = {}) {
    const b = await this.#ownerBooking(user, bookingId);
    const method = v.oneOf(String(input.method || '').toUpperCase(), 'Payment method', rules.PAYMENT_METHODS);
    if (b.status !== 'CONFIRMED') throw new ConflictError('Payment can only be recorded for a confirmed booking.');
    if (b.payment_status === 'PAID') throw new ConflictError('Payment is already recorded for this booking.');
    const moved = await this.bookings.transition(b.booking_id, { from: ['CONFIRMED'], to: 'CONFIRMED', set: { payment_status: 'PAID', payment_method: method }, stamp: 'paid_at', paymentIs: 'UNPAID' });
    if (!moved) throw new ConflictError('This booking changed. Please refresh and try again.');
    await this.notifications.notify(b.renter_id, 'BOOKING_PAID', `${b.owner_name} recorded your payment of ${rs(b.total_price)} for ${b.title}.`, '#/my-bookings');
    return (await this.#viewOne(b.booking_id, user.id));
  }

  async handOver(user, bookingId) {
    const b = await this.#ownerBooking(user, bookingId);
    if (b.status !== 'CONFIRMED') throw new ConflictError(b.status === 'ACTIVE' ? 'The vehicle was already handed over.' : 'Only a confirmed booking can be handed over.');
    if (b.payment_status !== 'PAID') throw new ConflictError('Record the payment first, then hand over the vehicle.');
    const today = this.today();
    if (today < b.start_date) throw new ConflictError(`Handover opens on ${nice(b.start_date)}.`);
    if (today > b.end_date) throw new ConflictError('This booking has ended, so it cannot be handed over any more.');
    await this.bookings.transaction(async () => {
      await this.bookings.lockVehicle(b.vehicle_id);
      if (await this.bookings.hasActive(b.vehicle_id, b.booking_id)) throw new ConflictError('The previous rental of this vehicle is not marked as returned yet. Mark it returned first.');
      const moved = await this.bookings.transition(b.booking_id, { from: ['CONFIRMED'], to: 'ACTIVE', stamp: 'handed_over_at', paymentIs: 'PAID' });
      if (!moved) throw new ConflictError('This booking changed. Please refresh and try again.');
    });
    await this.notifications.notify(b.renter_id, 'BOOKING_STARTED', `You picked up ${b.title}. Please return it by ${nice(b.end_date)}.`, '#/my-bookings');
    return (await this.#viewOne(b.booking_id, user.id));
  }

  async markReturned(user, bookingId) {
    const b = await this.#ownerBooking(user, bookingId);
    const moved = await this.bookings.transition(b.booking_id, { from: ['ACTIVE'], to: 'COMPLETED', stamp: 'returned_at' });
    if (!moved) throw new ConflictError('Only a vehicle that is currently out with the renter can be marked as returned.');
    await this.notifications.notify(b.renter_id, 'BOOKING_COMPLETED', `${b.title} was marked as returned. Thank you!`, '#/my-bookings');
    return (await this.#viewOne(b.booking_id, user.id));
  }

  // ---------------------------------------------------------------- cancel (renter or owner)
  async cancel(user, bookingId) {
    const id = v.id(bookingId, 'Booking id');
    const b = await this.bookings.findById(id);
    if (!b || (b.renter_id !== user.id && b.owner_id !== user.id)) throw new NotFoundError('Booking not found.');
    await this.#sweep();
    const fresh = await this.bookings.findById(id);
    const asRenter = fresh.renter_id === user.id;
    if (fresh.status === 'ACTIVE') throw new ConflictError(asRenter ? 'You already have the vehicle. The owner marks it returned when you hand it back.' : 'The vehicle is out with the renter. Mark it returned instead.');
    if (!['REQUESTED', 'CONFIRMED'].includes(fresh.status)) throw new ConflictError(`This booking is already ${END_LABEL[fresh.status] || 'closed'}.`);
    if (asRenter && fresh.status === 'CONFIRMED' && fresh.payment_status === 'PAID') {
      throw new ConflictError('The owner has already recorded your payment. Please contact the owner to cancel and arrange a refund.');
    }
    const set = { cancelled_by: asRenter ? 'RENTER' : 'OWNER' };
    if (fresh.payment_status === 'PAID') set.payment_status = 'REFUNDED'; // only an owner can reach this line: the money must be handed back
    const moved = await this.bookings.transition(id, { from: [fresh.status], to: 'CANCELLED', set, paymentIs: fresh.payment_status });
    if (!moved) throw new ConflictError('This booking changed. Please refresh and try again.');
    const refund = set.payment_status === 'REFUNDED' ? ` Your payment of ${rs(fresh.total_price)} must be returned to you by the owner.` : '';
    if (asRenter) {
      await this.notifications.notify(fresh.owner_id, 'BOOKING_CANCELLED', `${fresh.renter_name} cancelled the booking of ${fresh.title} (${span(fresh.start_date, fresh.end_date)}).`, '#/my-ads');
    } else {
      await this.notifications.notify(fresh.renter_id, 'BOOKING_CANCELLED', `${fresh.owner_name} cancelled your booking of ${fresh.title} (${span(fresh.start_date, fresh.end_date)}).${refund}`, '#/my-bookings');
    }
    return (await this.#viewOne(id, user.id));
  }

  // ---------------------------------------------------------------- chat between the two people of a booking
  // Only the owner and the renter can read or write. Once the booking is over the chat stays readable but nobody can add to it.
  async messages(user, bookingId) {
    const b = await this.#party(user, bookingId);
    const rows = await this.bookings.messages(b.booking_id);
    const asOwner = b.owner_id === user.id;
    return {
      booking: {
        id: b.booking_id, vehicleId: b.vehicle_id, title: b.title, status: b.status, you: asOwner ? 'owner' : 'renter',
        otherName: asOwner ? b.renter_name : b.owner_name, open: rules.LIVE.includes(b.status),
        startDate: b.start_date, endDate: b.end_date, days: b.days, totalPrice: Number(b.total_price), renterNote: b.renter_note || null,
        requestedBy: b.renter_name, requestedAt: b.created_at,
      },
      messages: rows.map((m) => ({ id: m.message_id, text: m.body, at: m.created_at, mine: m.sender_id === user.id, senderName: m.sender_name })),
      contact: await this.#contactOf(b, user.id),
    };
  }

  async sendMessage(user, bookingId, textInput) {
    const b = await this.#party(user, bookingId);
    if (!rules.LIVE.includes(b.status)) throw new ConflictError('This booking is finished, so the chat is read-only.');
    const text = v.string(textInput, 'Message', { max: 500 });
    await this.bookings.addMessage(b.booking_id, user.id, text);
    const asOwner = b.owner_id === user.id;
    await this.notifications.notify(asOwner ? b.renter_id : b.owner_id, 'BOOKING_MESSAGE', `${user.name} sent a message about ${b.title}.`, asOwner ? '#/my-bookings' : '#/my-ads');
    return { sent: true };
  }

  // The booking, if the caller is its owner or its renter (anyone else gets "not found", so ids cannot be probed)
  async #party(user, bookingId) {
    const id = v.id(bookingId, 'Booking id');
    await this.#sweep();
    const b = await this.bookings.findById(id);
    if (!b || (b.owner_id !== user.id && b.renter_id !== user.id)) throw new NotFoundError('Booking not found.');
    return b;
  }

  async #viewOne(id, viewerId) {
    const b = await this.bookings.findById(id);
    return this.#view(b, viewerId, await this.#contactOf(b, viewerId));
  }
  #contactOf(b, viewerId) {
    return this.phone.contactFor({ id: viewerId }, { vehicleId: b.vehicle_id, ownerId: b.owner_id, ownerPhone: b.owner_phone }, b.renter_id, rules.LIVE.includes(b.status));
  }
  // The same, from a phone request already loaded for a list (no extra query per booking)
  #contactFrom(b, viewerId, row) {
    const owner = b.owner_id === viewerId;
    return this.phone.contactFromRow({ role: owner ? 'owner' : 'buyer', row: row || null, eligible: rules.LIVE.includes(b.status), ownerPhone: b.owner_phone, buyerPhone: b.renter_phone });
  }

  // ---------------------------------------------------------------- called when an ad is deactivated or deleted
  // The seller may not pull an ad that has confirmed or running bookings. Waiting requests are declined politely.
  // An admin can always close an ad: waiting requests are declined and confirmed ones cancelled, and everyone is told.
  async onListingClosing(row, { byAdmin = false, deleting = false } = {}) {
    if (row.listing_type !== 'RENT') return;
    const live = await this.bookings.listLiveForVehicle(row.vehicle_id);
    if (!live.length) return;
    if (!byAdmin && live.some((b) => b.status === 'CONFIRMED' || b.status === 'ACTIVE')) {
      throw new ConflictError('This vehicle has confirmed or running bookings. Cancel them or mark the vehicle returned first.');
    }
    for (const b of live) {
      if (b.status === 'REQUESTED') {
        if (await this.bookings.transition(b.booking_id, { from: ['REQUESTED'], to: 'DECLINED', set: { cancelled_by: byAdmin ? 'ADMIN' : 'OWNER', owner_note: 'This ad was taken down.' } })) {
          await this.notifications.notify(b.renter_id, 'BOOKING_DECLINED', `Your request for ${b.title} was closed because the ad is no longer available.`, '#/my-bookings');
        }
      } else if (b.status === 'CONFIRMED') {
        const set = { cancelled_by: 'ADMIN' };
        if (b.payment_status === 'PAID') set.payment_status = 'REFUNDED';
        if (await this.bookings.transition(b.booking_id, { from: ['CONFIRMED'], to: 'CANCELLED', set })) {
          const refund = set.payment_status ? ` Your payment of ${rs(b.total_price)} must be returned to you.` : '';
          await this.notifications.notify(b.renter_id, 'BOOKING_CANCELLED', `Your booking of ${b.title} (${span(b.start_date, b.end_date)}) was cancelled because the ad was taken down.${refund}`, '#/my-bookings');
          await this.notifications.notify(b.owner_id, 'BOOKING_CANCELLED', `The booking of ${b.title} (${span(b.start_date, b.end_date)}) was cancelled because the ad was taken down.${refund ? ' Please return the payment to the renter.' : ''}`, '#/my-ads');
        }
      } else if (deleting) { // ACTIVE: a deleted ad takes its history with it, so the renter is told
        await this.notifications.notify(b.renter_id, 'BOOKING_CANCELLED', `The ad for ${b.title} was removed while you have it. Please contact the owner about returning it.`, '#/my-bookings');
      }
    }
  }

  // ---------------------------------------------------------------- helpers
  async #sweep() {
    const expired = await this.bookings.expireStale(this.today());
    for (const b of expired) {
      if (b.status === 'REQUESTED') {
        await this.notifications.notify(b.renter_id, 'BOOKING_EXPIRED', `Your request for ${b.title} (${span(b.start_date, b.end_date)}) expired because the owner did not answer before the start date.`, '#/my-bookings');
      } else {
        const refund = b.payment_status === 'PAID';
        await this.notifications.notify(b.renter_id, 'BOOKING_EXPIRED', `Your booking of ${b.title} (${span(b.start_date, b.end_date)}) expired because the vehicle was not picked up.${refund ? ' The owner must return your payment.' : ''}`, '#/my-bookings');
        await this.notifications.notify(b.owner_id, 'BOOKING_EXPIRED', `The booking of ${b.title} (${span(b.start_date, b.end_date)}) expired: the vehicle was not picked up.${refund ? ` Please return ${rs(b.total_price)} to the renter.` : ''}`, '#/my-ads');
      }
    }
  }

  // The booking must exist and the vehicle must belong to the caller (anyone else gets "not found", so ids cannot be probed).
  async #ownerBooking(user, bookingId) {
    if (!user.can('manage_own_ads')) throw new ForbiddenError('Please verify your CNIC first.');
    const id = v.id(bookingId, 'Booking id');
    await this.#sweep();
    const b = await this.bookings.findById(id);
    if (!b || b.owner_id !== user.id) throw new NotFoundError('Booking not found.');
    return b;
  }

  #optionalNote(input, label) {
    if (input === undefined || input === null || String(input).trim() === '') return null;
    return v.string(input, label, { max: rules.NOTE_MAX });
  }
  #pickupTime(input) {
    if (input === undefined || input === null || String(input).trim() === '') return null;
    const t = String(input).trim();
    if (!PICKUP_RE.test(t)) throw new ValidationError('Pickup time must look like 14:30.', 'pickupTime');
    return t;
  }

  // What each person sees. Phone numbers are never part of a booking: see PhoneService.
  #view(b, viewerId, contact = null) {
    const today = this.today();
    const asOwner = b.owner_id === viewerId;
    return {
      id: b.booking_id, vehicleId: b.vehicle_id, title: b.title, photoUrl: b.photo_url, category: b.category_name, city: b.city,
      listingStatus: b.listing_status,
      startDate: b.start_date, endDate: b.end_date, days: b.days, dailyRate: Number(b.daily_rate), totalPrice: Number(b.total_price),
      status: b.status, paymentStatus: b.payment_status, paymentMethod: b.payment_method || null,
      renterNote: b.renter_note || null, ownerNote: b.owner_note || null, pickupTime: b.pickup_time || null,
      cancelledBy: b.cancelled_by || null, createdAt: b.created_at, paidAt: b.paid_at || null, handedOverAt: b.handed_over_at || null, returnedAt: b.returned_at || null,
      role: asOwner ? 'OWNER' : 'RENTER',
      canHandOver: b.status === 'CONFIRMED' && b.payment_status === 'PAID' && today >= b.start_date && today <= b.end_date,
      overdue: b.status === 'ACTIVE' && b.end_date < today,
      renter: { id: b.renter_id, name: b.renter_name, verified: b.renter_status === 'VERIFIED' },
      owner: { id: b.owner_id, name: b.owner_name },
      contact, // phone numbers are only in here, and only when the other person allowed it
    };
  }
}
module.exports = BookingService;
