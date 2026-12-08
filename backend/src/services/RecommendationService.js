'use strict';
const v = require('../utils/validators');
const vehicleView = require('../utils/vehicleView');
const VehicleFactory = require('../models/VehicleFactory');
const { ValidationError, AiServiceError } = require('../errors');

const SHORTLIST_SIZE = 20;
const RESULT_SIZE = 5;
const CACHE_MS = 60 * 1000;

class RecommendationService {
  constructor({ vehicleRepo, preferenceRepo, lookupRepo, geminiClient }) {
    this.vehicles = vehicleRepo;
    this.preferences = preferenceRepo;
    this.lookup = lookupRepo;
    this.gemini = geminiClient;
    this.cache = new Map(); // key -> { at, value }  (short cache protects the free AI quota)
  }

  // ---------- preferences (FR-REC-1, FR-REC-2) ----------
  async getPreferences(user) {
    const p = await this.preferences.find(user.id);
    if (!p) return null;
    const loc = p.location_id ? await this.lookup.locationById(p.location_id) : null;
    return {
      maxBudget: p.max_budget,
      categoryId: p.category_id,
      minFuelAvg: p.min_fuel_avg,
      locationId: p.location_id,
      locationName: loc ? loc.city : '',
    };
  }

  async savePreferences(user, input) {
    const maxBudget = v.number(input.maxBudget, 'Budget', { gt: 0, max: 1e10 });    
    const minFuelAvg = v.number(input.minFuelAvg, 'Minimum fuel average', { min: 0, max: 200 });
    const categoryId = input.categoryId ? v.id(input.categoryId, 'Vehicle type') : null;
    const locationId = input.locationId ? v.id(input.locationId, 'Location') : null;
    if (categoryId && !(await this.lookup.categoryById(categoryId))) throw new ValidationError('Choose Car or Bike.', 'categoryId');
    if (locationId && !(await this.lookup.locationById(locationId))) throw new ValidationError('Choose a location from the list.', 'locationId');
    const prefs = { maxBudget, categoryId, minFuelAvg, locationId };
    await this.preferences.save(user.id, prefs);
    this.cache.delete(`u${user.id}`);
    return prefs;
  }

  // ---------- recommendations (FR-REC-3..7) ----------
  async recommend(user) {
    const prefs = await this.getPreferences(user);
    if (!prefs) throw new ValidationError('Tell us your budget and fuel average first.');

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

  async #askAi(prefs, shortlist) {
    const category = prefs.categoryId ? (await this.lookup.categoryById(prefs.categoryId)).name : 'Car or Bike';
    const city = prefs.locationId ? (await this.lookup.locationById(prefs.locationId)).city : 'any';
    const aiPrefs = { maxBudget: prefs.maxBudget, type: category, minFuelAvgKmPerL: prefs.minFuelAvg, city };
    const aiList = shortlist.map((s) => ({
      id: s.vehicle.id, type: s.vehicle.typeName, brand: s.vehicle.brand, model: s.vehicle.model, year: s.vehicle.year,
      price: s.vehicle.price, fuelAverage: s.vehicle.fuelAverage, city: s.row.city,
    }));

    const reply = await this.gemini.rank(aiPrefs, aiList);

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
      items.push({ ...vehicleView(s.row), matchPercent: s.score, reason });
      if (items.length === RESULT_SIZE) break;
    }
    if (!items.length) throw new AiServiceError('AI reply had no usable ads.');
    return items;
  }

  #fallback(shortlist) {
    return shortlist.slice(0, RESULT_SIZE).map((s) => ({ ...vehicleView(s.row), matchPercent: s.score, reason: this.#reasonText(s.reasons) }));
  }

  #reasonText(reasons) {
    if (!reasons.length) return 'Closest match to your preferences.';
    const text = reasons.join(', ');
    return text.charAt(0).toUpperCase() + text.slice(1) + '.';
  }
}
module.exports = RecommendationService;