'use strict';
const BaseRepository = require('./BaseRepository');
const { ConflictError } = require('../errors');
const { CATEGORIES, CITIES } = require('../config/lookups');

const CAT = 'SELECT category_id AS id, category_name AS name FROM Categories';
const LOC = 'SELECT location_id AS id, city, latitude, longitude, kind FROM Locations';

class LookupRepository extends BaseRepository {
  categories() { return this._exec(() => this.db.query(`${CAT} ORDER BY category_id`)); }
  // The fixed list of cities (used by the dropdowns). Places saved from the place search are not listed here.
  locations() { return this._exec(() => this.db.query(`${LOC} WHERE kind = 'CITY' ORDER BY city`)); }
  categoryByName(name) { return this._exec(() => this.db.queryOne(`${CAT} WHERE category_name = :p_name`, { p_name: name })); }
  categoryById(id) { return this._exec(() => this.db.queryOne(`${CAT} WHERE category_id = :p_id`, { p_id: id })); }
  locationById(id) { return this._exec(() => this.db.queryOne(`${LOC} WHERE location_id = :p_id`, { p_id: id })); }
  locationByCity(city) { return this._exec(() => this.db.queryOne(`${LOC} WHERE kind = 'CITY' AND city = :p_city`, { p_city: city })); }

  // A place within about 5 metres of these coordinates (the tolerance avoids decimal rounding surprises).
  locationByCoords(latitude, longitude) {
    return this._exec(() => this.db.queryOne(`${LOC} WHERE ABS(latitude - :p_lat) < 0.00005 AND ABS(longitude - :p_lon) < 0.00005 ORDER BY location_id`,
      { p_lat: latitude, p_lon: longitude }));
  }

  // Finds the saved place at these coordinates, or saves it. Two people saving the same place at the same moment is handled.
  async findOrCreatePlace({ city, latitude, longitude }) {
    const found = await this.locationByCoords(latitude, longitude);
    if (found) return found;
    try {
      const id = await this._exec(() => this.db.insert(
        "INSERT INTO Locations (city, latitude, longitude, kind) VALUES (:p_city, :p_lat, :p_lon, 'PLACE')",
        { p_city: city, p_lat: latitude, p_lon: longitude }, 'location_id'));
      return { id, city, latitude, longitude, kind: 'PLACE' };
    } catch (err) {
      if (err instanceof ConflictError) { const again = await this.locationByCoords(latitude, longitude); if (again) return again; }
      throw err;
    }
  }

  // Adds Car, Bike and the default cities if they are missing (safe to run on every start).
  ensureDefaults() {
    return this._exec(async () => {
      for (const name of CATEGORIES) {
        if (!(await this.categoryByName(name))) await this.db.execute('INSERT INTO Categories (category_name) VALUES (:p_name)', { p_name: name });
      }
      for (const [city, lat, lon] of CITIES) {
        if (!(await this.locationByCity(city))) {
          await this.db.execute("INSERT INTO Locations (city, latitude, longitude, kind) VALUES (:p_city, :p_lat, :p_lon, 'CITY')", { p_city: city, p_lat: lat, p_lon: lon });
        }
      }
    });
  }
}
module.exports = LookupRepository;
