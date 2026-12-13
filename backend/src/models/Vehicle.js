'use strict';
const { ValidationError } = require('../errors');
const { floorBounds, MIN_FLOOR_PERCENT } = require('../utils/negotiation');
const rental = require('../utils/rental');

const THIS_YEAR = () => new Date().getFullYear();

// Abstract parent class. Fields are private (#) and reached through getters (encapsulation).
// Subclasses Car and Bike override validateSpecs(), calculateListingFee() and matchScore() (polymorphism).
class Vehicle {
  #id; #ownerId; #categoryId; #locationId; #title; #brand; #model; #year; #price; #lowestPrice;
  #listingType; #rentPerDay; #rentMinDays; #rentMaxDays;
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
    this.#listingType = data.listingType || 'SALE'; // SALE or RENT
    this.#price = data.price ?? null;               // SALE ads only
    this.#lowestPrice = data.lowestPrice ?? null;   // SALE ads only: lowest acceptable price, hidden from buyers
    this.#rentPerDay = data.rentPricePerDay ?? null; // RENT ads only
    this.#rentMinDays = data.rentMinDays ?? null;
    this.#rentMaxDays = data.rentMaxDays ?? null;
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
  get listingType() { return this.#listingType; }
  get isRental() { return this.#listingType === 'RENT'; }
  get rentPricePerDay() { return this.#rentPerDay; }
  get rentMinDays() { return this.#rentMinDays; }
  get rentMaxDays() { return this.#rentMaxDays; }
  // Amount the informational listing fee is based on: the asking price, or about a month of rent for a rental.
  get feeBasis() { return this.isRental ? (this.#rentPerDay || 0) * 30 : (this.#price || 0); }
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
    if (!rental.LISTING_TYPES.includes(this.#listingType)) throw new ValidationError('Choose whether the vehicle is for sale or for rent.', 'listingType');
    if (this.isRental) this.#validateRental(); else this.#validateSale();
    if (!(this.#fuelAverage > 0)) throw new ValidationError('Fuel average must be greater than 0.', 'fuelAverage');
    if (this.#kilometers < 0) throw new ValidationError('Kilometers cannot be negative.', 'kilometers');
  }

  #validateSale() {
    if (!(this.#price > 0)) throw new ValidationError('Price must be greater than 0.', 'price');
    if (this.#lowestPrice !== null) { // BR-10
      const { lowest, highest } = floorBounds(this.#price);
      if (!(this.#lowestPrice >= lowest && this.#lowestPrice <= highest)) {
        throw new ValidationError(`Lowest price you will accept must be between Rs ${lowest.toLocaleString('en-PK')} (${MIN_FLOOR_PERCENT}% of your price) and your asking price.`, 'lowestPrice');
      }
    }
  }

  // A rental has a price per day and the shortest / longest booking the owner allows. No hidden floor price.
  #validateRental() {
    const rate = this.#rentPerDay;
    if (!(typeof rate === 'number' && rate > 0 && rate <= rental.MAX_RATE_PER_DAY)) {
      throw new ValidationError(`Rent per day must be more than 0 and at most Rs ${rental.MAX_RATE_PER_DAY.toLocaleString('en-PK')}.`, 'rentPricePerDay');
    }
    const okDays = (n) => Number.isInteger(n) && n >= 1 && n <= rental.MAX_DAYS_LIMIT;
    if (!okDays(this.#rentMinDays)) throw new ValidationError(`Minimum rental days must be a whole number from 1 to ${rental.MAX_DAYS_LIMIT}.`, 'rentMinDays');
    if (!okDays(this.#rentMaxDays)) throw new ValidationError(`Maximum rental days must be a whole number from 1 to ${rental.MAX_DAYS_LIMIT}.`, 'rentMaxDays');
    if (this.#rentMinDays > this.#rentMaxDays) throw new ValidationError('Minimum days cannot be more than maximum days.', 'rentMinDays');
  }

  // --- abstract methods (overridden in subclasses) ---
  get typeName() { throw new Error('abstract'); }
  validateSpecs() { throw new Error('abstract'); }
  calculateListingFee() { throw new Error('abstract'); }
  matchScore(prefs, ctx) { throw new Error('abstract'); }

  // Shared scoring used by subclasses. fuelTolerance is the lowest share of the wanted fuel average that still earns partial credit.
  // Weights: budget 40, type 30, fuel average 20, city 10 (total 100).
  // The same weights score a rental when the user is looking to rent (prefs.goal === 'RENT'): the cost is then the rent per day.
  // A sale ad is never scored for a renter and a rental is never scored for a buyer (score 0).
  // ctx (rentals only) adds availability to the reasons: { wanted: {from, to}, availableNow }.
  _score(prefs, fuelTolerance, ctx = {}) {
    const wantRent = prefs.goal === 'RENT';
    if (this.isRental !== wantRent) return { score: 0, reasons: [] };
    const cost = wantRent ? this.#rentPerDay : this.#price;
    const budget = wantRent ? prefs.rentMaxPerDay : prefs.maxBudget;
    const what = wantRent ? 'daily budget' : 'budget';
    let score = 0;
    const reasons = [];
    if (cost <= budget) { score += 40; reasons.push(`within your ${what}`); }
    else if (cost <= budget * 1.1) { score += 20; reasons.push(`slightly above your ${what}`); }

    if (!prefs.categoryId || prefs.categoryId === this.#categoryId) { score += 30; reasons.push(`a ${this.typeName.toLowerCase()}`); }

    if (this.#fuelAverage >= prefs.minFuelAvg) { score += 20; reasons.push(`${this.#fuelAverage} km/l`); }
    else if (this.#fuelAverage >= prefs.minFuelAvg * fuelTolerance) {
      score += Math.round(20 * (this.#fuelAverage / prefs.minFuelAvg));
      reasons.push(`${this.#fuelAverage} km/l, a little under your target`);
    }

    if (prefs.locationId && prefs.locationId === this.#locationId) { score += 10; reasons.push('in your city'); }
    if (wantRent) {
      if (ctx.wanted) reasons.push('free on your days');
      else if (ctx.availableNow) reasons.push('available now');
      else reasons.push('booked right now');
    }
    return { score: Math.min(100, score), reasons };
  }

  toRow() {
    return {
      owner_id: this.#ownerId, category_id: this.#categoryId, location_id: this.#locationId,
      title: this.#title, brand: this.#brand, model_name: this.#model, model_year: this.#year,
      listing_type: this.#listingType,
      price: this.isRental ? null : this.#price, lowest_price: this.isRental ? null : this.#lowestPrice,
      rent_price_per_day: this.isRental ? this.#rentPerDay : null,
      rent_min_days: this.isRental ? this.#rentMinDays : null, rent_max_days: this.isRental ? this.#rentMaxDays : null,
      fuel_average: this.#fuelAverage, kilometers: this.#kilometers, fuel_type: this.#fuelType,
      description: this.#description, photo_url: this.#photoUrl,
    };
  }
}
module.exports = Vehicle;
