'use strict';
const BaseRepository = require('./BaseRepository');

class PreferenceRepository extends BaseRepository {
  find(userId) { return this._exec(() => this.db.queryOne('SELECT * FROM BuyerPreferences WHERE user_id = :p_uid', { p_uid: userId })); }

  // Update first; if no row existed, insert (works the same on Oracle and SQLite).
  save(userId, { goal = 'BUY', maxBudget, rentMaxPerDay = null, rentFrom = null, rentTo = null, categoryId, minFuelAvg, locationId }) {
    return this.transaction(async () => {
      const b = { p_goal: goal, p_budget: maxBudget, p_rent: rentMaxPerDay, p_from: rentFrom, p_to: rentTo, p_cat: categoryId, p_fuel: minFuelAvg, p_loc: locationId, p_uid: userId };
      const { changes } = await this.db.execute('UPDATE BuyerPreferences SET goal = :p_goal, max_budget = :p_budget, rent_max_per_day = :p_rent, rent_from = :p_from, rent_to = :p_to, category_id = :p_cat, min_fuel_avg = :p_fuel, location_id = :p_loc WHERE user_id = :p_uid', b);
      if (!changes) await this.db.execute('INSERT INTO BuyerPreferences (user_id, goal, max_budget, rent_max_per_day, rent_from, rent_to, category_id, min_fuel_avg, location_id) VALUES (:p_uid, :p_goal, :p_budget, :p_rent, :p_from, :p_to, :p_cat, :p_fuel, :p_loc)', b);
    });
  }
}
module.exports = PreferenceRepository;
