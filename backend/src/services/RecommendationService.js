'use strict';
const v = require('../utils/validators');
const vehicleView = require('../utils/vehicleView');
const VehicleFactory = require('../models/VehicleFactory');
const rules = require('../utils/rental');
const { parseDay, diffDays } = require('../utils/dates');
const { isFree } = require('../utils/availability');
const { ValidationError, AiServiceError } = require('../errors');

const SHORTLIST_SIZE = 20;
const RESULT_SIZE = 5;
const CACHE_MS = 60 * 1000;

class RecommendationService {
  constructor({ vehicleRepo, preferenceRepo, lookupRepo, geminiClient, bookingService }) {
    this.bookings = bookingService; // today's date and which rentals are free
    this.vehicles = vehicleRepo;
    this.preferences = preferenceRepo;
    this.lookup = lookupRepo;
    this.gemini = geminiClient;
    this.cache = new Map(); // key -> { at, value }  (short cache protects the free AI quota)
  }

  // ---------- preferences (FR-REC-1, FR-REC-2) ----------
  // goal: BUY (budget in total Rs) or RENT (budget per day, and optionally the days the person needs a vehicle).
  // Both budgets are kept, so switching between buying and renting never loses the other one.
  async getPreferences(user) {
    const p = await this.preferences.find(user.id);
    if (!p) return null;
    const loc = p.location_id ? await this.lookup.locationById(p.location_id) : null;
    // saved rental days that are already in the past are simply ignored
    const datesStillValid = p.rent_from && p.rent_to && p.rent_from >= this.bookings.today();
    return {
      goal: p.goal || 'BUY',
      maxBudget: p.max_budget ?? null,
      rentMaxPerDay: p.rent_max_per_day ?? null,
      rentFrom: datesStillValid ? p.rent_from : null,
      rentTo: datesStillValid ? p.rent_to : null,
      categoryId: p.category_id,
      minFuelAvg: p.min_fuel_avg,
      locationId: p.location_id,
      locationName: loc ? loc.city : '',
    };
  }

  async savePreferences(user, input) {
    const existing = await this.getPreferences(user); // what is already saved (used when a field is left out)
    const blank = (x) => x === undefined || x === null || x === '';
    const goal = v.oneOf(String(blank(input.goal) ? 'BUY' : input.goal).toUpperCase(), 'Goal', ['BUY', 'RENT']);
    const minFuelAvg = v.number(input.minFuelAvg, 'Minimum fuel average', { min: 0, max: 200 });
    const categoryId = input.categoryId ? v.id(input.categoryId, 'Vehicle type') : null;
    const locationId = input.locationId ? v.id(input.locationId, 'Location') : null;
    if (categoryId && !(await this.lookup.categoryById(categoryId))) throw new ValidationError('Choose Car or Bike.', 'categoryId');
    if (locationId && !(await this.lookup.locationById(locationId))) throw new ValidationError('Choose a location from the list.', 'locationId');

    // The budget of the chosen goal is required. The other one is kept as it was unless a new value is sent.
    let maxBudget = existing ? existing.maxBudget : null;
    if (goal === 'BUY' || !blank(input.maxBudget)) maxBudget = v.number(input.maxBudget, 'Budget', { gt: 0, max: 1e10 });
    let rentMaxPerDay = existing ? existing.rentMaxPerDay : null;
    if (goal === 'RENT' || !blank(input.rentMaxPerDay)) rentMaxPerDay = v.number(input.rentMaxPerDay, 'Rent budget per day', { gt: 0, max: rules.MAX_RATE_PER_DAY });

    // Optional days: sent together, or both blank to clear. Not sent at all = keep.
    let rentFrom = existing ? existing.rentFrom : null;
    let rentTo = existing ? existing.rentTo : null;
    if (input.rentFrom !== undefined || input.rentTo !== undefined) {
      if (blank(input.rentFrom) && blank(input.rentTo)) { rentFrom = null; rentTo = null; }
      else {
        rentFrom = parseDay(blank(input.rentFrom) ? input.rentTo : input.rentFrom, 'rentFrom');
        rentTo = parseDay(blank(input.rentTo) ? rentFrom : input.rentTo, 'rentTo');
        if (rentFrom < this.bookings.today()) throw new ValidationError('The start date cannot be in the past.', 'rentFrom');
        if (rentTo < rentFrom) throw new ValidationError('The end date must be on or after the start date.', 'rentTo');
        if (diffDays(rentFrom, rentTo) + 1 > rules.MAX_DAYS_LIMIT) throw new ValidationError(`Choose at most ${rules.MAX_DAYS_LIMIT} days.`, 'rentTo');
      }
    }
    await this.preferences.save(user.id, { goal, maxBudget, rentMaxPerDay, rentFrom, rentTo, categoryId, minFuelAvg, locationId });
    this.cache.delete(`u${user.id}`);
    return this.getPreferences(user);
  }

  // ---------- recommendations (FR-REC-3..7) ----------
  async recommend(user) {
    const prefs = await this.getPreferences(user);
    if (!prefs) throw new ValidationError('Tell us your budget and fuel average first.');
    if (prefs.goal === 'RENT') return this.#recommendRentals(user, prefs);
    if (prefs.maxBudget === null) throw new ValidationError('Set a budget for buying first.', 'maxBudget');

    const cached = this.cache.get(`u${user.id}`);
      if (cached && Date.now() - cached.at < CACHE_MS) {
      // BR-12: an ad may have been sold or hidden since the answer was cached, so check it is still ACTIVE.
      const ids = cached.value.items.map((i) => i.id);
      const stillActive = new Set((await this.vehicles.findActiveByIds(ids)).map((r) => r.vehicle_id));
      if (ids.every((id) => stillActive.has(id))) return cached.value;
      this.cache.delete(`u${user.id}`); // something changed: build a fresh answer below
    }

    // BR-12: only ACTIVE ads that exist in the database can ever be recommended.
    const candidates = await this.vehicles.shortlistCandidates({ maxBudget: prefs.maxBudget, categoryId: prefs.categoryId, excludeOwnerId: user.id });
    const scored = candidates
      .map((row) => {
        const vehicle = VehicleFactory.fromRow(row);
        const raw = vehicle.matchScore(prefs); // polymorphic call through the Vehicle type
        const score = Number.isFinite(raw.score) ? raw.score : 0;
        return { row, vehicle, score, reasons: raw.reasons || [] };
      })
      .sort((a, b) => b.score - a.score || b.vehicle.year - a.vehicle.year || a.vehicle.price - b.vehicle.price); // ties: newer first, then cheaper
    const shortlist = scored.slice(0, SHORTLIST_SIZE);

    let result;
    if (!shortlist.length) {
      result = { source: 'rules', items: [] };
    } else {
      try {
        result = { source: 'ai', items: await this.#askAi(prefs, shortlist) };
      } catch (err) {
        if (!(err instanceof AiServiceError)) throw err;
        // BR-13: the AI failed, so use the rule-based scores instead.
        result = { source: 'rules', items: this.#fallback(shortlist) };
      }
    }
    const value = { ...result, preferences: prefs };
    this.cache.set(`u${user.id}`, { at: Date.now(), value });
    return value;
  }

  // ---------- renting: the same pipeline (database shortlist -> AI -> every id checked -> rules fallback) ----------
  async #recommendRentals(user, prefs) {
    const key = `u${user.id}`;
    const wanted = prefs.rentFrom ? { from: prefs.rentFrom, to: prefs.rentTo, days: diffDays(prefs.rentFrom, prefs.rentTo) + 1 } : null;

    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.at < CACHE_MS) {
      const ids = cached.value.items.map((i) => i.id);
      const stillActive = new Set((await this.vehicles.findActiveByIds(ids)).map((r) => r.vehicle_id));
      let ok = ids.every((id) => stillActive.has(id));
      if (ok && wanted) { // somebody may have booked one of them since
        const index = await this.bookings.availabilityIndex();
        ok = ids.every((id) => isFree(index.get(id).ranges, wanted.from, wanted.to));
      }
      if (ok) return cached.value;
      this.cache.delete(key);
    }

    // BR-12: only ACTIVE rentals that exist in the database can ever be recommended.
    const candidates = await this.vehicles.shortlistRentals({ maxPerDay: prefs.rentMaxPerDay, categoryId: prefs.categoryId, excludeOwnerId: user.id });
    const index = await this.bookings.availabilityIndex();
    const scored = [];
    for (const row of candidates) {
      const availability = index.get(row.vehicle_id);
      if (wanted) { // with days given, a rental that cannot be booked for them is never suggested
        if (wanted.days < row.rent_min_days || wanted.days > row.rent_max_days) continue;
        if (!isFree(availability.ranges, wanted.from, wanted.to)) continue;
      }
      const vehicle = VehicleFactory.fromRow(row);
      const raw = vehicle.matchScore(prefs, { wanted, availableNow: availability.state === 'AVAILABLE' });
      scored.push({ row, vehicle, availability, wanted, score: Number.isFinite(raw.score) ? raw.score : 0, reasons: raw.reasons || [] });
    }
    const free = (s) => Number(s.availability.state === 'AVAILABLE');
    scored.sort((a, b) => b.score - a.score || free(b) - free(a) || a.vehicle.rentPricePerDay - b.vehicle.rentPricePerDay); // ties: free now first, then cheaper
    const shortlist = scored.slice(0, SHORTLIST_SIZE);

    let result;
    if (!shortlist.length) result = { source: 'rules', items: [] };
    else {
      try { result = { source: 'ai', items: await this.#askAi(prefs, shortlist) }; }
      catch (err) {
        if (!(err instanceof AiServiceError)) throw err;
        result = { source: 'rules', items: this.#fallback(shortlist) }; // BR-13
      }
    }
    const value = { ...result, preferences: prefs };
    this.cache.set(key, { at: Date.now(), value });
    return value;
  }

  async #askAi(prefs, shortlist) {
    const rent = prefs.goal === 'RENT';
    const category = prefs.categoryId ? (await this.lookup.categoryById(prefs.categoryId)).name : 'Car or Bike';
    const city = prefs.locationId ? (await this.lookup.locationById(prefs.locationId)).city : 'any';
    // Only preferences and public ad details are sent. Never a name, phone or e-mail (FR-REC-4).
    const wanted = shortlist[0] && shortlist[0].wanted;
    const aiPrefs = rent
      ? { goal: 'RENT', maxRentPerDayRs: prefs.rentMaxPerDay, type: category, minFuelAvgKmPerL: prefs.minFuelAvg, city, wantedDays: wanted ? { from: wanted.from, to: wanted.to, days: wanted.days } : null }
      : { maxBudget: prefs.maxBudget, type: category, minFuelAvgKmPerL: prefs.minFuelAvg, city };
    const aiList = shortlist.map((s) => ({
      id: s.vehicle.id, type: s.vehicle.typeName, brand: s.vehicle.brand, model: s.vehicle.model, year: s.vehicle.year,
      ...(rent
        ? { rentPerDayRs: s.vehicle.rentPricePerDay, minDays: s.vehicle.rentMinDays, maxDays: s.vehicle.rentMaxDays, availableNow: s.availability.state === 'AVAILABLE', freeOnWantedDays: Boolean(wanted) }
        : { price: s.vehicle.price }),
      fuelAverage: s.vehicle.fuelAverage, city: s.row.city,
    }));

    const reply = await (rent ? this.gemini.rank(aiPrefs, aiList, { mode: 'RENT' }) : this.gemini.rank(aiPrefs, aiList));

    // FR-REC-5: keep only ids that are in the shortlist (a Set), drop duplicates and anything invented.
    const allowed = new Map(shortlist.map((s) => [s.vehicle.id, s]));
    const seen = new Set();
    const items = [];
    for (const entry of reply) {
      const id = Number(entry && entry.id);
      if (!allowed.has(id) || seen.has(id)) continue;
      seen.add(id);
      const s = allowed.get(id);
      const reason = typeof entry.reason === 'string' && entry.reason.trim() ? entry.reason.trim().slice(0, 180) : this.#reasonText(s.reasons);
      items.push(this.#toItem(s, reason));
      if (items.length === RESULT_SIZE) break;
    }
    if (!items.length) throw new AiServiceError('AI reply had no usable ads.');
    return items;
  }

  // One suggestion as sent to the browser. A rental also carries its public availability and, when days were given, a price quote.
  #toItem(s, reason) {
    const item = { ...vehicleView(s.row, { availability: s.availability }), matchPercent: s.score, reason };
    if (s.row.listing_type === 'RENT' && s.wanted) {
      item.quote = { from: s.wanted.from, to: s.wanted.to, days: s.wanted.days, total: Math.round(Number(s.row.rent_price_per_day) * s.wanted.days * 100) / 100 };
    }
    return item;
  }

  #fallback(shortlist) {
    return shortlist.slice(0, RESULT_SIZE).map((s) => this.#toItem(s, this.#reasonText(s.reasons)));
  }

  #reasonText(reasons) {
    if (!reasons.length) return 'Closest match to your preferences.';
    const text = reasons.join(', ');
    return text.charAt(0).toUpperCase() + text.slice(1) + '.';
  }
}
module.exports = RecommendationService;