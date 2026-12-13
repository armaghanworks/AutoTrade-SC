'use strict';
const { makeApp } = require('./helpers');
const Car = require('../src/models/Car');
const Bike = require('../src/models/Bike');
const dates = require('../src/utils/dates');
const { blockedRanges, summarize, isFree } = require('../src/utils/availability');
const PhoneService = require('../src/services/PhoneService');

describe('units: rentals, availability and phone visibility', () => {
  const base = { ownerId: 1, categoryId: 1, locationId: 1, title: 'Test car', brand: 'Suzuki', model: 'Cultus', year: 2019, fuelAverage: 14, kilometers: 1000, fuelType: 'Petrol' };

  test('TC180 date helpers: real dates only, last day of a rental, overlap, and "today" in the marketplace time zone (BR-R4)', () => {
    expect(dates.isValidDay('2026-12-11')).toBe(true);
    expect(dates.isValidDay('2026-02-31')).toBe(false); // would roll over into March
    expect(dates.isValidDay('tomorrow')).toBe(false);
    expect(dates.lastDay('2026-12-30', 3)).toBe('2027-01-01'); // the start day is day 1
    expect(dates.overlaps('2026-12-10', '2026-12-12', '2026-12-12', '2026-12-14')).toBe(true); // sharing one day is an overlap
    expect(dates.overlaps('2026-12-10', '2026-12-11', '2026-12-12', '2026-12-14')).toBe(false);
    const evening = Date.UTC(2026, 11, 11, 20, 0, 0); // 20:00 UTC is already the next day in Pakistan (UTC+5)
    expect(dates.todayIn('UTC', evening)).toBe('2026-12-11');
    expect(dates.todayIn('Asia/Karachi', evening)).toBe('2026-12-12');
  });

  test('TC181 availability: back-to-back bookings chain, an overdue vehicle stays booked, only dates are public (FR-RENT-4)', () => {
    const rows = [
      { status: 'CONFIRMED', start_date: '2026-12-12', end_date: '2026-12-14' },
      { status: 'CONFIRMED', start_date: '2026-12-15', end_date: '2026-12-16' },
      { status: 'CONFIRMED', start_date: '2026-12-01', end_date: '2026-12-02' }, // already over: ignored
    ];
    const chained = summarize(blockedRanges(rows, '2026-12-13'), '2026-12-13');
    expect(chained).toMatchObject({ state: 'BOOKED_NOW', freeFrom: '2026-12-17' }); // not free on the 15th: another booking starts there
    expect(chained.ranges).toEqual([{ startDate: '2026-12-12', endDate: '2026-12-14' }, { startDate: '2026-12-15', endDate: '2026-12-16' }]);
    const overdue = summarize(blockedRanges([{ status: 'ACTIVE', start_date: '2026-12-10', end_date: '2026-12-11' }], '2026-12-13'), '2026-12-13');
    expect(overdue).toMatchObject({ state: 'BOOKED_NOW', overdue: true, freeFrom: '2026-12-14' });
    expect(isFree(chained.ranges, '2026-12-17', '2026-12-19')).toBe(true);
    expect(isFree(chained.ranges, '2026-12-14', '2026-12-17')).toBe(false);
    const free = summarize([], '2026-12-13');
    expect(free).toEqual({ state: 'AVAILABLE', nextBooking: null, ranges: [] });
  });

  test('TC182 a rental Vehicle needs a rent, not a price, and is never scored as a purchase (FR-RENT-1, FR-REC-7)', () => {
    const car = new Car({ ...base, listingType: 'RENT', rentPricePerDay: 5000, rentMinDays: 1, rentMaxDays: 14, bodyType: 'Hatchback', seats: 4 });
    expect(car.isRental).toBe(true);
    expect(car.toRow()).toMatchObject({ listing_type: 'RENT', price: null, lowest_price: null, rent_price_per_day: 5000 });
    expect(() => car.validateCommon()).not.toThrow();
    const check = (extra) => () => new Car({ ...base, bodyType: 'Sedan', seats: 4, ...extra }).validateCommon(); // the services call this before saving
    expect(check({ listingType: 'RENT', rentPricePerDay: 0, rentMinDays: 1, rentMaxDays: 14 })).toThrow(/Rent per day/);
    expect(check({ listingType: 'RENT', rentPricePerDay: 5000, rentMinDays: 9, rentMaxDays: 2 })).toThrow(/Minimum days/);
    expect(check({ listingType: 'LEASE' })).toThrow(/sale or for rent/);
    expect(check({ price: 0 })).toThrow(/Price/); // a sale ad still needs a price
    const sale = new Car({ ...base, price: 900000, bodyType: 'Sedan', seats: 4 });
    expect(car.matchScore({ maxBudget: 2000000, minFuelAvg: 10 }).score).toBe(0);                 // a buyer is never offered a rental
    expect(sale.matchScore({ goal: 'RENT', rentMaxPerDay: 9000, minFuelAvg: 10 }).score).toBe(0); // a renter is never offered a sale ad
    const bike = new Bike({ ...base, categoryId: 2, listingType: 'RENT', rentPricePerDay: 1500, rentMinDays: 1, rentMaxDays: 30, engineCC: 125 });
    const asked = { goal: 'RENT', rentMaxPerDay: 2000, minFuelAvg: 10, categoryId: 2 };
    expect(bike.matchScore(asked, { availableNow: true }).reasons).toEqual(expect.arrayContaining(['within your daily budget', 'available now']));
    expect(bike.matchScore(asked, { wanted: { from: 'a', to: 'b' } }).reasons).toContain('free on your days');
  });

  test('TC183 phone visibility rule: the buyer sees the owner number only when allowed; the owner sees the buyer number only if it was offered (FR-PRIV-3, FR-PRIV-4)', () => {
    const svc = new PhoneService({});
    const row = (status, shareMine) => ({ request_id: 7, status, share_mine: shareMine });
    const buyer = (r, eligible = true) => svc.contactFromRow({ role: 'buyer', row: r, eligible, ownerPhone: '0300OWNER', buyerPhone: '0300BUYER' });
    const owner = (r) => svc.contactFromRow({ role: 'owner', row: r, eligible: true, ownerPhone: '0300OWNER', buyerPhone: '0300BUYER' });
    expect(buyer(null)).toMatchObject({ status: 'NONE', canRequest: true, phone: null });
    expect(buyer(null, false)).toMatchObject({ status: 'NONE', canRequest: false, phone: null });
    expect(buyer(row('PENDING', 1)).phone).toBeNull();
    expect(buyer(row('DECLINED', 1))).toMatchObject({ canRequest: false, phone: null });
    expect(buyer(row('ALLOWED', 0)).phone).toBe('0300OWNER');
    expect(owner(row('PENDING', 1)).phone).toBeNull();      // nothing until the owner answers
    expect(owner(row('ALLOWED', 0)).phone).toBeNull();      // allowed, but the buyer did not offer their number
    expect(owner(row('ALLOWED', 1)).phone).toBe('0300BUYER');
    expect(owner(row('DECLINED', 1)).phone).toBeNull();
  });

  test('TC184 only fixed columns can be changed by a booking transition, so a request can never choose a column (BR-R2)', async () => {
    const t = await makeApp();
    const repo = t.container.bookingService.bookings;
    const quiet = jest.spyOn(console, 'error').mockImplementation(() => {}); // the repository logs the real reason and hides it from the caller
    await expect(repo.transition(1, { from: ['REQUESTED'], to: 'CONFIRMED', set: { renter_id: 5 } })).rejects.toThrow(/temporarily unavailable/);
    await expect(repo.transition(1, { from: ['REQUESTED'], to: 'CONFIRMED', stamp: 'created_at' })).rejects.toThrow(/temporarily unavailable/);
    expect(quiet.mock.calls.map((c) => String(c[1]))).toEqual(expect.arrayContaining([expect.stringMatching(/column not allowed: renter_id/), expect.stringMatching(/stamp not allowed/)]));
    quiet.mockRestore();
    expect(await repo.transition(999999, { from: ['REQUESTED'], to: 'CONFIRMED' })).toBe(false); // nothing to move: reported, not an error
  });
  test('TC185 a date search when no rental exists at all returns an empty list, not an error (FR-RENT-3)', async () => {
    const t = await makeApp(); // a fresh database with no ads
    const today = t.container.bookingService.today();
    const res = await t.api.get(`/api/vehicles?listingType=RENT&availableFrom=${today}&availableTo=${today}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });
});
