'use strict';
const { ValidationError } = require('../errors');
const { floorBounds, MIN_FLOOR_PERCENT } = require('../utils/negotiation');

const THIS_YEAR = () => new Date().getFullYear();

// Abstract parent class. Fields are private (#) and reached through getters (encapsulation).
// Subclasses Car and Bike override validateSpecs(), calculateListingFee() and matchScore() (polymorphism).
class Vehicle {
  #id; #ownerId; #categoryId; #locationId; #title; #brand; #model; #year; #price; #lowestPrice;
  #fuelAverage; #kilometers; #fuelType; #description; #photoUrl;

  constructor(data) {
    if (new.target === Vehicle) throw new Error('Vehicle is abstract');
    this.#id = data.id ?? null;
    this.#ownerId = data.ownerId;
    this.#categoryId = data.categoryId;
    this.#locationId = data.locationId;
    this.#title = data.title;
    this.#brand = data.brand;
    this.#model = data.model;
    this.#year = data.year;
    this.#price = data.price;
    this.#lowestPrice = data.lowestPrice ?? null; // lowest acceptable price, hidden from buyers
    this.#fuelAverage = data.fuelAverage;
    this.#kilometers = data.kilometers ?? 0;
    this.#fuelType = data.fuelType || 'Petrol';
    this.#description = data.description || '';
    this.#photoUrl = data.photoUrl || null;
  }

  get id() { return this.#id; }
  get ownerId() { return this.#ownerId; }
  get categoryId() { return this.#categoryId; }
  get locationId() { return this.#locationId; }
  get title() { return this.#title; }
  get brand() { return this.#brand; }
  get model() { return this.#model; }
  get year() { return this.#year; }
  get price() { return this.#price; }
  get lowestPrice() { return this.#lowestPrice; }
  get fuelAverage() { return this.#fuelAverage; }
  get kilometers() { return this.#kilometers; }
  get fuelType() { return this.#fuelType; }
  get description() { return this.#description; }
  get photoUrl() { return this.#photoUrl; }

  set price(value) {
    if (!(typeof value === 'number' && value > 0)) throw new ValidationError('Price must be greater than 0.', 'price');
    this.#price = value;
  }
  set photoUrl(value) { this.#photoUrl = value; }

  // Rules that apply to every vehicle (BR-5).
  validateCommon() {
    if (!this.#title || !this.#brand || !this.#model) throw new ValidationError('Title, brand and model are required.');
    if (!Number.isInteger(this.#year) || this.#year < 1980 || this.#year > THIS_YEAR()) {
      throw new ValidationError(`Year must be between 1980 and ${THIS_YEAR()}.`, 'year');
    }
    if (!(this.#price > 0)) throw new ValidationError('Price must be greater than 0.', 'price');
    if (this.#lowestPrice !== null) { // BR-10
      const { lowest, highest } = floorBounds(this.#price);
      if (!(this.#lowestPrice >= lowest && this.#lowestPrice <= highest)) {
        throw new ValidationError(`Lowest price you will accept must be between Rs ${lowest.toLocaleString('en-PK')} (${MIN_FLOOR_PERCENT}% of your price) and your asking price.`, 'lowestPrice');
      }
    }
    if (!(this.#fuelAverage > 0)) throw new ValidationError('Fuel average must be greater than 0.', 'fuelAverage');
    if (this.#kilometers < 0) throw new ValidationError('Kilometers cannot be negative.', 'kilometers');
  }

  // --- abstract methods (overridden in subclasses) ---
  get typeName() { throw new Error('abstract'); }
  validateSpecs() { throw new Error('abstract'); }
  calculateListingFee() { throw new Error('abstract'); }
  matchScore() { throw new Error('abstract'); }

  // Shared scoring used by subclasses. fuelTolerance is the lowest share of the wanted fuel average that still earns partial credit.
  // Weights: budget 40, type 30, fuel average 20, city 10 (total 100).
  _score(prefs, fuelTolerance) {
    let score = 0;
    const reasons = [];
    if (this.#price <= prefs.maxBudget) { score += 40; reasons.push('within your budget'); }
    else if (this.#price <= prefs.maxBudget * 1.1) { score += 20; reasons.push('slightly above your budget'); }

    if (!prefs.categoryId || prefs.categoryId === this.#categoryId) { score += 30; reasons.push(`a ${this.typeName.toLowerCase()}`); }

    if (this.#fuelAverage >= prefs.minFuelAvg) { score += 20; reasons.push(`${this.#fuelAverage} km/l`); }
    else if (this.#fuelAverage >= prefs.minFuelAvg * fuelTolerance) {
      score += Math.round(20 * (this.#fuelAverage / prefs.minFuelAvg));
      reasons.push(`${this.#fuelAverage} km/l, a little under your target`);
    }

    if (prefs.locationId && prefs.locationId === this.#locationId) { score += 10; reasons.push('in your city'); }
    return { score: Math.min(100, score), reasons };
  }

  toRow() {
    return {
      owner_id: this.#ownerId, category_id: this.#categoryId, location_id: this.#locationId,
      title: this.#title, brand: this.#brand, model_name: this.#model, model_year: this.#year, price: this.#price, lowest_price: this.#lowestPrice,
      fuel_average: this.#fuelAverage, kilometers: this.#kilometers, fuel_type: this.#fuelType,
      description: this.#description, photo_url: this.#photoUrl,
    };
  }
}
module.exports = Vehicle;
