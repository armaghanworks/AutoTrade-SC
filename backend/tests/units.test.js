'use strict';
const Car = require('../src/models/Car');
const Bike = require('../src/models/Bike');
const Vehicle = require('../src/models/Vehicle');
const VehicleFactory = require('../src/models/VehicleFactory');
const { RegularUser, Admin } = require('../src/models/User');
const ProximitySorter = require('../src/utils/ProximitySorter');
const GeminiClient = require('../src/ai/GeminiClient');
const { AiServiceError } = require('../src/errors');

const base = { ownerId: 1, categoryId: 1, locationId: 1, title: 'Test', brand: 'B', model: 'M', year: 2020, price: 2000000, fuelAverage: 14 };
const prefs = { maxBudget: 2500000, categoryId: 1, minFuelAvg: 14, locationId: 1 };

describe('models: encapsulation, inheritance, polymorphism', () => {
  test('TC43 Vehicle is abstract and Car/Bike are Vehicles', () => {
    expect(() => new Vehicle(base)).toThrow('abstract');
    const car = new Car({ ...base, bodyType: 'Sedan', seats: 5 });
    const bike = new Bike({ ...base, categoryId: 2, engineCC: 150 });
    expect(car).toBeInstanceOf(Vehicle);
    expect(bike).toBeInstanceOf(Vehicle);
  });

  test('TC44 private fields are reached only through validated setters', () => {
    const car = new Car({ ...base, bodyType: 'Sedan', seats: 5 });
    expect(car.price).toBe(2000000);
    expect(() => { car.price = -1; }).toThrow(/Price must be greater than 0/);
    expect(car.price).toBe(2000000);
    expect(car.price_).toBeUndefined();
  });

  test('TC45 listing fee is overridden per type but called through the parent', () => {
    const list = [new Car({ ...base, bodyType: 'Sedan', seats: 5 }), new Bike({ ...base, price: 200000, engineCC: 150 })];
    expect(list.map((v) => v.calculateListingFee())).toEqual([10000, 600]);
  });

  test('TC46 an over-budget vehicle scores lower than an in-budget one', () => {
    const inBudget = new Car({ ...base, bodyType: 'Sedan', seats: 5, price: 2000000 });
    const over = new Car({ ...base, bodyType: 'Sedan', seats: 5, price: 4000000 });
    expect(inBudget.matchScore(prefs).score).toBeGreaterThan(over.matchScore(prefs).score);
  });

  test('TC47 Car and Bike give different partial fuel credit (polymorphism)', () => {
    const car = new Car({ ...base, bodyType: 'Sedan', seats: 5, fuelAverage: 12 });   // 86% of 14
    const bike = new Bike({ ...base, engineCC: 150, fuelAverage: 12 });
    expect(car.matchScore(prefs).score).toBeGreaterThan(bike.matchScore(prefs).score);
  });

  test('TC48 factory builds the right subclass from a category name', () => {
    expect(VehicleFactory.fromInput('Bike', { ...base, engineCC: 150 })).toBeInstanceOf(Bike);
    expect(() => VehicleFactory.fromInput('Boat', base)).toThrow(/Car or Bike/);
  });

  test('TC49 permissions differ by role and verification (polymorphism)', () => {
    const row = { user_id: 1, name: 'A', email: 'a@b.c', password_hash: 'x', phone: '0300', verification_status: 'NONE' };
    expect(new RegularUser(row).can('post_ad')).toBe(false);
    expect(new RegularUser({ ...row, verification_status: 'VERIFIED' }).can('post_ad')).toBe(true);
    expect(new Admin(row).can('moderate_ads')).toBe(true);
    expect(new RegularUser(row).toPublic().passwordHash).toBeUndefined();
  });
});

describe('collections and AI client', () => {
  test('TC50 ProximitySorter orders vehicles by distance', () => {
    const origin = { latitude: 33.5651, longitude: 73.0169 };
    const list = [{ city: 'Karachi', latitude: 24.86, longitude: 67.0 }, { city: 'Islamabad', latitude: 33.68, longitude: 73.05 }, { city: 'Lahore', latitude: 31.52, longitude: 74.36 }];
    expect(ProximitySorter.sortByDistance(list, origin).map((v) => v.city)).toEqual(['Islamabad', 'Lahore', 'Karachi']);
  });

  const ok = (text) => async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) });

  test('TC51 GeminiClient returns the array from a valid reply', async () => {
    const c = new GeminiClient({ apiKey: 'k', model: 'm', fetchImpl: ok('{"recommendations":[{"id":1,"reason":"x"}]}') });
    expect(await c.rank({}, [])).toEqual([{ id: 1, reason: 'x' }]);
  });

  test('TC52 invalid JSON, wrong shape, HTTP errors and a missing key all become AiServiceError', async () => {
    await expect(new GeminiClient({ apiKey: 'k', model: 'm', fetchImpl: ok('not json') }).rank({}, [])).rejects.toBeInstanceOf(AiServiceError);
    await expect(new GeminiClient({ apiKey: 'k', model: 'm', fetchImpl: ok('{"x":1}') }).rank({}, [])).rejects.toBeInstanceOf(AiServiceError);
    await expect(new GeminiClient({ apiKey: 'k', model: 'm', fetchImpl: async () => ({ ok: false, status: 429 }) }).rank({}, [])).rejects.toBeInstanceOf(AiServiceError);
    await expect(new GeminiClient({ apiKey: '', model: 'm' }).rank({}, [])).rejects.toBeInstanceOf(AiServiceError);
  });

  test('TC53 a slow AI service is stopped after the time limit', async () => {
    const slow = (url, opts) => new Promise((_, reject) => opts.signal.addEventListener('abort', () => reject(Object.assign(new Error('x'), { name: 'AbortError' }))));
    const c = new GeminiClient({ apiKey: 'k', model: 'm', timeoutMs: 30, fetchImpl: slow });
    await expect(c.rank({}, [])).rejects.toThrow(/timed out/);
  });
});
