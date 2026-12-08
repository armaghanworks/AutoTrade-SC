'use strict';
const { ConflictError } = require('../errors');

// An offer is a small negotiation. While it is OPEN, the price can go back and forth (turn says who must answer next).
// It ends once: OPEN -> ACCEPTED / REJECTED / WITHDRAWN / DECLINED / REPLACED, and never goes back.
class Offer {
  #id; #vehicleId; #buyerId; #amount; #status; #turn;
  constructor(row) {
    this.#id = row.offer_id;
    this.#vehicleId = row.vehicle_id;
    this.#buyerId = row.buyer_id;
    this.#amount = row.amount;
    this.#status = row.status;
    this.#turn = row.turn || 'SELLER';
  }
  get id() { return this.#id; }
  get vehicleId() { return this.#vehicleId; }
  get buyerId() { return this.#buyerId; }
  get amount() { return this.#amount; }
  get status() { return this.#status; }
  get turn() { return this.#turn; }
  isOpen() { return this.#status === 'OPEN'; }

  #moveTo(next) {
    if (!this.isOpen()) throw new ConflictError('This offer has already been answered.');
    this.#status = next;
    return next;
  }
  accept() { return this.#moveTo('ACCEPTED'); }
  reject() { return this.#moveTo('REJECTED'); }
  withdraw() { return this.#moveTo('WITHDRAWN'); }
  decline() { return this.#moveTo('DECLINED'); }
}
module.exports = Offer;
