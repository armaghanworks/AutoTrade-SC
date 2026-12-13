'use strict';
const v = require('../utils/validators');
const { ForbiddenError, NotFoundError, ConflictError, ValidationError } = require('../errors');

// Phone numbers are private. Nobody sees another person's number unless that person allows it.
//  * A buyer / renter can ASK for the owner's number, but only while they have a live offer (open or accepted)
//    or a live booking (waiting, confirmed or running) on that vehicle.
//  * The owner allows or declines, and can change their mind any time. A declined buyer cannot ask again.
//  * When asking, the buyer may also offer their own number. That is the only way an owner ever sees a buyer's number.
// Numbers are never put in notifications.
class PhoneService {
  constructor({ phoneRepo, vehicleRepo, userRepo, offerRepo, bookingRepo, notificationService }) {
    this.requests = phoneRepo;
    this.vehicles = vehicleRepo;
    this.users = userRepo;
    this.offers = offerRepo;
    this.bookings = bookingRepo;
    this.notifications = notificationService;
  }

  // Is this person in a live conversation with the owner of this vehicle?
  async isEligible(vehicleId, userId) {
    return (await this.offers.hasLiveByBuyer(vehicleId, userId)) || (await this.bookings.hasLiveByRenter(vehicleId, userId));
  }

  // What one person is allowed to know and do, as sent to the browser. `row` is the PhoneRequests row (or null).
  contactFromRow({ role, row, eligible, ownerPhone, buyerPhone }) {
    const status = row ? row.status : 'NONE';
    const base = { you: role, status, requestId: row ? row.request_id : null };
    if (role === 'buyer') {
      return { ...base, canRequest: status === 'NONE' && Boolean(eligible), phone: status === 'ALLOWED' ? ownerPhone || null : null };
    }
    const shares = Boolean(row && Number(row.share_mine) === 1);
    return { ...base, buyerOffersNumber: shares, phone: status === 'ALLOWED' && shares ? buyerPhone || null : null };
  }

  // viewer is the owner or the buyer of `vehicle` ({vehicleId, ownerId, ownerPhone}); buyerId is the other person.
  // eligible: pass it when the caller already knows (an offer or booking in hand), otherwise it is looked up when needed.
  async contactFor(viewer, vehicle, buyerId, eligible) {
    const role = viewer.id === vehicle.ownerId ? 'owner' : 'buyer';
    if (role === 'buyer' && viewer.id !== buyerId) return null;
    const row = await this.requests.find(vehicle.vehicleId, buyerId);
    let ok = eligible;
    if (role === 'buyer' && !row && ok === undefined) ok = await this.isEligible(vehicle.vehicleId, buyerId);
    let buyerPhone = null;
    if (role === 'owner' && row && row.status === 'ALLOWED' && Number(row.share_mine) === 1) buyerPhone = (await this.users.findById(buyerId)).phone;
    return this.contactFromRow({ role, row, eligible: ok, ownerPhone: vehicle.ownerPhone, buyerPhone });
  }

  // For lists: index of requests by buyer (owner's view of one vehicle) or by vehicle (buyer's view of their own items)
  async byBuyerForVehicle(vehicleId) { return new Map((await this.requests.listByVehicle(vehicleId)).map((r) => [r.requester_id, r])); }
  async byVehicleForBuyer(userId) { return new Map((await this.requests.listByRequester(userId)).map((r) => [r.vehicle_id, r])); }

  async request(user, vehicleId, input = {}) {
    if (!user.can('make_offer')) throw new ForbiddenError('Please verify your CNIC first.');
    const id = v.id(vehicleId, 'Vehicle id');
    const vehicle = await this.vehicles.findRowById(id);
    if (!vehicle) throw new NotFoundError('Vehicle not found.');
    if (vehicle.owner_id === user.id) throw new ForbiddenError('This is your own vehicle.');
    const shareMine = input.shareMine === true || input.shareMine === 'true' || input.shareMine === 1;
    const ref = { vehicleId: id, ownerId: vehicle.owner_id, ownerPhone: vehicle.seller_phone };

    let row = await this.requests.find(id, user.id);
    if (row && row.status === 'DECLINED') throw new ConflictError('The owner prefers not to share their number. You can keep chatting here.');
    if (!row) {
      if (!(await this.isEligible(id, user.id))) {
        throw new ConflictError(vehicle.listing_type === 'RENT' ? 'Send a booking request first, then you can ask for the number.' : 'Send an offer first, then you can ask for the number.');
      }
      try { await this.requests.insert(id, user.id, shareMine); } catch (err) { if (!(err instanceof ConflictError)) throw err; } // two taps at once: keep the first
      await this.notifications.notify(vehicle.owner_id, 'PHONE_REQUESTED', `${user.name} asked for your phone number about ${vehicle.title}. You decide whether to share it.`, '#/my-ads');
      row = await this.requests.find(id, user.id);
    }
    return this.contactFromRow({ role: 'buyer', row, eligible: true, ownerPhone: ref.ownerPhone });
  }

  // The owner answers (or changes their answer). allow: true / false.
  async respond(user, requestId, allowInput) {
    const row = await this.requests.findById(v.id(requestId, 'Request id'));
    if (!row || row.owner_id !== user.id) throw new NotFoundError('Request not found.');
    if (typeof allowInput !== 'boolean' && allowInput !== 'true' && allowInput !== 'false') throw new ValidationError('Say whether you allow it.', 'allow');
    const allow = allowInput === true || allowInput === 'true';
    const next = allow ? 'ALLOWED' : 'DECLINED';
    if (row.status !== next) {
      await this.requests.setStatus(row.request_id, next);
      const link = row.listing_type === 'RENT' ? '#/my-bookings' : '#/my-offers';
      await this.notifications.notify(row.requester_id, allow ? 'PHONE_ALLOWED' : 'PHONE_DECLINED',
        allow ? `${user.name} shared their phone number with you for ${row.title}. Open the chat to see it.` : `${user.name} prefers to chat here instead of sharing a phone number for ${row.title}.`, link);
    }
    const fresh = await this.requests.findById(row.request_id);
    const buyerPhone = fresh.status === 'ALLOWED' && Number(fresh.share_mine) === 1 ? (await this.users.findById(fresh.requester_id)).phone : null;
    return this.contactFromRow({ role: 'owner', row: fresh, buyerPhone });
  }
}
module.exports = PhoneService;
