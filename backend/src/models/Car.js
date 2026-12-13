'use strict';
const Vehicle = require('./Vehicle');
const { ValidationError } = require('../errors');

const BODY_TYPES = ['Hatchback', 'Sedan', 'SUV', 'Crossover', 'Van', 'Pickup'];

class Car extends Vehicle {
  #bodyType; #seats;
  constructor(data) {
    super(data);
    this.#bodyType = data.bodyType;
    this.#seats = data.seats;
  }
  get typeName() { return 'Car'; }
  get bodyType() { return this.#bodyType; }
  get seats() { return this.#seats; }

  validateSpecs() {
    if (!BODY_TYPES.includes(this.#bodyType)) throw new ValidationError(`Body type must be one of: ${BODY_TYPES.join(', ')}.`, 'bodyType');
    if (!Number.isInteger(this.#seats) || this.#seats < 2 || this.#seats > 9) throw new ValidationError('Seats must be between 2 and 9.', 'seats');
  }
  // Informational fee shown to the seller (nothing is charged): 0.5% of price, at least Rs 1,000.
  calculateListingFee() { return Math.max(1000, Math.round(this.feeBasis * 0.005)); }
  // Cars give partial fuel credit down to 80% of the wanted average.
  matchScore(prefs, ctx) { return this._score(prefs, 0.8, ctx); }

  toRow() { return { ...super.toRow(), body_type: this.#bodyType, seats: this.#seats, engine_cc: null }; }
}
Car.BODY_TYPES = BODY_TYPES;
module.exports = Car;
