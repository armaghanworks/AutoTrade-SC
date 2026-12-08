'use strict';
const { makeApp } = require('./helpers');

// A 1,000,000 car whose seller will not go below 900,000 (the hidden "lowest price").
describe('negotiation: hidden lowest price, counter offers and chat', () => {
  let t; let seller; let buyer; let buyer2; let stranger; let admin;
  const ask = 1000000; const lowest = 900000;

  beforeAll(async () => {
    t = await makeApp();
    seller = await t.newUser({ verified: true, name: 'Seller' });
    buyer = await t.newUser({ verified: true, name: 'Buyer' });
    buyer2 = await t.newUser({ verified: true, name: 'Buyer Two' });
    stranger = await t.newUser({ verified: true, name: 'Stranger' });
    admin = await t.newAdmin();
  });

    // Each test posts its own ads, so remove them afterwards (a user may have at most 10 pending or active ads).
  afterEach(async () => {
    const mine = await t.api.get('/api/vehicles/mine').set(seller.auth);
    for (const ad of mine.body) await t.api.delete(`/api/vehicles/${ad.id}`).set(seller.auth);
  });
  const newAd = (extra = {}) => t.liveAd(seller, admin, t.carForm({ title: 'Negotiable car', price: ask, lowestPrice: lowest, ...extra }));
  const offer = (id, who, amount, message) => t.api.post(`/api/vehicles/${id}/offers`).set(who.auth).send({ amount, message });
  const thread = (offerId, who) => t.api.get(`/api/offers/${offerId}/thread`).set(who.auth);

  test('TC87 the lowest price must be between 85% and 100% of the asking price (BR-10)', async () => {
    const low = await t.postAd(seller, t.carForm({ price: ask, lowestPrice: 849999 }));
    expect(low.status).toBe(400);
    expect(low.body.field).toBe('lowestPrice');
    expect(low.body.error).toMatch(/between Rs 850,000/);
    expect((await t.postAd(seller, t.carForm({ price: ask, lowestPrice: ask + 1 }))).status).toBe(400);
    expect((await t.postAd(seller, t.carForm({ price: ask, lowestPrice: 850000 }))).status).toBe(201);
  });

  test('TC88 an empty lowest price defaults to the lowest allowed value (BR-10)', async () => {
    const id = await newAd({ title: 'Default floor', lowestPrice: '' });
    const own = await t.api.get(`/api/vehicles/${id}`).set(seller.auth).expect(200);
    expect(own.body.lowestPrice).toBe(850000);
  });

  test('TC89 the lowest price is visible to the owner only, never to buyers or the public (BR-11)', async () => {
    const id = await newAd({ title: 'Secret floor' });
    expect((await t.api.get(`/api/vehicles/${id}`).set(seller.auth)).body.lowestPrice).toBe(lowest);
    expect((await t.api.get('/api/vehicles/mine').set(seller.auth)).body.find((v) => v.id === id).lowestPrice).toBe(lowest);
    expect((await t.api.get(`/api/vehicles/${id}`)).body.lowestPrice).toBeUndefined();
    expect((await t.api.get(`/api/vehicles/${id}`).set(buyer.auth)).body.lowestPrice).toBeUndefined();
    expect(JSON.stringify((await t.api.get('/api/vehicles')).body)).not.toContain('lowestPrice');
  });

  test('TC90 an offer below the hidden lowest price is refused with a plain message (BR-11)', async () => {
    const id = await newAd({ title: 'Too low test' });
    const res = await offer(id, buyer, lowest - 1);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Price is too low, not acceptable.');
    expect(res.body.field).toBe('amount');
    expect(res.body.error).not.toMatch(/900/);
    expect((await offer(id, buyer, lowest)).status).toBe(201);
  });

  test('TC91 repeated too-low tries are limited so the hidden price cannot be guessed (BR-11)', async () => {
    const id = await newAd({ title: 'Guessing test' });
    for (let i = 0; i < 5; i += 1) expect((await offer(id, buyer2, 500000 + i)).status).toBe(400);
    expect((await offer(id, buyer2, 600000)).status).toBe(429);
    expect((await offer(id, buyer2, lowest + 1000)).status).toBe(201);
  });

  test('TC92 the seller can counter, the turn passes, and the buyer is notified (FR-NEG-1)', async () => {
    const id = await newAd({ title: 'Counter test' });
    const o = (await offer(id, buyer, 920000, 'Is it available?').expect(201)).body;
    expect(o.turn).toBe('SELLER');
    const c = await t.api.post(`/api/offers/${o.id}/counter`).set(seller.auth).send({ amount: 960000, message: 'Best price' }).expect(200);
    expect(c.body).toMatchObject({ amount: 960000, turn: 'BUYER', status: 'OPEN' });
    const notes = await t.api.get('/api/notifications').set(buyer.auth).expect(200);
    expect(JSON.stringify(notes.body)).toMatch(/countered with/);
    const th = (await thread(o.id, buyer).expect(200)).body;
    expect(th.events.map((e) => e.kind)).toEqual(['OFFER', 'COUNTER']);
    expect(th.offer.amount).toBe(960000);
  });

  test('TC93 seller counters must stay between the lowest price and the asking price and above the offer (FR-NEG-1)', async () => {
    const id = await newAd({ title: 'Seller limits' });
    const o = (await offer(id, buyer, 920000).expect(201)).body;
    for (const amount of [ask + 1, lowest - 1, 920000]) {
      const res = await t.api.post(`/api/offers/${o.id}/counter`).set(seller.auth).send({ amount });
      expect(res.status).toBe(400);
    }
  });

  test('TC94 the buyer can counter back, but never below the hidden price, and must go below the seller price (FR-NEG-2, BR-11)', async () => {
    const id = await newAd({ title: 'Buyer counter' });
    const o = (await offer(id, buyer, 920000).expect(201)).body;
    await t.api.post(`/api/offers/${o.id}/counter`).set(seller.auth).send({ amount: 980000 }).expect(200);
    const low = await t.api.post(`/api/offers/${o.id}/counter`).set(buyer.auth).send({ amount: lowest - 1 });
    expect(low.status).toBe(400);
    expect(low.body.error).toBe('Price is too low, not acceptable.');
    expect((await t.api.post(`/api/offers/${o.id}/counter`).set(buyer.auth).send({ amount: 980000 })).status).toBe(400);
    const ok = await t.api.post(`/api/offers/${o.id}/counter`).set(buyer.auth).send({ amount: 940000 }).expect(200);
    expect(ok.body.turn).toBe('SELLER');
  });

  test('TC95 only the person whose turn it is can counter or accept (FR-NEG-3)', async () => {
    const id = await newAd({ title: 'Turns test' });
    const o = (await offer(id, buyer, 920000).expect(201)).body;
    expect((await t.api.post(`/api/offers/${o.id}/counter`).set(buyer.auth).send({ amount: 910000 })).status).toBe(409);
    expect((await t.api.patch(`/api/offers/${o.id}/accept`).set(buyer.auth)).status).toBe(403);
    await t.api.post(`/api/offers/${o.id}/counter`).set(seller.auth).send({ amount: 960000 }).expect(200);
    expect((await t.api.post(`/api/offers/${o.id}/counter`).set(seller.auth).send({ amount: 970000 })).status).toBe(409);
    expect((await t.api.patch(`/api/offers/${o.id}/accept`).set(seller.auth)).status).toBe(409);
  });

  test('TC96 the buyer can accept the seller counter and the ad is sold at that price (FR-NEG-4, BR-8)', async () => {
    const id = await newAd({ title: 'Buyer accepts' });
    const other = (await offer(id, buyer2, lowest).expect(201)).body;
    const o = (await offer(id, buyer, 920000).expect(201)).body;
    await t.api.post(`/api/offers/${o.id}/counter`).set(seller.auth).send({ amount: 950000 }).expect(200);
    const res = await t.api.patch(`/api/offers/${o.id}/accept`).set(buyer.auth).expect(200);
    expect(res.body.adStatus).toBe('SOLD');
    const th = (await thread(o.id, seller).expect(200)).body;
    expect(th.offer).toMatchObject({ status: 'ACCEPTED', amount: 950000 });
    expect(th.events.at(-1).kind).toBe('ACCEPT');
    expect((await thread(other.id, buyer2).expect(200)).body.offer.status).toBe('DECLINED');
    expect((await t.api.get(`/api/vehicles/${id}`).set(seller.auth)).body.status).toBe('SOLD');
  });

  test('TC97 either person can chat while the offer is open, strangers cannot read or write (FR-NEG-5)', async () => {
    const id = await newAd({ title: 'Chat test' });
    const o = (await offer(id, buyer, 920000).expect(201)).body;
    await t.api.post(`/api/offers/${o.id}/messages`).set(buyer.auth).send({ text: 'Can you do 9.4 lakh?' }).expect(201);
    await t.api.post(`/api/offers/${o.id}/messages`).set(seller.auth).send({ text: 'Let me think.' }).expect(201);
    const th = (await thread(o.id, seller).expect(200)).body;
    expect(th.events.map((e) => e.kind)).toEqual(['OFFER', 'MESSAGE', 'MESSAGE']);
    expect(th.events[1].mine).toBe(false);
    expect((await thread(o.id, stranger)).status).toBe(403);
    expect((await t.api.post(`/api/offers/${o.id}/messages`).set(stranger.auth).send({ text: 'hi' })).status).toBe(403);
    expect((await t.api.post(`/api/offers/${o.id}/messages`).set(buyer.auth).send({ text: '   ' })).status).toBe(400);
    expect((await t.api.post(`/api/offers/${o.id}/messages`).set(buyer.auth).send({ text: 'x'.repeat(501) })).status).toBe(400);
    expect((await t.api.get(`/api/offers/${o.id}/thread`)).status).toBe(401);
  });

  test('TC98 the buyer never sees the hidden price in a thread, the seller does (BR-11)', async () => {
    const id = await newAd({ title: 'Thread privacy' });
    const o = (await offer(id, buyer, 920000).expect(201)).body;
    const b = (await thread(o.id, buyer).expect(200)).body;
    expect(b.offer.you).toBe('buyer');
    expect(JSON.stringify(b)).not.toContain('lowestPrice');
    const s = (await thread(o.id, seller).expect(200)).body;
    expect(s.offer).toMatchObject({ you: 'seller', lowestPrice: lowest });
  });

  test('TC99 the seller can reject and the buyer can withdraw, each only once (FR-NEG-6)', async () => {
    const id = await newAd({ title: 'Reject and withdraw' });
    const a = (await offer(id, buyer, 920000).expect(201)).body;
    expect((await t.api.patch(`/api/offers/${a.id}/reject`).set(buyer.auth)).status).toBe(403);
    expect((await t.api.patch(`/api/offers/${a.id}/withdraw`).set(seller.auth)).status).toBe(403);
    await t.api.patch(`/api/offers/${a.id}/withdraw`).set(buyer.auth).expect(200);
    expect((await t.api.patch(`/api/offers/${a.id}/withdraw`).set(buyer.auth)).status).toBe(409);
    const b = (await offer(id, buyer, 930000).expect(201)).body;
    await t.api.post(`/api/offers/${b.id}/counter`).set(seller.auth).send({ amount: 970000 }).expect(200);
    await t.api.patch(`/api/offers/${b.id}/reject`).set(seller.auth).expect(200);
    expect((await thread(b.id, buyer).expect(200)).body.offer.status).toBe('REJECTED');
  });

  test('TC100 a finished negotiation is read-only (FR-NEG-6)', async () => {
    const id = await newAd({ title: 'Read only' });
    const o = (await offer(id, buyer, 920000).expect(201)).body;
    await t.api.patch(`/api/offers/${o.id}/accept`).set(seller.auth).expect(200);
    expect((await t.api.post(`/api/offers/${o.id}/messages`).set(buyer.auth).send({ text: 'thanks' })).status).toBe(409);
    expect((await t.api.post(`/api/offers/${o.id}/counter`).set(seller.auth).send({ amount: 950000 })).status).toBe(409);
  });

  test('TC101 an inactive ad pauses counters and accepting, but chat still works (FR-NEG-7)', async () => {
    const id = await newAd({ title: 'Paused' });
    const o = (await offer(id, buyer, 920000).expect(201)).body;
    await t.api.patch(`/api/vehicles/${id}/deactivate`).set(seller.auth).expect(200);
    expect((await t.api.post(`/api/offers/${o.id}/counter`).set(seller.auth).send({ amount: 960000 })).status).toBe(409);
    expect((await t.api.patch(`/api/offers/${o.id}/accept`).set(seller.auth)).status).toBe(409);
    await t.api.post(`/api/offers/${o.id}/messages`).set(seller.auth).send({ text: 'Back soon' }).expect(201);
  });

  test('TC102 the offer lists show whose turn it is (FR-NEG-3)', async () => {
    const id = await newAd({ title: 'Turn lists' });
    const o = (await offer(id, buyer, 920000).expect(201)).body;
    expect((await t.api.get(`/api/vehicles/${id}/offers`).set(seller.auth)).body.find((x) => x.id === o.id).turn).toBe('SELLER');
    await t.api.post(`/api/offers/${o.id}/counter`).set(seller.auth).send({ amount: 960000 }).expect(200);
    expect((await t.api.get('/api/offers/mine').set(buyer.auth)).body.find((x) => x.id === o.id).turn).toBe('BUYER');
  });

  test('TC103 the seller can change the lowest price while editing the ad (BR-10)', async () => {
    const id = await newAd({ title: 'Edit floor' });
    const req = t.api.put(`/api/vehicles/${id}`).set(seller.auth);
    Object.entries(t.carForm({ title: 'Edit floor', price: ask, lowestPrice: 950000 })).forEach(([k, v]) => req.field(k, String(v)));
    await req.expect(200);
    expect((await t.api.get(`/api/vehicles/${id}`).set(seller.auth)).body.lowestPrice).toBe(950000);
  });
});