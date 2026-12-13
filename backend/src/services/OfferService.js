'use strict';
const v = require('../utils/validators');
const Offer = require('../models/Offer');
const { ForbiddenError, NotFoundError, ConflictError, ValidationError, RateLimitError } = require('../errors');
const { MAX_TOO_LOW_TRIES, TOO_LOW_WINDOW_MS } = require('../utils/negotiation');

const rs = (n) => 'Rs ' + Math.round(n).toLocaleString('en-PK');
const TOO_LOW = 'Price is too low, not acceptable.';

// Offers are negotiations: the buyer offers, the seller accepts, rejects or counters, and the two can keep going back and forth
// (and chat) until one accepts, the seller rejects, or the buyer withdraws. The seller's hidden lowest price is never sent to buyers.
class OfferService {
  #tooLow = new Map(); // "buyerId:vehicleId" -> times of recent too-low tries (stops guessing the hidden price)

  constructor({ offerRepo, vehicleRepo, notificationService, phoneService, now = () => Date.now() }) {
    this.phone = phoneService; // who may see whose phone number
    this.offers = offerRepo;
    this.vehicles = vehicleRepo;
    this.notifications = notificationService;
    this.now = now;
  }

  // BR-11: a price below the seller's hidden lowest price is refused with a plain message, and repeated tries are limited.
  #checkLowest(buyerId, vehicle, amount) {
    if (amount >= Number(vehicle.lowest_price)) return;
    const key = `${buyerId}:${vehicle.vehicle_id}`;
    const recent = (this.#tooLow.get(key) || []).filter((t) => this.now() - t < TOO_LOW_WINDOW_MS);
    if (recent.length >= MAX_TOO_LOW_TRIES) {
      throw new RateLimitError('Too many prices that are too low. Please wait a while before trying again.');
    }
    recent.push(this.now());
    this.#tooLow.set(key, recent);
    throw new ValidationError(TOO_LOW, 'amount');
  }

  #cleanMessage(input) {
    if (input === undefined || input === null || String(input).trim() === '') return null;
    return v.string(input, 'Message', { max: 500 });
  }

  async makeOffer(user, vehicleId, amountInput, messageInput) {
    if (!user.can('make_offer')) throw new ForbiddenError('Please verify your CNIC first.');
    const row = await this.vehicles.findRowById(v.id(vehicleId, 'Vehicle id'));
    if (!row) throw new NotFoundError('Vehicle not found.');
    if (row.owner_id === user.id) throw new ForbiddenError('You cannot make an offer on your own ad.'); // BR-6
    if (row.listing_type === 'RENT') throw new ConflictError('This vehicle is for rent. Send a booking request instead of an offer.');
    if (row.listing_status !== 'ACTIVE') throw new ConflictError('This vehicle is no longer available.'); // BR-4
    const amount = v.number(amountInput, 'Offer amount', { gt: 0, max: 1e10 });
    const message = this.#cleanMessage(messageInput);
    this.#checkLowest(user.id, row, amount);

    const id = await this.offers.transaction(async () => {
      await this.offers.replaceOpenOffers(row.vehicle_id, user.id); // BR-7
      const offerId = await this.offers.create(row.vehicle_id, user.id, amount);
      await this.offers.addEvent({ offerId, senderId: user.id, kind: 'OFFER', amount, message });
      return offerId;
    });
    await this.notifications.notify(row.owner_id, 'OFFER_RECEIVED', `${user.name} offered ${rs(amount)} for ${row.title}.`, '#/my-ads');
    return { id, status: 'OPEN', amount, turn: 'SELLER' };
  }

  async listMine(user) {
    return (await this.offers.listByBuyer(user.id)).map((o) => ({
      id: o.offer_id, vehicleId: o.vehicle_id, title: o.title, category: o.category_name, photoUrl: o.photo_url,
      askingPrice: o.asking_price, amount: o.amount, status: o.status, turn: o.turn, adStatus: o.listing_status, createdAt: o.created_at,
    }));
  }

  async listForVehicle(user, vehicleId) {
    const row = await this.vehicles.findRowById(v.id(vehicleId, 'Vehicle id'));
    if (!row) throw new NotFoundError('Vehicle not found.');
    if (row.owner_id !== user.id) throw new ForbiddenError('Only the owner can see offers on this ad.');
    const asked = await this.phone.byBuyerForVehicle(row.vehicle_id); // phone requests on this ad, by buyer
    return (await this.offers.listByVehicle(row.vehicle_id)).map((o) => ({
      id: o.offer_id, buyerName: o.buyer_name, buyerVerified: o.buyer_status === 'VERIFIED',
      amount: o.amount, status: o.status, turn: o.turn, createdAt: o.created_at,
      phoneStatus: (asked.get(o.buyer_id) || {}).status || 'NONE', // lets the seller see "asked for your number" in the list
    }));
  }

  // Loads an offer and works out whether the user is its seller or its buyer. Anyone else is refused.
  async #loadForParty(user, offerId) {
    const row = await this.offers.findById(v.id(offerId, 'Offer id'));
    if (!row) throw new NotFoundError('Offer not found.');
    const vehicle = await this.vehicles.findRowById(row.vehicle_id);
    if (!vehicle) throw new NotFoundError('Vehicle not found.');
    let role = null;
    if (vehicle.owner_id === user.id) role = 'seller';
    else if (row.buyer_id === user.id) role = 'buyer';
    if (!role) throw new ForbiddenError('Only the seller can answer this offer.');
    return { offer: new Offer(row), row, vehicle, role };
  }

  #other(role, offer, vehicle) { return role === 'seller' ? offer.buyerId : vehicle.owner_id; }
  #link(role, vehicle) { return role === 'seller' ? '#/my-offers' : '#/my-ads'; } // where the OTHER person looks

  // The whole conversation of one offer, for its two people only.
  async thread(user, offerId) {
    const { offer, vehicle, role } = await this.#loadForParty(user, offerId);
    const events = await this.offers.events(offer.id);
    const buyerRow = await this.offers.listByVehicle(vehicle.vehicle_id);
    const buyerName = (buyerRow.find((o) => o.offer_id === offer.id) || {}).buyer_name;
    return {
      offer: {
        id: offer.id, vehicleId: vehicle.vehicle_id, title: vehicle.title, askingPrice: vehicle.price, amount: offer.amount, status: offer.status, turn: offer.turn,
        adStatus: vehicle.listing_status, you: role, otherName: role === 'seller' ? buyerName : vehicle.seller_name,
        ...(role === 'seller' ? { lowestPrice: vehicle.lowest_price } : {}), // only the seller sees the hidden price
      },
      events: events.map((e) => ({ id: e.event_id, kind: e.kind, amount: e.amount, message: e.message, at: e.created_at, mine: e.sender_id === user.id, senderName: e.sender_name })),
      // who may see whose phone number: the number is only in here if the seller allowed it
      contact: await this.phone.contactFor(user, { vehicleId: vehicle.vehicle_id, ownerId: vehicle.owner_id, ownerPhone: vehicle.seller_phone }, offer.buyerId, ['OPEN', 'ACCEPTED'].includes(offer.status)),
    };
  }

  // A counter offer. Seller: between their lowest price and their asking price, above the buyer's price.
  // Buyer: below the seller's price and not below the hidden lowest price.
  async counter(user, offerId, amountInput, messageInput) {
    const { offer, vehicle, role } = await this.#loadForParty(user, offerId);
    if (!offer.isOpen()) throw new ConflictError('This negotiation is closed.');
    if (vehicle.listing_status !== 'ACTIVE') throw new ConflictError('This ad is not active right now.');
    if (offer.turn.toLowerCase() !== role) throw new ConflictError('Please wait for the other person to reply first.');
    const amount = v.number(amountInput, 'Amount', { gt: 0, max: 1e10 });
    const message = this.#cleanMessage(messageInput);

    if (role === 'seller') {
      if (amount > Number(vehicle.price)) throw new ValidationError('Your counter cannot be above your asking price.', 'amount');
      if (amount < Number(vehicle.lowest_price)) throw new ValidationError('Your counter cannot be below your lowest acceptable price.', 'amount');
      if (amount <= Number(offer.amount)) throw new ValidationError("A counter must be higher than the buyer's offer. Accept the offer instead.", 'amount');
    } else {
      if (amount >= Number(offer.amount)) throw new ValidationError("Your counter must be lower than the seller's price. Accept it instead.", 'amount');
      this.#checkLowest(user.id, vehicle, amount);
    }
    const next = role === 'seller' ? 'BUYER' : 'SELLER';
    await this.offers.transaction(async () => {
      await this.offers.setAmountAndTurn(offer.id, amount, next);
      await this.offers.addEvent({ offerId: offer.id, senderId: user.id, kind: 'COUNTER', amount, message });
    });
    await this.notifications.notify(this.#other(role, offer, vehicle), 'OFFER_COUNTER', `${user.name} countered with ${rs(amount)} on ${vehicle.title}.`, this.#link(role, vehicle));
    return { id: offer.id, status: 'OPEN', amount, turn: next };
  }

  // Chat: either person can write at any time while the offer is open. It does not change the price or the turn.
  async message(user, offerId, textInput) {
    const { offer, vehicle, role } = await this.#loadForParty(user, offerId);
    if (!offer.isOpen()) throw new ConflictError('This negotiation is closed.');
    const text = v.string(textInput, 'Message', { max: 500 });
    await this.offers.addEvent({ offerId: offer.id, senderId: user.id, kind: 'MESSAGE', message: text });
    await this.notifications.notify(this.#other(role, offer, vehicle), 'OFFER_MESSAGE', `${user.name} sent a message about ${vehicle.title}.`, this.#link(role, vehicle));
    return { sent: true };
  }

  // BR-8: accepting sells the ad and declines every other open offer, all in one transaction.
  // The person whose turn it is can accept: the seller accepts the buyer's price, the buyer accepts the seller's counter.
  async accept(user, offerId) {
    const { offer, vehicle, role } = await this.#loadForParty(user, offerId);
    if (vehicle.listing_status !== 'ACTIVE') throw new ConflictError('This ad is no longer active.');
    if (offer.isOpen() && offer.turn.toLowerCase() !== role) {
      if (role === 'buyer') throw new ForbiddenError('Only the seller can answer this offer.');
      throw new ConflictError('Please wait for the buyer to answer your counter offer.');
    }
    offer.accept(); // throws if the offer was already answered
    const declined = await this.offers.transaction(async () => {
      await this.offers.setStatus(offer.id, 'ACCEPTED');
      await this.offers.addEvent({ offerId: offer.id, senderId: user.id, kind: 'ACCEPT', amount: offer.amount });
      await this.vehicles.setStatus(vehicle.vehicle_id, 'SOLD');
      return this.offers.declineOpenExcept(vehicle.vehicle_id, offer.id);
    });
    if (role === 'seller') {
      await this.notifications.notify(offer.buyerId, 'OFFER_ACCEPTED', `Your offer of ${rs(offer.amount)} for ${vehicle.title} was accepted.`, `#/vehicle/${vehicle.vehicle_id}`);
    } else {
      await this.notifications.notify(vehicle.owner_id, 'OFFER_ACCEPTED', `${user.name} accepted your price of ${rs(offer.amount)} for ${vehicle.title}.`, '#/my-ads');
    }
    for (const o of declined) await this.notifications.notify(o.buyer_id, 'OFFER_DECLINED', `${vehicle.title} was sold to another buyer.`, `#/vehicle/${vehicle.vehicle_id}`);
    return { status: 'ACCEPTED', adStatus: 'SOLD' };
  }

  // The seller can say no at any time while the offer is open.
  async reject(user, offerId) {
    const { offer, vehicle, role } = await this.#loadForParty(user, offerId);
    if (role !== 'seller') throw new ForbiddenError('Only the seller can answer this offer.');
    offer.reject();
    await this.offers.setStatus(offer.id, 'REJECTED');
    await this.offers.addEvent({ offerId: offer.id, senderId: user.id, kind: 'REJECT', amount: offer.amount });
    await this.notifications.notify(offer.buyerId, 'OFFER_REJECTED', `Your offer of ${rs(offer.amount)} for ${vehicle.title} was not accepted.`, `#/vehicle/${vehicle.vehicle_id}`);
    return { status: 'REJECTED' };
  }

  // The buyer can walk away at any time while the offer is open.
  async withdraw(user, offerId) {
    const { offer, vehicle, role } = await this.#loadForParty(user, offerId);
    if (role !== 'buyer') throw new ForbiddenError('Only the buyer can withdraw this offer.');
    offer.withdraw();
    await this.offers.setStatus(offer.id, 'WITHDRAWN');
    await this.offers.addEvent({ offerId: offer.id, senderId: user.id, kind: 'WITHDRAW', amount: offer.amount });
    await this.notifications.notify(vehicle.owner_id, 'OFFER_WITHDRAWN', `${user.name} withdrew the offer on ${vehicle.title}.`, '#/my-ads');
    return { status: 'WITHDRAWN' };
  }
}
module.exports = OfferService;
