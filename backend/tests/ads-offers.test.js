'use strict';
const { makeApp } = require('./helpers');

describe('ads, lifecycle and offers', () => {
  let t;
  let seller, buyer, other, admin;
  beforeAll(async () => {
    t = await makeApp();
    seller = await t.newUser({ verified: true, name: 'Seller' });
    buyer = await t.newUser({ verified: true, name: 'Buyer' });
    other = await t.newUser({ verified: true, name: 'Other' });
    admin = await t.newAdmin();
  });

  test('TC17 invalid year and negative price are rejected (FR-AD-1, BR-5)', async () => {
    const badYear = await t.postAd(seller, t.carForm({ year: 1950 }));
    expect(badYear.status).toBe(400);
    expect(badYear.body.error).toMatch(/Year must be between 1980/);
    const badPrice = await t.postAd(seller, t.carForm({ price: -5 }));
    expect(badPrice.status).toBe(400);
  });

  test('TC18 car and bike specs are validated by their own class (polymorphism)', async () => {
    const car = await t.postAd(seller, t.carForm({ seats: 20 }));
    expect(car.body.error).toBe('Seats must be between 2 and 9.');
    const bike = await t.postAd(seller, { category: 'Bike', title: 'Honda CD 70', brand: 'Honda', model: 'CD 70', year: 2021, price: 185000, fuelAverage: 55, locationId: 2, engineCC: 9000 });
    expect(bike.body.error).toBe('Engine capacity must be between 50 and 1500 cc.');
  });

  let adId;
  test('TC19 a new ad is Pending and hidden from the public list (FR-AD-2, BR-1)', async () => {
    const r = await t.postAd(seller);
    expect(r.status).toBe(201);
    expect(r.body.status).toBe('PENDING');
    adId = r.body.id;
    const list = await t.api.get('/api/vehicles');
    expect(list.body.find((v) => v.id === adId)).toBeUndefined();
    expect((await t.api.get(`/api/vehicles/${adId}`)).status).toBe(404); // visitors cannot open a pending ad
  });

  test('TC20 admin approval makes the ad visible (FR-AD-8)', async () => {
    await t.api.patch(`/api/admin/vehicles/${adId}`).set(admin.auth).send({ decision: 'approve' }).expect(200);
    const list = await t.api.get('/api/vehicles');
    expect(list.body.find((v) => v.id === adId)).toBeTruthy();
  });

  test('TC21 only the owner can edit (FR-AD-4, BR-3)', async () => {
    const r = await t.api.put(`/api/vehicles/${adId}`).set(other.auth).send(t.carForm({ price: 1 }));
    expect(r.status).toBe(403);
  });

  test('TC22 only Pending to Active/Rejected and Active to Sold are allowed (FR-AD-7, BR-2)', async () => {
    const ListingService = require('../src/services/ListingService');
    const svc = t.container.listingService;
    const row = { vehicle_id: adId, listing_status: 'SOLD', title: 'x' };
    await expect(svc.changeStatus(row, 'ACTIVE')).rejects.toThrow(/cannot become active/);
    expect(ListingService.TRANSITIONS.get('PENDING')).toEqual(['ACTIVE', 'REJECTED']);
    expect(ListingService.TRANSITIONS.get('ACTIVE')).toEqual(['SOLD', 'INACTIVE']);
    expect(ListingService.TRANSITIONS.get('INACTIVE')).toEqual(['ACTIVE', 'SOLD']);
  });

  test('TC23 a user cannot offer on their own ad (FR-OFF-2, BR-6)', async () => {
    const r = await t.api.post(`/api/vehicles/${adId}/offers`).set(seller.auth).send({ amount: 100 });
    expect(r.status).toBe(403);
    expect(r.body.error).toBe('You cannot make an offer on your own ad.');
  });

  test('TC24 an unverified user cannot send an offer (FR-VER-6)', async () => {
    const stranger = await t.newUser();
    const r = await t.api.post(`/api/vehicles/${adId}/offers`).set(stranger.auth).send({ amount: 100 });
    expect(r.status).toBe(403);
  });

  test('TC25 a second offer from the same buyer replaces the first (FR-OFF-3, BR-7)', async () => {
    await t.api.post(`/api/vehicles/${adId}/offers`).set(buyer.auth).send({ amount: 2500000 }).expect(201);
    await t.api.post(`/api/vehicles/${adId}/offers`).set(buyer.auth).send({ amount: 2600000 }).expect(201);
    const offers = await t.api.get(`/api/vehicles/${adId}/offers`).set(seller.auth);
    expect(offers.body.filter((o) => o.status === 'OPEN')).toHaveLength(1);
    expect(offers.body.filter((o) => o.status === 'REPLACED')).toHaveLength(1);
  });

  test('TC26 non-positive offers are rejected (FR-OFF-1)', async () => {
    expect((await t.api.post(`/api/vehicles/${adId}/offers`).set(buyer.auth).send({ amount: 0 })).status).toBe(400);
    expect((await t.api.post(`/api/vehicles/${adId}/offers`).set(buyer.auth).send({ amount: 'abc' })).status).toBe(400);
  });

  test('TC27 seller gets a notification for a new offer (FR-NOT-1)', async () => {
    const n = await t.api.get('/api/notifications').set(seller.auth);
    expect(n.body.items.some((i) => i.type === 'OFFER_RECEIVED')).toBe(true);
    expect(n.body.unread).toBeGreaterThan(0);
  });

  test('TC28 accepting an offer sells the ad and declines the others in one step (FR-OFF-5, BR-8)', async () => {
    await t.api.post(`/api/vehicles/${adId}/offers`).set(other.auth).send({ amount: 2500000 }).expect(201);   // was 2400000
    const all = await t.api.get(`/api/vehicles/${adId}/offers`).set(seller.auth);
    const buyerOffer = all.body.find((o) => o.status === 'OPEN' && o.buyerName === 'Buyer');
    // a stranger cannot answer the offer
    expect((await t.api.patch(`/api/offers/${buyerOffer.id}/accept`).set(other.auth)).status).toBe(403);
    await t.api.patch(`/api/offers/${buyerOffer.id}/accept`).set(seller.auth).expect(200);
    const after = await t.api.get(`/api/vehicles/${adId}/offers`).set(seller.auth);
    expect(after.body.find((o) => o.id === buyerOffer.id).status).toBe('ACCEPTED');
    expect(after.body.filter((o) => o.status === 'OPEN')).toHaveLength(0);
    expect(after.body.some((o) => o.status === 'DECLINED')).toBe(true);
    const ad = await t.api.get(`/api/vehicles/${adId}`).set(seller.auth);
    expect(ad.body.status).toBe('SOLD');
  });

  test('TC29 a sold ad cannot be edited or receive offers (FR-AD-4, BR-4)', async () => {
    expect((await t.api.put(`/api/vehicles/${adId}`).set(seller.auth).send(t.carForm())).status).toBe(409);
    const r = await t.api.post(`/api/vehicles/${adId}/offers`).set(buyer.auth).send({ amount: 1000 });
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('This vehicle is no longer available.');
  });

  test('TC30 a user can have at most 10 pending or active ads (FR-AD-3, BR-9)', async () => {
    const busy = await t.newUser({ verified: true });
    for (let i = 0; i < 10; i += 1) await t.postAd(busy, t.carForm({ title: `Car number ${i}` })).then((r) => expect(r.status).toBe(201));
    const eleventh = await t.postAd(busy, t.carForm({ title: 'Car number 10' }));
    expect(eleventh.status).toBe(409);
  });

  test('TC31 distance sorting lists nearer cities first (FR-SRCH-3)', async () => {
    const s = await t.newUser({ verified: true });
    await t.liveAd(s, admin, t.carForm({ title: 'Lahore car', locationId: 3 }));
    await t.liveAd(s, admin, t.carForm({ title: 'Karachi car', locationId: 4 }));
    const list = await t.api.get('/api/vehicles').query({ sort: 'distance', fromLocationId: 2 });
    const order = list.body.map((v) => v.city);
    expect(order.indexOf('Lahore')).toBeLessThan(order.indexOf('Karachi'));
  });

  test('TC32 filters combine: price range and keyword (FR-SRCH-2)', async () => {
    const list = await t.api.get('/api/vehicles').query({ q: 'karachi', maxPrice: 3000000 });
    expect(list.body.every((v) => /karachi/i.test(v.title))).toBe(true);
    expect(list.body.length).toBeGreaterThan(0);
  });

  test('TC107 admin can list and remove any user ad', async () => {
    const targetId = await t.liveAd(seller, admin, t.carForm({ title: 'Admin managed car' }));
    const live = await t.api.get('/api/admin/ads').query({ status: 'ACTIVE' }).set(admin.auth).expect(200);
    expect(live.body.some((v) => v.id === targetId)).toBe(true);
    await t.api.delete(`/api/vehicles/${targetId}`).set(admin.auth).expect(200);
    const after = await t.api.get('/api/admin/ads').query({ status: 'ACTIVE' }).set(admin.auth).expect(200);
    expect(after.body.some((v) => v.id === targetId)).toBe(false);
  });
});