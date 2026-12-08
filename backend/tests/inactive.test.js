'use strict';
const { makeApp } = require('./helpers');
const ListingService = require('../src/services/ListingService');

describe('seller and admin ad deactivation and deletion', () => {
  let t; let seller; let buyer; let other; let admin;

  beforeAll(async () => {
    t = await makeApp();
    seller = await t.newUser({ verified: true, name: 'Seller' });
    buyer = await t.newUser({ verified: true, name: 'Buyer' });
    other = await t.newUser({ verified: true, name: 'Other' });
    admin = await t.newAdmin();
  });

    // Each test posts its own ads, so remove them afterwards (a user may have at most 10 pending or active ads).
  afterEach(async () => {
    const mine = await t.api.get('/api/vehicles/mine').set(seller.auth);
    for (const ad of mine.body) await t.api.delete(`/api/vehicles/${ad.id}`).set(seller.auth);
  });
  const inList = async (id) => (await t.api.get('/api/vehicles').expect(200)).body.some((v) => v.id === id);

  test('TC78 a live ad can be deactivated and then it leaves the public list (FR-AD-8)', async () => {
    const id = await t.liveAd(seller, admin, t.carForm({ title: 'Hide this car' }));
    expect(await inList(id)).toBe(true);
    const res = await t.api.patch(`/api/vehicles/${id}/deactivate`).set(seller.auth).expect(200);
    expect(res.body.status).toBe('INACTIVE');
    expect(await inList(id)).toBe(false);
  });

  test('TC79 an inactive ad is hidden from the public but the owner can still open it (FR-AD-8)', async () => {
    const id = await t.liveAd(seller, admin, t.carForm({ title: 'Hidden but mine' }));
    await t.api.patch(`/api/vehicles/${id}/deactivate`).set(seller.auth).expect(200);
    await t.api.get(`/api/vehicles/${id}`).expect(404);
    const mine = await t.api.get(`/api/vehicles/${id}`).set(seller.auth).expect(200);
    expect(mine.body.status).toBe('INACTIVE');
    const list = await t.api.get('/api/vehicles/mine').set(seller.auth).expect(200);
    expect(list.body.find((v) => v.id === id).status).toBe('INACTIVE');
  });

  test('TC80 an inactive ad cannot receive offers (FR-AD-8, BR-4)', async () => {
    const id = await t.liveAd(seller, admin, t.carForm({ title: 'No offers now' }));
    await t.api.patch(`/api/vehicles/${id}/deactivate`).set(seller.auth).expect(200);
    const res = await t.api.post(`/api/vehicles/${id}/offers`).set(buyer.auth).send({ amount: 2000000 });
    expect(res.status).toBe(409);
  });

  test('TC81 activating brings the ad back without a new approval (FR-AD-8)', async () => {
    const id = await t.liveAd(seller, admin, t.carForm({ title: 'Back again' }));
    await t.api.patch(`/api/vehicles/${id}/deactivate`).set(seller.auth).expect(200);
    const res = await t.api.patch(`/api/vehicles/${id}/activate`).set(seller.auth).expect(200);
    expect(res.body.status).toBe('ACTIVE');
    expect(await inList(id)).toBe(true);
  });

  test('TC82 only the owner or an admin can deactivate, and only the owner can activate (FR-AD-8)', async () => {
    const id = await t.liveAd(seller, admin, t.carForm({ title: 'Owner only' }));
    await t.api.patch(`/api/vehicles/${id}/deactivate`).expect(401);
    await t.api.patch(`/api/vehicles/${id}/deactivate`).set(other.auth).expect(403);
    await t.api.patch(`/api/vehicles/${id}/deactivate`).set(seller.auth).expect(200);
    await t.api.patch(`/api/vehicles/${id}/activate`).set(other.auth).expect(403);
    await t.api.patch(`/api/vehicles/${id}/activate`).set(admin.auth).expect(403);
  });

  test('TC83 wrong states are refused: pending cannot be deactivated, live cannot be activated, sold cannot come back (BR-2)', async () => {
    const pending = (await t.postAd(other, t.carForm({ title: 'Still pending' })).expect(201)).body.id;
    expect((await t.api.patch(`/api/vehicles/${pending}/deactivate`).set(other.auth)).status).toBe(409);
    const live = await t.liveAd(other, admin, t.carForm({ title: 'Already live' }));
    expect((await t.api.patch(`/api/vehicles/${live}/activate`).set(other.auth)).status).toBe(409);
    await t.api.patch(`/api/vehicles/${live}/sold`).set(other.auth).expect(200);
    expect((await t.api.patch(`/api/vehicles/${live}/activate`).set(other.auth)).status).toBe(409);
  });

  test('TC84 an inactive ad can be marked sold (BR-2)', async () => {
    const id = await t.liveAd(seller, admin, t.carForm({ title: 'Sold while hidden' }));
    await t.api.patch(`/api/vehicles/${id}/deactivate`).set(seller.auth).expect(200);
    const res = await t.api.patch(`/api/vehicles/${id}/sold`).set(seller.auth).expect(200);
    expect(res.body.status).toBe('SOLD');
  });

  test('TC85 activating is refused when the owner already has 10 open ads (BR-9)', async () => {
    const u = await t.newUser({ verified: true, name: 'Limit' });
    const first = await t.liveAd(u, admin, t.carForm({ title: 'Limit car 1' }));
    await t.api.patch(`/api/vehicles/${first}/deactivate`).set(u.auth).expect(200);
    for (let i = 2; i <= 11; i += 1) await t.liveAd(u, admin, t.carForm({ title: `Limit car ${i}` }));
    const res = await t.api.patch(`/api/vehicles/${first}/activate`).set(u.auth);
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already have 10 ads/);
  });

  test('TC86 the status rules know the INACTIVE state (BR-2)', () => {
    expect(ListingService.TRANSITIONS.get('ACTIVE')).toContain('INACTIVE');
    expect(ListingService.TRANSITIONS.get('INACTIVE')).toEqual(['ACTIVE', 'SOLD']);
  });

  test('TC104 admin can deactivate any user ad and notify the owner', async () => {
    const id = await t.liveAd(seller, admin, t.carForm({ title: 'Admin deactivate target' }));
    expect(await inList(id)).toBe(true);
    const res = await t.api.patch(`/api/vehicles/${id}/deactivate`).set(admin.auth).expect(200);
    expect(res.body).toEqual({ id, status: 'INACTIVE', deactivatedBy: 'ADMIN' });
    expect(await inList(id)).toBe(false);
    const inactiveList = await t.api.get('/api/admin/ads').query({ status: 'INACTIVE' }).set(admin.auth).expect(200);
    expect(inactiveList.body.some((v) => v.id === id)).toBe(true);
    const notes = await t.api.get('/api/notifications').set(seller.auth).expect(200);
    expect(notes.body.items.some((n) => n.type === 'AD_DEACTIVATED' && n.message.includes('Admin deactivate target'))).toBe(true);
  });

  test('TC105 admin can delete any user ad while non-owners cannot', async () => {
    const id = await t.liveAd(seller, admin, t.carForm({ title: 'Admin delete target' }));
    await t.api.delete(`/api/vehicles/${id}`).set(other.auth).expect(403);
    const res = await t.api.delete(`/api/vehicles/${id}`).set(admin.auth).expect(200);
    expect(res.body).toEqual({ deleted: true });
    expect(await inList(id)).toBe(false);
    await t.api.get(`/api/vehicles/${id}`).set(seller.auth).expect(404);
    const notes = await t.api.get('/api/notifications').set(seller.auth).expect(200);
    expect(notes.body.items.some((n) => n.type === 'AD_REMOVED' && n.message.includes('Admin delete target'))).toBe(true);
  });

  test('TC106 admin-deactivated ad requires seller reactivation request and admin approval', async () => {
    const id = await t.liveAd(seller, admin, t.carForm({ title: 'Admin deactivate target' }));
    expect(await inList(id)).toBe(true);

    const res = await t.api.patch(`/api/vehicles/${id}/deactivate`).set(admin.auth).expect(200);
    expect(res.body).toEqual({ id, status: 'INACTIVE', deactivatedBy: 'ADMIN' });
    expect(await inList(id)).toBe(false);

    // Seller cannot self-activate an admin-deactivated ad
    await t.api.patch(`/api/vehicles/${id}/activate`).set(seller.auth).expect(403);

    // Seller sends a reactivation request message
    const reqRes = await t.api.post(`/api/vehicles/${id}/reactivation-request`)
      .set(seller.auth)
      .send({ message: 'I have updated the vehicle description and price.' })
      .expect(200);
    expect(reqRes.body.reactivationNote).toBe('I have updated the vehicle description and price.');

    // Admin declines once, then approves after a second request
    await t.api.patch(`/api/admin/vehicles/${id}/reactivate`)
      .set(admin.auth)
      .send({ decision: 'reject', reason: 'Please upload a clearer photo.' })
      .expect(200);
    await t.api.patch(`/api/vehicles/${id}/activate`).set(seller.auth).expect(403);

    await t.api.post(`/api/vehicles/${id}/reactivation-request`)
      .set(seller.auth)
      .send({ message: 'Uploaded new clear photos.' })
      .expect(200);
    const appRes = await t.api.patch(`/api/admin/vehicles/${id}/reactivate`)
      .set(admin.auth)
      .send({ decision: 'approve' })
      .expect(200);
    expect(appRes.body).toEqual({ id, status: 'ACTIVE' });
    expect(await inList(id)).toBe(true);
  });
});