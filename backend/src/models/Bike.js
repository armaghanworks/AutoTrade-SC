'use strict';
const Vehicle = require('./Vehicle');
const { ValidationError } = require('../errors');

class Bike extends Vehicle {
  #engineCC;
  constructor(data) {
    super(data);
    this.#engineCC = data.engineCC;
  }
  get typeName() { return 'Bike'; }
  get engineCC() { return this.#engineCC; }

  validateSpecs() {
    if (!Number.isInteger(this.#engineCC) || this.#engineCC < 50 || this.#engineCC > 1500) {
      throw new ValidationError('Engine capacity must be between 50 and 1500 cc.', 'engineCC');
    }
  }
  // 0.3% of price, at least Rs 300.
  calculateListingFee() { return Math.max(300, Math.round(this.feeBasis * 0.003)); }
  // Bike averages differ less, so partial fuel credit only goes down to 90% of the wanted average.
  matchScore(prefs, ctx) { return this._score(prefs, 0.9, ctx); }

  toRow() { return { ...super.toRow(), body_type: null, seats: null, engine_cc: this.#engineCC }; }
}
module.exports = Bike;
