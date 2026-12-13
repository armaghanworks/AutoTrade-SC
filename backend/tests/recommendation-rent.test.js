'use strict';
const { makeApp } = require('./helpers');
const { AiServiceError } = require('../src/errors');

const clock = { ms: Date.UTC(2026, 11, 11, 5, 0, 0) }; // 11 Dec 2026, 10:00 in Pakistan
const setToday = (day) => { const [y, m, d] = day.split('-').map(Number); clock.ms = Date.UTC(y, m - 1, d, 5); };

describe('AI assistant also suggests rentals', () => {
  // The fake AI records what it was sent and how it was asked (BUY or RENT)
  const fake = { calls: [], mode: 'ok', async rank(prefs, shortlist, opts = {}) {
    this.calls.push({ prefs, shortlist, mode: opts.mode || 'BUY' });
    if (this.mode === 'timeout') throw new AiServiceError('AI service timed out.');
    if (this.mode === 'invented') return [{ id: 99999, reason: 'Ghost car' }, { id: shortlist[0].id, reason: 'Best rental' }];
    if (this.mode === 'allInvented') return [{ id: 99999, reason: 'Ghost car' }];
    return [{ id: shortlist[0].id, reason: 'Cheap and free on your days.' }];
  } };
  let t, owner, admin, renter;
  const ids = {};
  const rentForm = (o = {}) => { const f = { ...t.carForm(), listingType: 'RENT', rentPricePerDay: 5000, rentMinDays: 1, rentMaxDays: 14, ...o }; delete f.price; return f; };
  const book = (who, id, startDate, days) => t.api.post(`/api/vehicles/${id}/bookings`).set(who.auth).send({ startDate, days });
  const setPrefs = (extra = {}) => t.api.put('/api/preferences').set(renter.auth).send({ goal: 'RENT', rentMaxPerDay: 10000, minFuelAvg: 10, categoryId: '', locationId: '', ...extra });
  const recommend = () => t.api.get('/api/recommendations').set(renter.auth);
  const titles = (res) => res.body.items.map((i) => i.title);

  beforeAll(async () => {
    t = await makeApp({ geminiClient: fake, now: () => clock.ms });
    owner = await t.newUser({ verified: true, name: 'Secret Owner' });
    renter = await t.newUser({ verified: true, name: 'Rita Renter' });
    admin = await t.newAdmin();
    ids.cheap = await t.liveAd(owner, admin, rentForm({ title: 'Cheap Cultus', rentPricePerDay: 5000, fuelAverage: 16 }));
    ids.mid = await t.liveAd(owner, admin, rentForm({ title: 'Mid Corolla', rentPricePerDay: 9000, rentMinDays: 2, rentMaxDays: 10, fuelAverage: 12 }));
    ids.bike = await t.liveAd(owner, admin, { category: 'Bike', title: 'Rental CG125', brand: 'Honda', model: 'CG125', year: 2021, listingType: 'RENT', rentPricePerDay: 1500, fuelAverage: 45, locationId: 2, engineCC: 125 });
    ids.pricey = await t.liveAd(owner, admin, rentForm({ title: 'Luxury SUV', rentPricePerDay: 30000 }));
    ids.sale = await t.liveAd(owner, admin, t.carForm({ title: 'Sale-only Civic', price: 900000 }));
  });
  beforeEach(() => { setToday('2026-12-11'); fake.mode = 'ok'; });

  test('TC150 the renter goal needs a daily budget; bad values and bad dates are refused (FR-REC-8)', async () => {
    expect((await setPrefs({ rentMaxPerDay: undefined })).status).toBe(400);
    expect((await setPrefs({ rentMaxPerDay: 0 })).status).toBe(400);
    expect((await setPrefs({ goal: 'LEASE' })).status).toBe(400);
    const bad = async (extra, re) => { const r = await setPrefs(extra); expect(r.status).toBe(400); expect(r.body.error).toMatch(re); };
    await bad({ rentFrom: '2026-12-10', rentTo: '2026-12-12' }, /past/);
    await bad({ rentFrom: '2026-12-20', rentTo: '2026-12-18' }, /on or after/);
    await bad({ rentFrom: '2026-12-20', rentTo: '2027-06-01' }, /at most 90/);
    await bad({ rentFrom: '2026-02-31', rentTo: '2026-03-02' }, /valid date/);
  });

  test('TC151 saving keeps the other budget: buy and rent settings do not overwrite each other (FR-REC-8)', async () => {
    await t.api.put('/api/preferences').set(renter.auth).send({ maxBudget: 3000000, minFuelAvg: 12 }).expect(200); // an old-style save means BUY
    let p = (await setPrefs({ rentMaxPerDay: 7000, rentFrom: '2026-12-20', rentTo: '2026-12-22' }).expect(200)).body;
    expect(p).toMatchObject({ goal: 'RENT', maxBudget: 3000000, rentMaxPerDay: 7000, rentFrom: '2026-12-20', rentTo: '2026-12-22' });
    p = (await t.api.put('/api/preferences').set(renter.auth).send({ maxBudget: 2500000, minFuelAvg: 12 }).expect(200)).body; // back to buying, rent settings untouched
    expect(p).toMatchObject({ goal: 'BUY', maxBudget: 2500000, rentMaxPerDay: 7000, rentFrom: '2026-12-20' });
    p = (await setPrefs({ rentFrom: '', rentTo: '' }).expect(200)).body; // blank days clear them
    expect(p).toMatchObject({ rentFrom: null, rentTo: null, rentMaxPerDay: 10000 });
  });

  test('TC152 a renter with no purchase budget cannot switch the assistant to buying without one (FR-REC-8)', async () => {
    const fresh = await t.newUser({ verified: true });
    await t.api.put('/api/preferences').set(fresh.auth).send({ goal: 'RENT', rentMaxPerDay: 6000, minFuelAvg: 10 }).expect(200);
    expect((await t.api.put('/api/preferences').set(fresh.auth).send({ goal: 'BUY', minFuelAvg: 10 })).status).toBe(400);
  });

  test('TC153 renting: only live rentals within the daily budget, asked of the AI in rent mode, no personal data (FR-REC-7)', async () => {
    await setPrefs().expect(200);
    const res = await recommend().expect(200);
    expect(res.body.source).toBe('ai');
    expect(res.body.items[0].reason).toBe('Cheap and free on your days.');
    const call = fake.calls[fake.calls.length - 1];
    expect(call.mode).toBe('RENT');
    const sent = call.shortlist.map((s) => s.id);
    expect(sent).toEqual(expect.arrayContaining([ids.cheap, ids.mid, ids.bike]));
    expect(sent).not.toContain(ids.pricey); // above 10% over the Rs 10,000 per day budget
    expect(sent).not.toContain(ids.sale);   // a sale ad is never suggested to someone who wants to rent
    expect(JSON.stringify(call)).not.toMatch(/Secret Owner|Rita|@example\.com|03001234567/);
    expect(res.body.items[0]).toMatchObject({ listingType: 'RENT', price: null, availability: { state: 'AVAILABLE' } });
  });

  test('TC154 with days given, only rentals that are free and allow that many days are suggested, with a price quote (FR-REC-7)', async () => {
    await book(renter2(), ids.cheap, '2026-12-20', 3).expect(201).then((r) => t.api.patch(`/api/bookings/${r.body.id}/accept`).set(owner.auth).send({}).expect(200));
    fake.mode = 'rules'; // the fake answers with the first shortlisted id, so the shortlist itself is what we inspect
    await setPrefs({ rentFrom: '2026-12-21', rentTo: '2026-12-22' }).expect(200); // 2 days, overlaps the booking on the 21st
    await recommend().expect(200);
    const sent = fake.calls[fake.calls.length - 1].shortlist.map((s) => s.id);
    expect(sent).not.toContain(ids.cheap); // booked on those days
    expect(sent).toEqual(expect.arrayContaining([ids.mid, ids.bike]));
    await setPrefs({ rentFrom: '2026-12-23', rentTo: '2026-12-23' }).expect(200); // 1 day: Mid Corolla needs at least 2
    await recommend().expect(200);
    const one = fake.calls[fake.calls.length - 1].shortlist.map((s) => s.id);
    expect(one).toContain(ids.cheap);     // the day after its booking
    expect(one).not.toContain(ids.mid);   // minimum is 2 days
    await setPrefs({ rentFrom: '2026-12-23', rentTo: '2026-12-25' }).expect(200);
    const res = await recommend().expect(200);
    const cheap = res.body.items.find((i) => i.id === ids.cheap) || res.body.items[0];
    expect(cheap.quote).toEqual({ from: '2026-12-23', to: '2026-12-25', days: 3, total: cheap.rentPricePerDay * 3 });
  });

  test('TC155 filters: bike only, and a rental that is hidden or taken is never suggested (FR-REC-7)', async () => {
    await setPrefs({ categoryId: 2, rentMaxPerDay: 3000 }).expect(200);
    await recommend().expect(200);
    expect(fake.calls[fake.calls.length - 1].shortlist.map((s) => s.id)).toEqual([ids.bike]);
    const hidden = await t.liveAd(owner, admin, rentForm({ title: 'Soon hidden', rentPricePerDay: 4000 }));
    await t.api.patch(`/api/vehicles/${hidden}/deactivate`).set(owner.auth).expect(200);
    await setPrefs().expect(200);
    await recommend().expect(200);
    expect(fake.calls[fake.calls.length - 1].shortlist.map((s) => s.id)).not.toContain(hidden);
  });

  test('TC156 your own rental is never suggested to you (FR-REC-7)', async () => {
    await t.api.put('/api/preferences').set(owner.auth).send({ goal: 'RENT', rentMaxPerDay: 50000, minFuelAvg: 5 }).expect(200);
    await t.api.get('/api/recommendations').set(owner.auth).expect(200);
    const res = await t.api.get('/api/recommendations').set(owner.auth).expect(200);
    expect(res.body.items).toEqual([]);
  });

  test('TC157 an invented id is dropped; AI failure or a useless reply falls back to rule-based scoring (FR-REC-7, BR-12, BR-13)', async () => {
    await setPrefs().expect(200);
    fake.mode = 'invented';
    let res = await recommend().expect(200);
    expect(res.body.source).toBe('ai');
    expect(res.body.items.map((i) => i.id)).not.toContain(99999);
    expect(res.body.items[0].reason).toBe('Best rental');
    for (const mode of ['timeout', 'allInvented']) {
      fake.mode = mode; await setPrefs({ rentMaxPerDay: 10001 + (mode === 'timeout' ? 0 : 1) }).expect(200);
      res = await recommend().expect(200);
      expect(res.body.source).toBe('rules');
      expect(res.body.items.length).toBeGreaterThan(0);
      expect(res.body.items.every((i) => i.listingType === 'RENT')).toBe(true);
      expect(res.body.items[0].reason).toMatch(/daily budget/);
    }
  });

  test('TC158 the rules ranking prefers a rental inside the budget that is free over one that is booked right now (FR-REC-7)', async () => {
    setToday('2026-12-11');
    const a = await t.liveAd(owner, admin, rentForm({ title: 'Booked now', rentPricePerDay: 4000, fuelAverage: 16 }));
    const b = await t.liveAd(owner, admin, rentForm({ title: 'Free now', rentPricePerDay: 4000, fuelAverage: 16 }));
    const bk = (await book(renter2(), a, '2026-12-11', 3).expect(201)).body.id;
    await t.api.patch(`/api/bookings/${bk}/accept`).set(owner.auth).send({}).expect(200);
    fake.mode = 'timeout';
    await setPrefs({ rentMaxPerDay: 4000, fuelAvg: undefined }).expect(200);
    const res = await recommend().expect(200);
    const order = titles(res);
    expect(order.indexOf('Free now')).toBeLessThan(order.indexOf('Booked now'));
    expect(res.body.items.find((i) => i.title === 'Booked now').availability.state).toBe('BOOKED_NOW');
  });

  test('TC159 a rental booked after the answer was cached disappears from the next answer (FR-REC-7, BR-12)', async () => {
    const solo = await t.newUser({ verified: true, name: 'Solo Owner' });
    const only = await t.liveAd(solo, admin, rentForm({ title: 'Only one', rentPricePerDay: 100 }));
    const who = await t.newUser({ verified: true });
    const others = await t.newUser({ verified: true });
    const prefs = { goal: 'RENT', rentMaxPerDay: 100, minFuelAvg: 1, rentFrom: '2026-12-30', rentTo: '2026-12-31', categoryId: 1 };
    await t.api.put('/api/preferences').set(who.auth).send(prefs).expect(200);
    const first = await t.api.get('/api/recommendations').set(who.auth).expect(200);
    expect(first.body.items.map((i) => i.id)).toEqual([only]);
    const bk = (await book(others, only, '2026-12-30', 2).expect(201)).body.id;
    await t.api.patch(`/api/bookings/${bk}/accept`).set(solo.auth).send({}).expect(200);
    const second = await t.api.get('/api/recommendations').set(who.auth).expect(200); // inside the 60 s cache window
    expect(second.body.items).toEqual([]);
  });

  test('TC160 saved days that are already in the past are ignored (FR-REC-8)', async () => {
    await setPrefs({ rentFrom: '2026-12-12', rentTo: '2026-12-13' }).expect(200);
    setToday('2026-12-20');
    const p = (await t.api.get('/api/preferences').set(renter.auth).expect(200)).body;
    expect(p).toMatchObject({ goal: 'RENT', rentFrom: null, rentTo: null });
  });

  test('TC161 buying still works as before and never shows rentals (FR-REC-3)', async () => {
    const buyer = await t.newUser({ verified: true }); // its own user: the AI route allows 10 requests a minute per person
    await t.api.put('/api/preferences').set(buyer.auth).send({ maxBudget: 5000000, minFuelAvg: 10 }).expect(200);
    const res = await t.api.get('/api/recommendations').set(buyer.auth).expect(200);
    expect(res.body.items.length).toBeGreaterThan(0);
    expect(res.body.items.every((i) => i.listingType === 'SALE')).toBe(true);
    expect(fake.calls[fake.calls.length - 1].mode).toBe('BUY');
  });

  let r2;
  function renter2() { return r2; }
  beforeAll(async () => { r2 = await t.newUser({ verified: true, name: 'Other Renter' }); });
});
