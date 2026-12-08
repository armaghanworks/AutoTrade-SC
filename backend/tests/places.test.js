'use strict';
const { makeApp } = require('./helpers');
const ProximitySorter = require('../src/utils/ProximitySorter');
const PlaceSearchClient = require('../src/geo/PlaceSearchClient');
const { PlaceServiceError } = require('../src/errors');

const fakeClient = { search: jest.fn(async () => [{ name: 'F-8 Markaz, F-8, Islamabad', detail: 'Islamabad Capital Territory', latitude: 33.72, longitude: 73.078 }]) };

describe('places, saved locations and near-me search', () => {
  let t; let seller; let admin; let placeId;
  const RWP = { lat: 33.5651, lon: 73.0169 }; // Rawalpindi, used as "my location"

  beforeAll(async () => {
    t = await makeApp({ placeClient: fakeClient });
    seller = await t.newUser({ verified: true, name: 'Place Seller' });
    admin = await t.newAdmin();
  });

  test('TC63 saving a place needs a login (FR-LOC-1)', async () => {
    await t.api.post('/api/locations').send({ name: 'F-8 Markaz, Islamabad', latitude: 33.72, longitude: 73.078 }).expect(401);
  });

  test('TC64 a chosen place is saved once and the same place gives the same id (FR-LOC-1)', async () => {
    const first = await t.api.post('/api/locations').set(seller.auth).send({ name: 'F-8 Markaz, Islamabad', latitude: 33.72, longitude: 73.078 }).expect(200);
    expect(first.body.id).toBeGreaterThan(0);
    expect(first.body.city).toBe('F-8 Markaz, Islamabad');
    const again = await t.api.post('/api/locations').set(seller.auth).send({ name: 'Another name', latitude: 33.720004, longitude: 73.078001 }).expect(200);
    expect(again.body.id).toBe(first.body.id);
    placeId = first.body.id;
  });

  test('TC65 places outside Pakistan, short names and missing coordinates are rejected (FR-LOC-2)', async () => {
    const out = await t.api.post('/api/locations').set(seller.auth).send({ name: 'London', latitude: 51.5, longitude: -0.12 });
    expect(out.status).toBe(400);
    expect(out.body.error).toMatch(/outside Pakistan/);
    expect((await t.api.post('/api/locations').set(seller.auth).send({ name: 'x', latitude: 33.7, longitude: 73 })).status).toBe(400);
    expect((await t.api.post('/api/locations').set(seller.auth).send({ name: 'No coordinates here' })).status).toBe(400);
  });

  test('TC66 the city list only contains the fixed cities, not saved places', async () => {
    const list = await t.api.get('/api/locations').expect(200);
    expect(list.body).toHaveLength(10);
    expect(list.body.some((l) => l.id === placeId)).toBe(false);
  });

  test('TC67 place suggestions come from the place client and the text is validated (FR-LOC-3)', async () => {
    const ok = await t.api.get('/api/places').query({ q: 'f-8' }).expect(200);
    expect(ok.body[0].name).toBe('F-8 Markaz, F-8, Islamabad');
    expect((await t.api.get('/api/places').query({ q: 'ab' })).status).toBe(400);
    expect((await t.api.get('/api/places')).status).toBe(400);
  });

  test('TC68 if the place service is down the user gets a clear message, not a crash (FR-LOC-4)', async () => {
    const down = await makeApp({ placeClient: { search: async () => { throw new PlaceServiceError(); } } });
    const res = await down.api.get('/api/places').query({ q: 'lahore' });
    expect(res.status).toBe(503);
    expect(res.body.error).toMatch(/Place search is unavailable/);
  });

  test('TC69 an ad can be posted at a saved place and shows the place name (FR-LOC-5)', async () => {
    const id = await t.liveAd(seller, admin, t.carForm({ title: 'F-8 Corolla', locationId: placeId, price: 2500000 }));
    const view = await t.api.get(`/api/vehicles/${id}`).expect(200);
    expect(view.body.city).toBe('F-8 Markaz, Islamabad');
    expect(view.body.locationId).toBe(placeId);
  });

  test('TC70 near search sorts the nearest first and adds the distance (FR-SRCH-4)', async () => {
    const s = await t.newUser({ verified: true });
    await t.liveAd(s, admin, t.carForm({ title: 'Lahore Corolla', locationId: 3, price: 2000000 }));
    await t.liveAd(s, admin, t.carForm({ title: 'Karachi Corolla', locationId: 4, price: 1000000 }));
    const res = await t.api.get('/api/vehicles').query(RWP).expect(200);
    const titles = res.body.map((v) => v.title);
    expect(titles.indexOf('F-8 Corolla')).toBeLessThan(titles.indexOf('Lahore Corolla'));
    expect(titles.indexOf('Lahore Corolla')).toBeLessThan(titles.indexOf('Karachi Corolla'));
    expect(res.body.every((v) => typeof v.distanceKm === 'number')).toBe(true);
  });

  test('TC71 the radius keeps only vehicles within that many km (FR-SRCH-4)', async () => {
    const near = await t.api.get('/api/vehicles').query({ ...RWP, radiusKm: 30 }).expect(200);
    expect(near.body.length).toBeGreaterThan(0);
    expect(near.body.every((v) => v.distanceKm <= 30)).toBe(true);
    expect(near.body.some((v) => /Lahore|Karachi/.test(v.title))).toBe(false);
    const none = await t.api.get('/api/vehicles').query({ ...RWP, radiusKm: 1 }).expect(200);
    expect(none.body).toHaveLength(0);
  });

  test('TC72 a price sort still works together with near search', async () => {
    const res = await t.api.get('/api/vehicles').query({ ...RWP, radiusKm: 2000, sort: 'price_asc' }).expect(200);
    const prices = res.body.map((v) => v.price);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });

  test('TC73 bad near parameters are rejected (FR-SRCH-5)', async () => {
    expect((await t.api.get('/api/vehicles').query({ lat: 33.5 })).status).toBe(400);
    expect((await t.api.get('/api/vehicles').query({ lat: 'abc', lon: 73 })).status).toBe(400);
    expect((await t.api.get('/api/vehicles').query({ lat: 10, lon: 10 })).status).toBe(400);
    expect((await t.api.get('/api/vehicles').query({ ...RWP, radiusKm: 0 })).status).toBe(400);
    expect((await t.api.get('/api/vehicles').query({ ...RWP, radiusKm: 'far' })).status).toBe(400);
  });
});

describe('place search client and distance helper', () => {
  const rows = [
    { lat: '33.7200001', lon: '73.0780002', display_name: 'F-8 Markaz, F-8, Islamabad, Islamabad Capital Territory, 44000, Pakistan', address: { state: 'Islamabad Capital Territory' } },
    { lat: '33.72', lon: '73.078', display_name: 'Duplicate, Islamabad, Pakistan' },
    { lat: '51.5', lon: '-0.12', display_name: 'London, England, United Kingdom' },
    { lat: 'x', lon: '73', display_name: 'Broken row' },
  ];

  test('TC74 PlaceSearchClient keeps short Pakistani places, drops duplicates, and identifies itself', async () => {
    const calls = [];
    const fetchImpl = async (url, opts) => { calls.push({ url, opts }); return { ok: true, json: async () => rows }; };
    const client = new PlaceSearchClient({ fetchImpl, minGapMs: 0, userAgent: 'Test/1.0 (test@example.com)' });
    const places = await client.search('f-8');
    expect(places).toEqual([{ name: 'F-8 Markaz, F-8, Islamabad', detail: 'Islamabad Capital Territory', latitude: 33.72, longitude: 73.078 }]);
    expect(calls[0].opts.headers['User-Agent']).toBe('Test/1.0 (test@example.com)');
    expect(calls[0].url).toContain('countrycodes=pk');
  });

  test('TC75 repeated searches are answered from a cache', async () => {
    const fetchImpl = jest.fn(async () => ({ ok: true, json: async () => rows }));
    const client = new PlaceSearchClient({ fetchImpl, minGapMs: 0 });
    await client.search('f-8');
    await client.search('F-8 ');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  test('TC76 HTTP errors, wrong replies and network failures become PlaceServiceError', async () => {
    const quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
    const attempt = (fetchImpl) => new PlaceSearchClient({ fetchImpl, minGapMs: 0 }).search('lahore');
    await expect(attempt(async () => ({ ok: false, status: 429 }))).rejects.toBeInstanceOf(PlaceServiceError);
    await expect(attempt(async () => ({ ok: true, json: async () => ({ not: 'a list' }) }))).rejects.toBeInstanceOf(PlaceServiceError);
    await expect(attempt(async () => { throw new Error('offline'); })).rejects.toBeInstanceOf(PlaceServiceError);
    quiet.mockRestore();
  });

  test('TC77 ProximitySorter gives whole km by default and one decimal on request', () => {
    const origin = { latitude: 33.5651, longitude: 73.0169 };
    const list = [{ latitude: 33.6844, longitude: 73.0479 }];
    expect(Number.isInteger(ProximitySorter.sortByDistance(list, origin)[0].distanceKm)).toBe(true);
    const d = ProximitySorter.withDistance(list, origin, 1)[0].distanceKm;
    expect(d).toBe(Math.round(ProximitySorter.distanceKm(origin, list[0]) * 10) / 10);
  });
});
