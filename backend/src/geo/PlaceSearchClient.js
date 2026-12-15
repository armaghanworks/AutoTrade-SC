'use strict';
const { PlaceServiceError } = require('../errors');
const { insidePakistan, round4 } = require('../utils/geo');

// The only class that talks to OpenStreetMap Nominatim (place search). Rules it follows:
//  - it sends an identifying User-Agent, as the Nominatim usage policy asks;
//  - it never calls Nominatim more than once per second (calls are queued);
//  - it remembers recent answers, so typing the same thing again costs nothing;
//  - any failure becomes a PlaceServiceError, and the browser still lets the user pick a city.
class PlaceSearchClient {
  #cache = new Map();
  #queue = Promise.resolve();
  #lastCall = 0;

  constructor({ baseUrl = 'https://nominatim.openstreetmap.org', userAgent = 'AutoTrade-SC/1.0 (university project)', timeoutMs = 5000,
    minGapMs = 1100, cacheMs = 10 * 60 * 1000, cacheSize = 200, fetchImpl = globalThis.fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
    Object.assign(this, { baseUrl, userAgent, timeoutMs, minGapMs, cacheMs, cacheSize, fetch: fetchImpl, sleep });
  }

  // Returns up to 6 places: [{ name, detail, latitude, longitude }]
  async search(query) {
    const key = String(query).trim().toLowerCase();
    const hit = this.#cache.get(key);
    if (hit && Date.now() - hit.at < this.cacheMs) return hit.places;

    const run = this.#queue.then(() => this.#call(String(query).trim()));
    this.#queue = run.catch(() => {}); // a failed call must not block the next one
    const places = await run;

    this.#cache.set(key, { at: Date.now(), places });
    if (this.#cache.size > this.cacheSize) this.#cache.delete(this.#cache.keys().next().value);
    return places;
  }

  async #call(query) {
    const wait = this.minGapMs - (Date.now() - this.#lastCall);
    if (wait > 0) await this.sleep(wait);
    this.#lastCall = Date.now();

    const params = new URLSearchParams({ q: query, format: 'jsonv2', addressdetails: '1', limit: '8', countrycodes: 'pk', 'accept-language': 'en', dedupe: '1' });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await this.fetch(`${this.baseUrl}/search?${params}`, {
        headers: { 'User-Agent': this.userAgent, Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error('unexpected reply');
      return PlaceSearchClient.shape(data);
    } catch (err) {
      console.error('[places]', err.message);
      throw new PlaceServiceError();
    } finally {
      clearTimeout(timer);
    }
  }

  // Turns Nominatim rows into short, safe place objects (inside Pakistan, no duplicates).
  static shape(rows) {
    const seen = new Set();
    const out = [];
    for (const r of rows) {
      const lat = Number(r.lat); const lon = Number(r.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || !insidePakistan(lat, lon)) continue;
      const parts = String(r.display_name || '').split(',').map((p) => p.trim()).filter((p) => p && p !== 'Pakistan' && !/^\d+$/.test(p));
      const name = parts.slice(0, 3).join(', ').slice(0, 120);
      if (name.length < 2) continue;
      const latitude = round4(lat); const longitude = round4(lon);
      const id = `${latitude},${longitude}`;
      if (seen.has(id)) continue;
      seen.add(id);
      const a = r.address || {};
      out.push({ name, detail: a.state || a.state_district || '', latitude, longitude });
      if (out.length === 6) break;
    }
    return out;
  }
}
module.exports = PlaceSearchClient;
