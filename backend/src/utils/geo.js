'use strict';
const v = require('./validators');
const { ValidationError } = require('../errors');

// A simple box around Pakistan. It is only a sanity check for places and for "near me" searches.
const PK_BOUNDS = { minLat: 23.5, maxLat: 37.2, minLon: 60.8, maxLon: 77.9 };

const insidePakistan = (lat, lon) =>
  lat >= PK_BOUNDS.minLat && lat <= PK_BOUNDS.maxLat && lon >= PK_BOUNDS.minLon && lon <= PK_BOUNDS.maxLon;

// 4 decimals is about 11 metres: enough for a place, and the same place always gets the same numbers.
const round4 = (n) => Math.round(n * 10000) / 10000;

// Reads latitude and longitude from user input (strings or numbers) and checks them.
function parseCoords(latRaw, lonRaw, field = 'Location') {
  if (latRaw === undefined || latRaw === null || latRaw === '' || lonRaw === undefined || lonRaw === null || lonRaw === '') {
    throw new ValidationError(`${field} needs both a latitude and a longitude.`, field);
  }
  const latitude = v.number(latRaw, 'Latitude', { min: -90, max: 90 });
  const longitude = v.number(lonRaw, 'Longitude', { min: -180, max: 180 });
  if (!insidePakistan(latitude, longitude)) throw new ValidationError('That place is outside Pakistan.', field);
  return { latitude: round4(latitude), longitude: round4(longitude) };
}

module.exports = { PK_BOUNDS, insidePakistan, round4, parseCoords };
