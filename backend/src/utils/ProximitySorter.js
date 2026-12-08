'use strict';
// Sorts vehicles by straight-line distance (haversine) from a chosen city.
class ProximitySorter {
  static distanceKm(a, b) {
    const rad = (d) => (d * Math.PI) / 180;
    const R = 6371;
    const dLat = rad(b.latitude - a.latitude);
    const dLon = rad(b.longitude - a.longitude);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  // Adds distanceKm to every vehicle (keeps the order). decimals: 0 gives whole km, 1 gives 12.3 km.
  // vehicles: array of { latitude, longitude, ... }; origin: { latitude, longitude }
  static withDistance(vehicles, origin, decimals = 0) {
    const f = 10 ** decimals;
    return vehicles.map((v) => ({ ...v, distanceKm: Math.round(ProximitySorter.distanceKm(origin, v) * f) / f }));
  }

  static sortByDistance(vehicles, origin, decimals = 0) {
    return ProximitySorter.withDistance(vehicles, origin, decimals)
      .map((v) => ({ v, d: ProximitySorter.distanceKm(origin, v) }))
      .sort((x, y) => x.d - y.d)
      .map(({ v }) => v);
  }
}
module.exports = ProximitySorter;
