'use strict';
const { makeApp } = require('./helpers');
const { AiServiceError } = require('../src/errors');

describe('AI recommendations with validation and fallback', () => {
  const fake = { calls: [], mode: 'ok', async rank(prefs, shortlist) {
    this.calls.push({ prefs, shortlist });
    if (this.mode === 'timeout') throw new AiServiceError('AI service timed out.');
    if (this.mode === 'invented') return [{ id: 99999, reason: 'Ghost car' }, { id: shortlist[0].id, reason: 'Best fit' }];
    if (this.mode === 'allInvented') return [{ id: 99999, reason: 'Ghost car' }];
    if (this.mode === 'withHidden') return [{ id: this.hiddenId, reason: 'Pending car' }, { id: shortlist[0].id, reason: 'Best fit' }];
    return [{ id: shortlist[0].id, reason: 'Within budget and efficient.' }];
  } };
  let t;
  beforeAll(async () => { t = await makeApp({ geminiClient: fake }); });
  let buyer, admin, pendingId, soldId;

  beforeAll(async () => {
    const seller = await t.newUser({ verified: true, name: 'Secret Seller' });
    admin = await t.newAdmin();
    buyer = await t.newUser({ verified: true });
    await t.liveAd(seller, admin, t.carForm({ title: 'Cheap efficient car', price: 1500000, fuelAverage: 18 }));
    await t.liveAd(seller, admin, t.carForm({ title: 'Mid car', price: 2500000, fuelAverage: 14 }));
    soldId = await t.liveAd(seller, admin, t.carForm({ title: 'Sold car', price: 1200000, fuelAverage: 20 }));
    await t.api.patch(`/api/vehicles/${soldId}/sold`).set(seller.auth).expect(200);
    const pending = await t.postAd(seller, t.carForm({ title: 'Pending car', price: 1000000, fuelAverage: 22 }));
    pendingId = pending.body.id;
    fake.hiddenId = pendingId;
  });

  const setPrefs = (extra = {}) => t.api.put('/api/preferences').set(buyer.auth).send({ maxBudget: 3000000, categoryId: 1, minFuelAvg: 14, locationId: 1, ...extra });
  const recommend = async () => (await t.api.get('/api/recommendations').set(buyer.auth).expect(200)).body;

  test('TC33 invalid preferences are rejected (FR-REC-2)', async () => {
    expect((await setPrefs({ maxBudget: 0 })).status).toBe(400);
    expect((await setPrefs({ minFuelAvg: -3 })).status).toBe(400);
  });

  test('TC34 recommendations need saved preferences first', async () => {
    const r = await t.api.get('/api/recommendations').set(buyer.auth);
    expect(r.status).toBe(400);
  });

  test('TC35 AI answer is used and only ACTIVE ads are ever shortlisted (FR-REC-3, BR-12)', async () => {
    fake.mode = 'ok'; await setPrefs().expect(200);
    const res = await recommend();
    expect(res.source).toBe('ai');
    expect(res.items[0].reason).toBe('Within budget and efficient.');
    const sent = fake.calls[fake.calls.length - 1].shortlist.map((s) => s.id);
    expect(sent).not.toContain(pendingId);
    expect(sent).not.toContain(soldId);
  });

  test('TC36 no personal data goes to the AI service (FR-REC-4)', () => {
    const payload = JSON.stringify(fake.calls[fake.calls.length - 1]);
    expect(payload).not.toMatch(/Secret Seller|@example\.com|03001234567/);
  });

  test('TC37 an invented id from the AI is discarded (FR-REC-5)', async () => {
    fake.mode = 'invented'; await setPrefs({ maxBudget: 3000001 }).expect(200);
    const res = await recommend();
    expect(res.items.every((i) => i.id !== 99999)).toBe(true);
    expect(res.items.length).toBe(1);
  });

  test('TC38 a pending ad named by the AI is discarded (BR-12)', async () => {
    fake.mode = 'withHidden'; await setPrefs({ maxBudget: 3000002 }).expect(200);
    const res = await recommend();
    expect(res.items.some((i) => i.id === pendingId)).toBe(false);
  });

  test('TC39 if every AI id is invalid the rule-based fallback is used (FR-REC-6, BR-13)', async () => {
    fake.mode = 'allInvented'; await setPrefs({ maxBudget: 3000003 }).expect(200);
    const res = await recommend();
    expect(res.source).toBe('rules');
    expect(res.items.length).toBeGreaterThan(0);
    expect(res.items[0].matchPercent).toBeGreaterThan(0);
  });

  test('TC40 AI timeout still returns recommendations (FR-REC-6)', async () => {
    fake.mode = 'timeout'; await setPrefs({ maxBudget: 3000004 }).expect(200);
    const res = await recommend();
    expect(res.source).toBe('rules');
    expect(res.items.length).toBeGreaterThan(0);
    expect(res.items.length).toBeLessThanOrEqual(5);
  });

  test('TC41 identical requests are answered from a short cache (protects the free AI quota)', async () => {
    fake.mode = 'ok'; await setPrefs({ maxBudget: 3000005 }).expect(200);
    await recommend();
    const before = fake.calls.length;
    await recommend();
    expect(fake.calls.length).toBe(before);
  });

  test('TC42 notifications can be marked as read (FR-NOT-3)', async () => {
    const before = await t.api.get('/api/notifications').set(buyer.auth);
    const target = before.body.items[0];
    if (target) {
      const r = await t.api.patch(`/api/notifications/${target.id}/read`).set(buyer.auth).expect(200);
      expect(r.body.unread).toBe(Math.max(0, before.body.unread - 1));
    }
    const all = await t.api.patch('/api/notifications/read-all').set(buyer.auth).expect(200);
    expect(all.body.unread).toBe(0);
  });
});
