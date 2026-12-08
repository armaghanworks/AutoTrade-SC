'use strict';
const v = require('../utils/validators');
const { parseCoords } = require('../utils/geo');

// Place suggestions while typing, and saving a chosen place so an ad can point to it (Locations table).
class LocationService {
  constructor({ lookupRepo, placeClient }) {
    this.lookup = lookupRepo;
    this.places = placeClient;
  }

  // GET /api/places?q=...  (suggestions come from OpenStreetMap, through PlaceSearchClient)
  search(q) {
    return this.places.search(v.string(q, 'Search', { min: 3, max: 80 }));
  }

  // POST /api/locations: validates the place, then finds or creates its row. The same place always gives the same id.
  async resolve(input) {
    const name = v.string(String(input.name ?? '').replace(/\s+/g, ' '), 'Place name', { min: 2, max: 120 });
    const { latitude, longitude } = parseCoords(input.latitude, input.longitude, 'Place');
    const row = await this.lookup.findOrCreatePlace({ city: name, latitude, longitude });
    return { id: row.id, city: row.city, latitude: row.latitude, longitude: row.longitude };
  }
}
module.exports = LocationService;
