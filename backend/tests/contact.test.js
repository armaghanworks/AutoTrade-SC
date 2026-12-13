'use strict';
const { makeApp } = require('./helpers');

// Everyone's phone number (the helper gives each user 03001234567) is private until the owner allows it.
const NUMBER = '03001234567';

describe('private phone numbers: ask, allow, decline', () => {
  let t, owner, buyer, other, admin, saleId, rentId, offerId, bookingId;
  const rentForm = () => { const f = { ...t.carForm({ title: 'Rental for contact tests' }), listingType: 'RENT', rentPricePerDay: 5000, rentMinDays: 1, rentMaxDays: 14 }; delete f.price; return f; };
  const ask = (who, vehicleId, body = {}) => t.api.post(`/api/vehicles/${vehicleId}/phone-request`).set(who.auth).send(body);
  const answer = (who, requestId, allow) => t.api.patch(`/api/phone-requests/${requestId}`).set(who.auth).send({ allow });
  const thread = async (who, id) => (await t.api.get(`/api/offers/${id}/thread`).set(who.auth).expect(200)).body;
  const ad = async (who, id) => (await t.api.get(`/api/vehicles/${id}`).set(who ? who.auth : {}).expect(200)).body;
  const notes = async (u) => (await t.api.get('/api/notifications').set(u.auth)).body.items.map((n) => n.message).join(' | ');

  beforeAll(async () => {
    t = await makeApp();
    owner = await t.newUser({ verified: true, name: 'Olivia Owner' });
    buyer = await t.newUser({ verified: true, name: 'Bilal Buyer' });
    other = await t.newUser({ verified: true, name: 'Nosy Neighbour' });
    admin = await t.newAdmin();
    saleId = await t.liveAd(owner, admin, t.carForm({ title: 'Sale car for contact tests', price: 2000000 }));
    rentId = await t.liveAd(owner, admin, rentForm());
  });

  test('TC162 the public ad shows no phone number to anyone, not even verified users or the owner\'s own page (FR-PRIV-1)', async () => {
    for (const who of [null, buyer, other, owner, admin]) {
      const body = await ad(who, saleId);
      expect(JSON.stringify(body)).not.toContain(NUMBER);
      expect(body.sellerPhone).toBeUndefined();
    }
    expect((await ad(buyer, saleId)).contact).toMatchObject({ you: 'buyer', status: 'NONE', canRequest: false, phone: null }); // no offer yet, so cannot ask yet
    expect((await ad(null, saleId)).contact).toBeNull();
    expect((await ad(owner, saleId)).contact).toBeNull();
  });

  test('TC163 you cannot ask before you have a live offer or booking; the reason is explained (FR-PRIV-2)', async () => {
    let r = await ask(buyer, saleId);
    expect(r.status).toBe(409);
    expect(r.body.error).toMatch(/Send an offer first/);
    r = await ask(buyer, rentId);
    expect(r.status).toBe(409);
    expect(r.body.error).toMatch(/Send a booking request first/);
  });

  test('TC164 who may not ask: visitor, unverified user, the owner, admin, unknown vehicle (FR-PRIV-2)', async () => {
    expect((await t.api.post(`/api/vehicles/${saleId}/phone-request`).send({})).status).toBe(401);
    const newbie = await t.newUser({ verified: false });
    expect((await ask(newbie, saleId)).status).toBe(403);
    expect((await ask(owner, saleId)).status).toBe(403);
    expect((await ask(admin, saleId)).status).toBe(403);
    expect((await ask(buyer, 999999)).status).toBe(404);
  });

  describe('selling: offer -> request -> allow', () => {
    beforeAll(async () => { offerId = (await t.api.post(`/api/vehicles/${saleId}/offers`).set(buyer.auth).send({ amount: 1900000 }).expect(201)).body.id; });

    test('TC165 with an open offer the buyer may ask; the owner is told (without any number) and sees the request (FR-PRIV-2, FR-PRIV-3)', async () => {
      expect((await thread(buyer, offerId)).contact).toMatchObject({ status: 'NONE', canRequest: true, phone: null });
      const res = await ask(buyer, saleId, { shareMine: true }).expect(201);
      expect(res.body).toMatchObject({ status: 'PENDING', canRequest: false, phone: null });
      expect((await ask(buyer, saleId)).status).toBe(201); // asking twice changes nothing
      expect(await notes(owner)).toMatch(/Bilal Buyer asked for your phone number/);
      expect(await notes(owner)).not.toContain(NUMBER);
      const t1 = await thread(owner, offerId);
      expect(t1.contact).toMatchObject({ you: 'owner', status: 'PENDING', buyerOffersNumber: true, phone: null });
      const list = (await t.api.get(`/api/vehicles/${saleId}/offers`).set(owner.auth).expect(200)).body;
      expect(list.find((o) => o.id === offerId).phoneStatus).toBe('PENDING');
      expect(JSON.stringify(await thread(buyer, offerId))).not.toContain(NUMBER); // still nothing while pending
    });

    test('TC166 nobody else can answer, and a stranger sees nothing of it (FR-PRIV-3)', async () => {
      const reqId = (await thread(owner, offerId)).contact.requestId;
      expect((await answer(buyer, reqId, true)).status).toBe(404); // the person who asked cannot allow themselves
      expect((await answer(other, reqId, true)).status).toBe(404);
      expect((await answer(owner, reqId, 'maybe')).status).toBe(400);
      expect((await t.api.get(`/api/offers/${offerId}/thread`).set(other.auth)).status).toBe(403);
      expect(JSON.stringify((await ad(other, saleId)).contact)).toMatch(/"status":"NONE"/);
    });

    test('TC167 allowing shows the owner\'s number to that buyer only (thread and ad page) and the buyer\'s number to the owner (FR-PRIV-3, FR-PRIV-4)', async () => {
      const reqId = (await thread(owner, offerId)).contact.requestId;
      const res = await answer(owner, reqId, true).expect(200);
      expect(res.body).toMatchObject({ status: 'ALLOWED', phone: NUMBER, buyerOffersNumber: true });
      expect(await notes(buyer)).toMatch(/shared their phone number with you/);
      expect(await notes(buyer)).not.toContain(NUMBER);
      expect((await thread(buyer, offerId)).contact).toMatchObject({ status: 'ALLOWED', phone: NUMBER });
      expect((await ad(buyer, saleId)).contact).toMatchObject({ status: 'ALLOWED', phone: NUMBER });
      expect((await thread(owner, offerId)).contact.phone).toBe(NUMBER); // the buyer chose to share theirs
      expect(JSON.stringify(await ad(other, saleId))).not.toContain(NUMBER); // approval is for that buyer only
      expect((await answer(owner, reqId, true)).status).toBe(200); // answering twice is harmless
    });

    test('TC168 the owner can stop sharing; the buyer then sees no number and cannot ask again (FR-PRIV-3)', async () => {
      const reqId = (await thread(owner, offerId)).contact.requestId;
      await answer(owner, reqId, false).expect(200);
      expect((await thread(buyer, offerId)).contact).toMatchObject({ status: 'DECLINED', phone: null, canRequest: false });
      expect(JSON.stringify(await ad(buyer, saleId))).not.toContain(NUMBER);
      const again = await ask(buyer, saleId);
      expect(again.status).toBe(409);
      expect(again.body.error).toMatch(/prefers not to share/);
      expect(await notes(buyer)).toMatch(/prefers to chat here/);
      await answer(owner, reqId, true).expect(200); // the owner may change their mind
      expect((await thread(buyer, offerId)).contact.phone).toBe(NUMBER);
    });

    test('TC169 a buyer who did not offer their own number stays private to the owner (FR-PRIV-4)', async () => {
      const second = await t.newUser({ verified: true, name: 'Quiet Buyer' });
      const sid = await t.liveAd(owner, admin, t.carForm({ title: 'Another sale car', price: 1500000 }));
      const oid = (await t.api.post(`/api/vehicles/${sid}/offers`).set(second.auth).send({ amount: 1400000 }).expect(201)).body.id;
      await ask(second, sid).expect(201); // shareMine left out
      const reqId = (await thread(owner, oid)).contact.requestId;
      const res = await answer(owner, reqId, true).expect(200);
      expect(res.body).toMatchObject({ status: 'ALLOWED', buyerOffersNumber: false, phone: null });
      expect((await thread(second, oid)).contact.phone).toBe(NUMBER); // they got the owner's number
      expect((await thread(owner, oid)).contact.phone).toBeNull();    // the owner did not get theirs
    });

    test('TC170 an allowed number stays available after the deal is accepted, but a new ask needs a live offer again (FR-PRIV-3)', async () => {
      await t.api.patch(`/api/offers/${offerId}/accept`).set(owner.auth).expect(200); // ad is sold, offer ACCEPTED
      expect((await thread(buyer, offerId)).contact.phone).toBe(NUMBER);
      const late = await t.newUser({ verified: true });
      const r = await ask(late, saleId); // someone with no offer of their own still cannot ask
      expect(r.status).toBe(409);
      expect(r.body.error).toMatch(/Send an offer first/);
    });
  });

  describe('renting: booking -> request -> allow', () => {
    beforeAll(async () => {
      const start = new Date(Date.now() + 5 * 86400000).toLocaleDateString('en-CA');
      bookingId = (await t.api.post(`/api/vehicles/${rentId}/bookings`).set(buyer.auth).send({ startDate: start, days: 2 }).expect(201)).body.id;
    });

    test('TC171 a booking request lets the renter ask; both sides only see numbers after the owner allows (FR-PRIV-1, FR-PRIV-3)', async () => {
      const mine = (await t.api.get('/api/bookings/mine').set(buyer.auth)).body.find((b) => b.id === bookingId);
      expect(mine.contact).toMatchObject({ canRequest: true, phone: null });
      expect(JSON.stringify(mine)).not.toContain(NUMBER);
      await ask(buyer, rentId, { shareMine: false }).expect(201);
      const owned = (await t.api.get(`/api/vehicles/${rentId}/bookings`).set(owner.auth)).body.find((b) => b.id === bookingId);
      expect(owned.contact).toMatchObject({ you: 'owner', status: 'PENDING', phone: null, buyerOffersNumber: false });
      await t.api.patch(`/api/bookings/${bookingId}/accept`).set(owner.auth).send({}).expect(200); // confirming does NOT reveal numbers
      const afterConfirm = (await t.api.get('/api/bookings/mine').set(buyer.auth)).body.find((b) => b.id === bookingId);
      expect(afterConfirm.status).toBe('CONFIRMED');
      expect(JSON.stringify(afterConfirm)).not.toContain(NUMBER);
      await answer(owner, owned.contact.requestId, true).expect(200);
      const allowed = (await t.api.get('/api/bookings/mine').set(buyer.auth)).body.find((b) => b.id === bookingId);
      expect(allowed.contact).toMatchObject({ status: 'ALLOWED', phone: NUMBER });
      expect(JSON.stringify((await t.api.get(`/api/vehicles/${rentId}/bookings`).set(owner.auth)).body)).not.toContain(NUMBER); // renter kept theirs private
      expect((await t.api.get(`/api/bookings/${bookingId}/messages`).set(buyer.auth)).body.contact.phone).toBe(NUMBER);
    });

    test('TC172 a different renter is not affected by someone else\'s approval (FR-PRIV-3)', async () => {
      const start = new Date(Date.now() + 20 * 86400000).toLocaleDateString('en-CA');
      await t.api.post(`/api/vehicles/${rentId}/bookings`).set(other.auth).send({ startDate: start, days: 1 }).expect(201);
      const mine = (await t.api.get('/api/bookings/mine').set(other.auth)).body[0];
      expect(mine.contact).toMatchObject({ status: 'NONE', canRequest: true, phone: null });
      expect(JSON.stringify(mine)).not.toContain(NUMBER);
    });
  });
});
