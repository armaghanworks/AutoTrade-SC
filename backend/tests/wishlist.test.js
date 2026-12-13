'use strict';
const { makeApp } = require('./helpers');

describe('wishlist: a private shortlist with personal notes', () => {
  let t, seller, buyer, other, admin, adId, rentId;
  const NOTE = '1st priority: call Mr. Ali on Friday, CONFIDENTIAL-WISH-NOTE';
  beforeAll(async () => {
    t = await makeApp();
    seller = await t.newUser({ verified: true, name: 'Seller' });
    buyer = await t.newUser({ verified: false, name: 'Buyer' }); // an unverified account may still keep a wishlist
    other = await t.newUser({ verified: true, name: 'Other' });
    admin = await t.newAdmin();
    adId = await t.liveAd(seller, admin);
    rentId = await t.liveAd(seller, admin, { ...t.carForm({ title: 'Rental car' }), listingType: 'RENT', rentPricePerDay: 5000, price: '' });
  });
  const save = (who, vehicleId, note) => t.api.post('/api/wishlist').set(who.auth).send({ vehicleId, note });
  const get = (who, id) => t.api.get(`/api/wishlist/${id}`).set(who.auth);

  test('TC141 save a vehicle with a note, read it back, edit and clear the note (FR-WISH-1)', async () => {
    expect((await get(buyer, adId)).body).toEqual({ saved: false, note: null });
    const res = await save(buyer, adId, NOTE).expect(201);
    expect(res.body).toEqual({ saved: true, note: NOTE });
    expect((await get(buyer, adId)).body.note).toBe(NOTE);
    const edit = await t.api.put(`/api/wishlist/${adId}`).set(buyer.auth).send({ note: '  Checked it, price is too high  ' }).expect(200);
    expect(edit.body.note).toBe('Checked it, price is too high');
    const cleared = await t.api.put(`/api/wishlist/${adId}`).set(buyer.auth).send({ note: '   ' }).expect(200);
    expect(cleared.body).toEqual({ saved: true, note: null });
  });

  test('TC142 saving again is harmless: it keeps the note unless a new one is given (FR-WISH-1)', async () => {
    await t.api.put(`/api/wishlist/${adId}`).set(buyer.auth).send({ note: 'keep me' }).expect(200);
    expect((await save(buyer, adId)).body.note).toBe('keep me');          // no note sent: unchanged
    expect((await save(buyer, adId, 'new note')).body.note).toBe('new note'); // note sent: replaced
    expect((await t.api.get('/api/wishlist').set(buyer.auth)).body).toHaveLength(1); // still one entry
  });

  test('TC143 the note is private: the seller never sees it anywhere, and other buyers have their own list (FR-WISH-2)', async () => {
    await t.api.put(`/api/wishlist/${adId}`).set(buyer.auth).send({ note: NOTE }).expect(200);
    await t.api.post(`/api/vehicles/${adId}/offers`).set(other.auth).send({ amount: 2800000 }); // gives the seller more endpoints to look at
    const sellerViews = await Promise.all([
      t.api.get(`/api/vehicles/${adId}`).set(seller.auth),
      t.api.get('/api/vehicles/mine').set(seller.auth),
      t.api.get('/api/vehicles').set(seller.auth),
      t.api.get(`/api/vehicles/${adId}/offers`).set(seller.auth),
      t.api.get('/api/notifications').set(seller.auth),
      t.api.get('/api/wishlist').set(seller.auth),
    ]);
    for (const r of sellerViews) expect(JSON.stringify(r.body)).not.toMatch(/CONFIDENTIAL-WISH-NOTE|1st priority/);
    expect((await t.api.get('/api/wishlist').set(other.auth)).body).toEqual([]);
    expect((await get(other, adId)).body).toEqual({ saved: false, note: null });
    expect((await t.api.put(`/api/wishlist/${adId}`).set(other.auth).send({ note: 'hijack' })).status).toBe(404); // cannot edit someone else's entry
    expect((await get(buyer, adId)).body.note).toBe(NOTE);
    // the seller is not told that somebody saved the ad
    expect((await t.api.get('/api/notifications').set(seller.auth)).body.items.some((n) => /save|wishlist/i.test(n.message))).toBe(false);
  });

  test('TC144 the list shows newest first, with rent / sale details and availability (FR-WISH-1)', async () => {
    await save(buyer, rentId, 'for the wedding weekend').expect(201);
    const list = (await t.api.get('/api/wishlist').set(buyer.auth)).body;
    expect(list.map((i) => i.vehicleId)).toEqual([rentId, adId]);
    expect(list[0]).toMatchObject({ note: 'for the wedding weekend', available: true, vehicle: { listingType: 'RENT', rentPricePerDay: 5000, price: null } });
    expect(list[1].vehicle).toMatchObject({ listingType: 'SALE', price: 2850000 });
  });

  test('TC145 who may not save: visitor, admin, the seller of the ad, hidden / unknown ads (FR-WISH-1)', async () => {
    expect((await t.api.post('/api/wishlist').send({ vehicleId: adId })).status).toBe(401);
    expect((await save(admin, adId)).status).toBe(403);
    const own = await save(seller, adId);
    expect(own.status).toBe(403);
    expect(own.body.error).toMatch(/own ad/);
    expect((await save(other, 999999)).status).toBe(404);
    expect((await save(other, 'abc')).status).toBe(400);
    const pending = (await t.postAd(seller, t.carForm({ title: 'Not approved yet' })).expect(201)).body.id;
    expect((await save(other, pending)).status).toBe(404); // only live ads can be saved
  });

  test('TC146 notes are limited to 500 characters and stay plain text (FR-WISH-1)', async () => {
    const long = await save(other, adId, 'x'.repeat(501));
    expect(long.status).toBe(400);
    expect((await get(other, adId)).body.saved).toBe(false); // nothing was half-saved
    const tag = '<img src=x onerror=alert(1)>';
    expect((await save(other, adId, tag)).body.note).toBe(tag); // stored as text; the page escapes it
  });

  test('TC147 removing is idempotent (FR-WISH-1)', async () => {
    expect((await t.api.delete(`/api/wishlist/${adId}`).set(other.auth)).body).toEqual({ saved: false, note: null });
    expect((await t.api.delete(`/api/wishlist/${adId}`).set(other.auth)).status).toBe(200); // already gone: still fine
    expect((await get(other, adId)).body.saved).toBe(false);
  });

  test('TC148 a full wishlist says so clearly, but saved ones can still be edited (FR-WISH-1)', async () => {
    const spy = jest.spyOn(t.container.wishlistService.wishlist, 'count').mockResolvedValue(100);
    const full = await save(other, rentId, 'one too many');
    expect(full.status).toBe(409);
    expect(full.body.error).toMatch(/wishlist is full/);
    spy.mockRestore();
    await save(other, rentId, 'fine now').expect(201);
  });

  test('TC149 when an ad is sold or hidden the entry stays with its note, marked unavailable; deleting the ad removes the entry (FR-WISH-3)', async () => {
    const sellAd = await t.liveAd(seller, admin, t.carForm({ title: 'About to be sold' }));
    await save(buyer, sellAd, 'was my 2nd choice').expect(201);
    await t.api.patch(`/api/vehicles/${sellAd}/sold`).set(seller.auth).expect(200);
    let item = (await t.api.get('/api/wishlist').set(buyer.auth)).body.find((i) => i.vehicleId === sellAd);
    expect(item).toMatchObject({ available: false, adStatus: 'SOLD', note: 'was my 2nd choice' });
    expect((await save(other, sellAd)).status).toBe(404); // nobody new can save it
    await t.api.delete(`/api/wishlist/${sellAd}`).set(buyer.auth).expect(200);

    await t.api.patch(`/api/vehicles/${rentId}/deactivate`).set(seller.auth).expect(200);
    item = (await t.api.get('/api/wishlist').set(buyer.auth)).body.find((i) => i.vehicleId === rentId);
    expect(item).toMatchObject({ available: false, adStatus: 'INACTIVE' });
    await t.api.delete(`/api/vehicles/${rentId}`).set(seller.auth).expect(200);
    expect((await t.api.get('/api/wishlist').set(buyer.auth)).body.some((i) => i.vehicleId === rentId)).toBe(false);
  });
});
