'use strict';
const { makeApp } = require('./helpers');

// The clock is moved by hand so "today" is known: rentals work in whole days.
const clock = { ms: 0 };
const setToday = (day) => { const [y, m, d] = day.split('-').map(Number); clock.ms = Date.UTC(y, m - 1, d, 5, 0, 0); }; // 10:00 in Pakistan
setToday('2026-12-11');

describe('rentals: ads, availability and the booking lifecycle', () => {
  let t, owner, renter, renter2, stranger, admin;
  beforeAll(async () => {
    t = await makeApp({ now: () => clock.ms });
    owner = await t.newUser({ verified: true, name: 'Owner' });
    renter = await t.newUser({ verified: true, name: 'Renter One' });
    renter2 = await t.newUser({ verified: true, name: 'Renter Two' });
    stranger = await t.newUser({ verified: true, name: 'Stranger' });
    admin = await t.newAdmin();
  });
  beforeEach(() => setToday('2026-12-11'));
  // One account may only have 10 live or waiting ads (existing rule BR-9), so every group of tests gets its own owner.
  const freshOwner = async () => { owner = await t.newUser({ verified: true, name: 'Owner' }); };

  const rentForm = (o = {}) => {
    const f = { ...t.carForm({ title: 'Suzuki Cultus for rent', ...o }), listingType: 'RENT', rentPricePerDay: 5000, rentMinDays: 1, rentMaxDays: 14, ...o };
    delete f.price; // a rental has no sale price
    return f;
  };
  const liveRent = (o = {}, who = owner) => t.liveAd(who, admin, rentForm(o));
  const book = (who, id, startDate, days, note) => t.api.post(`/api/vehicles/${id}/bookings`).set(who.auth).send({ startDate, days, note });
  const act = (who, bookingId, step, body = {}) => t.api.patch(`/api/bookings/${bookingId}/${step}`).set(who.auth).send(body);
  const notes = async (u) => (await t.api.get('/api/notifications').set(u.auth)).body.items.map((n) => n.message);
  const avail = (id) => t.api.get(`/api/vehicles/${id}/availability`);

  // ------------------------------------------------------------------ the ad itself
  describe('posting a rental ad', () => {
    beforeAll(freshOwner);
    test('TC108 a rental needs a rent per day, not a sale price, and has no hidden lowest price (FR-RENT-1)', async () => {
      const res = await t.postAd(owner, rentForm()).expect(201);
      const mine = (await t.api.get('/api/vehicles/mine').set(owner.auth)).body.find((v) => v.id === res.body.id);
      expect(mine).toMatchObject({ listingType: 'RENT', rentPricePerDay: 5000, rentMinDays: 1, rentMaxDays: 14, price: null });
      expect(mine.lowestPrice).toBeNull();
      expect(res.body.listingFee).toBeGreaterThan(0);
    });

    test('TC109 bad rental values are refused with a clear message (FR-RENT-1)', async () => {
      const bad = async (o, re) => { const r = await t.postAd(owner, rentForm(o)); expect(r.status).toBe(400); expect(r.body.error).toMatch(re); };
      await bad({ rentPricePerDay: 0 }, /Rent per day/);
      await bad({ rentPricePerDay: 'abc' }, /Rent per day/);
      await bad({ rentMinDays: 5, rentMaxDays: 2 }, /Minimum days cannot be more than maximum/);
      await bad({ rentMaxDays: 91 }, /Maximum days/);
      await bad({ rentMinDays: 1.5 }, /Minimum days/);
      await bad({ listingType: 'LEASE' }, /Listing type/);
    });

    test('TC110 min and max days default to 1 and 30 when left empty (FR-RENT-1)', async () => {
      const res = await t.postAd(owner, rentForm({ rentMinDays: '', rentMaxDays: '' })).expect(201);
      const row = await t.container.vehicleRepo.findRowById(res.body.id);
      expect([row.rent_min_days, row.rent_max_days]).toEqual([1, 30]);
    });

    test('TC111 a sale ad still needs its price, and ignores any rent fields (FR-RENT-1)', async () => {
      const noPrice = await t.postAd(owner, { ...t.carForm(), price: '' });
      expect(noPrice.status).toBe(400);
      const sale = await t.postAd(owner, { ...t.carForm(), rentPricePerDay: 999 }).expect(201);
      const row = await t.container.vehicleRepo.findRowById(sale.body.id);
      expect(row.listing_type).toBe('SALE');
      expect(row.rent_price_per_day).toBeNull();
    });

    test('TC112 a rental cannot be bought: no offers, no mark-as-sold, no switching type (FR-RENT-2)', async () => {
      const id = await liveRent();
      const offer = await t.api.post(`/api/vehicles/${id}/offers`).set(renter.auth).send({ amount: 5000 });
      expect(offer.status).toBe(409);
      expect(offer.body.error).toMatch(/for rent/);
      const sold = await t.api.patch(`/api/vehicles/${id}/sold`).set(owner.auth);
      expect(sold.status).toBe(409);
      const form = t.api.put(`/api/vehicles/${id}`).set(owner.auth);
      Object.entries({ ...t.carForm(), listingType: 'SALE' }).forEach(([k, v]) => form.field(k, String(v)));
      expect((await form).status).toBe(409);
    });

    test('TC113 a rental can be edited (rate, days) and keeps its type (FR-RENT-2)', async () => {
      const id = await liveRent();
      const form = t.api.put(`/api/vehicles/${id}`).set(owner.auth);
      Object.entries(rentForm({ rentPricePerDay: 6500, rentMaxDays: 7 })).forEach(([k, v]) => form.field(k, String(v)));
      await form.expect(200);
      const v = (await t.api.get(`/api/vehicles/${id}`)).body;
      expect(v).toMatchObject({ listingType: 'RENT', rentPricePerDay: 6500, rentMaxDays: 7 });
    });
  });

  // ------------------------------------------------------------------ browsing
  describe('browsing', () => {
    beforeAll(freshOwner);
    let saleId, rentId;
    beforeAll(async () => {
      saleId = await t.liveAd(stranger, admin, t.carForm({ title: 'Honda City for sale', price: 3000000 }));
      rentId = await liveRent({ title: 'Honda Civic for rent', rentPricePerDay: 9000 });
    });

    test('TC114 listingType filters sale and rent apart, and the default shows both (FR-RENT-3)', async () => {
      const ids = async (q) => (await t.api.get(`/api/vehicles${q}`)).body.map((v) => v.id);
      expect(await ids('?listingType=SALE')).toContain(saleId);
      expect(await ids('?listingType=SALE')).not.toContain(rentId);
      expect(await ids('?listingType=RENT')).toContain(rentId);
      expect(await ids('?listingType=RENT')).not.toContain(saleId);
      const all = await ids('');
      expect(all).toEqual(expect.arrayContaining([saleId, rentId]));
      expect((await t.api.get('/api/vehicles?listingType=bogus')).status).toBe(400);
    });

    test('TC115 for rentals the price filter and sort mean "per day" (FR-RENT-3)', async () => {
      const cheap = (await t.api.get('/api/vehicles?listingType=RENT&maxPrice=9500')).body.map((v) => v.id);
      expect(cheap).toContain(rentId);
      expect((await t.api.get('/api/vehicles?listingType=RENT&maxPrice=8000')).body.map((v) => v.id)).not.toContain(rentId);
      // in a mixed list rentals come last in price order (they have no sale price)
      const mixed = (await t.api.get('/api/vehicles?sort=price_asc')).body;
      const firstRental = mixed.findIndex((v) => v.listingType === 'RENT');
      expect(mixed.slice(firstRental).every((v) => v.listingType === 'RENT')).toBe(true);
    });

    test('TC116 rentals are never recommended as purchases (FR-REC-7)', async () => {
      const rows = await t.container.vehicleRepo.shortlistCandidates({ maxBudget: 1e9, excludeOwnerId: 0 });
      expect(rows.some((r) => r.listing_type === 'RENT')).toBe(false);
    });
  });

  // ------------------------------------------------------------------ requests
  describe('sending a booking request', () => {
    beforeAll(freshOwner);
    let id;
    beforeAll(async () => { id = await liveRent({ rentMinDays: 2, rentMaxDays: 10 }); });

    test('TC117 the total is rate x days, worked out by the server (FR-BOOK-1)', async () => {
      const res = await book(renter, id, '2026-12-20', 3, 'Need it for a trip').expect(201);
      expect(res.body).toMatchObject({ status: 'REQUESTED', startDate: '2026-12-20', endDate: '2026-12-22', days: 3, dailyRate: 5000, totalPrice: 15000, paymentStatus: 'UNPAID', role: 'RENTER' });
      expect(res.body.owner.phone).toBeUndefined(); // no phone numbers before the owner accepts
      expect((await notes(owner)).some((m) => /Renter One wants to rent/.test(m))).toBe(true);
      await act(renter, res.body.id, 'cancel').expect(200);
    });

    test('TC118 impossible dates and day counts are refused (FR-BOOK-1)', async () => {
      const bad = async (start, days, re) => { const r = await book(renter, id, start, days); expect(r.status).toBe(400); expect(r.body.error).toMatch(re); };
      await bad('2026-12-10', 3, /past/);
      await bad('2026-02-31', 3, /valid date/);
      await bad('tomorrow', 3, /valid date/);
      await bad('2027-07-01', 3, /at most 180 days ahead/);
      await bad('2026-12-20', 1, /2 to 10 days/);   // below this ad's minimum
      await bad('2026-12-20', 11, /2 to 10 days/);  // above this ad's maximum
      await bad('2026-12-20', 2.5, /whole number/);
      await bad('2026-12-20', 'x', /number/);
    });

    test('TC119 who may not book: own ad, unverified user, sale ad, hidden ad, visitor (FR-BOOK-1)', async () => {
      expect((await book(owner, id, '2026-12-20', 2)).status).toBe(403);
      const newbie = await t.newUser({ verified: false });
      expect((await book(newbie, id, '2026-12-20', 2)).status).toBe(403);
      expect((await t.api.post(`/api/vehicles/${id}/bookings`).send({ startDate: '2026-12-20', days: 2 })).status).toBe(401);
      const saleId = await t.liveAd(stranger, admin, t.carForm({ title: 'Sale car' }));
      const onSale = await book(renter, saleId, '2026-12-20', 2);
      expect(onSale.status).toBe(409);
      expect(onSale.body.error).toMatch(/for sale/);
      const hidden = await liveRent();
      await t.api.patch(`/api/vehicles/${hidden}/deactivate`).set(owner.auth).expect(200);
      expect((await book(renter, hidden, '2026-12-20', 2)).status).toBe(409);
      expect((await book(renter, 999999, '2026-12-20', 2)).status).toBe(404);
      expect((await t.api.post(`/api/vehicles/${id}/bookings`).set(admin.auth).send({ startDate: '2026-12-20', days: 2 })).status).toBe(403);
    });

    test('TC120 the same person cannot send overlapping requests, and has a limit of waiting requests (BR-R3)', async () => {
      const first = await book(renter, id, '2026-12-25', 3).expect(201);
      const dup = await book(renter, id, '2026-12-27', 2);
      expect(dup.status).toBe(409);
      expect(dup.body.error).toMatch(/already have a request/);
      await book(renter, id, '2026-12-28', 2).expect(201); // next days are fine
      await act(renter, first.body.id, 'cancel').expect(200);

      const busyRenter = await t.newUser({ verified: true });
      const fleet = await t.newUser({ verified: true, name: 'Fleet owner' });
      const many = [];
      for (let i = 0; i < 10; i += 1) many.push(await liveRent({ title: `Rental ${i}` }, fleet));
      for (let i = 0; i < 10; i += 1) await book(busyRenter, many[i], '2026-12-20', 2).expect(201);
      const eleventh = await book(busyRenter, id, '2027-01-10', 2);
      expect(eleventh.status).toBe(409);
      expect(eleventh.body.error).toMatch(/10 requests waiting/);
    });
  });

  // ------------------------------------------------------------------ the whole lifecycle
  describe('lifecycle: request, confirm, pay, hand over, return', () => {
    beforeAll(freshOwner);
    let id, bk;
    beforeAll(async () => { id = await liveRent(); });

    test('TC121 a request does not block the days; owner confirms and the days become public "booked" days (FR-BOOK-2, FR-RENT-4)', async () => {
      bk = (await book(renter, id, '2026-12-14', 3).expect(201)).body.id;
      expect((await avail(id)).body.ranges).toEqual([]); // still only a request
      const done = await act(owner, bk, 'accept', { pickupTime: '10:30', note: 'Meet at F-8 Markaz' }).expect(200);
      expect(done.body).toMatchObject({ status: 'CONFIRMED', pickupTime: '10:30', ownerNote: 'Meet at F-8 Markaz', role: 'OWNER' });
      expect(JSON.stringify(done.body)).not.toMatch(/03001234567/); // a confirmed booking does not reveal anyone's number (see contact.test.js)
      const a = (await avail(id)).body; // no login needed
      expect(a.state).toBe('AVAILABLE');
      expect(a.ranges).toEqual([{ startDate: '2026-12-14', endDate: '2026-12-16' }]);
      expect(a.nextBooking).toEqual({ startDate: '2026-12-14', endDate: '2026-12-16' });
      expect(JSON.stringify(a)).not.toMatch(/Renter|03001234567|renter/i); // dates only, never people
      const mineView = (await t.api.get('/api/bookings/mine').set(renter.auth)).body[0];
      expect(JSON.stringify(mineView)).not.toMatch(/03001234567/);
      expect(mineView.contact).toMatchObject({ you: 'buyer', status: 'NONE', canRequest: true, phone: null });
      expect((await notes(renter)).some((m) => /confirmed your booking/.test(m) && /Pickup time: 10:30/.test(m))).toBe(true);
    });

    test('TC122 the vehicle list and ad page carry the booked days for everyone (FR-RENT-4)', async () => {
      const card = (await t.api.get('/api/vehicles?listingType=RENT')).body.find((v) => v.id === id);
      expect(card.availability.ranges).toHaveLength(1);
      const page = (await t.api.get(`/api/vehicles/${id}`)).body;
      expect(page.availability.nextBooking.startDate).toBe('2026-12-14');
      expect(JSON.stringify(page)).not.toMatch(/Renter One/);
    });

    test('TC123 new requests on booked days are refused, the day after is fine (BR-R1)', async () => {
      const clash = await book(renter2, id, '2026-12-16', 2);
      expect(clash.status).toBe(409);
      expect(clash.body.error).toMatch(/already booked on 14 Dec 2026 to 16 Dec 2026/);
      await book(renter2, id, '2026-12-12', 2).expect(201); // 12-13: ends the day before
      const r = await book(renter2, id, '2026-12-17', 2).expect(201);
      await act(renter2, r.body.id, 'cancel').expect(200);
    });

    test('TC124 handover needs payment first, and not before the start date (FR-BOOK-3)', async () => {
      const early = await act(owner, bk, 'handover');
      expect(early.status).toBe(409);
      expect(early.body.error).toMatch(/Record the payment first/);
      expect((await act(owner, bk, 'payment', { method: 'BITCOIN' })).status).toBe(400);
      const paid = await act(owner, bk, 'payment', { method: 'jazzcash' }).expect(200);
      expect(paid.body).toMatchObject({ paymentStatus: 'PAID', paymentMethod: 'JAZZCASH' });
      expect((await act(owner, bk, 'payment', { method: 'CASH' })).status).toBe(409); // not twice
      const tooSoon = await act(owner, bk, 'handover');
      expect(tooSoon.status).toBe(409);
      expect(tooSoon.body.error).toMatch(/Handover opens on 14 Dec 2026/);
      expect((await notes(renter)).some((m) => /recorded your payment of Rs 15,000/.test(m))).toBe(true);
    });

    test('TC125 on the day: hand over, then the vehicle shows as booked now until it is returned (FR-BOOK-4)', async () => {
      setToday('2026-12-14');
      expect((await t.api.get('/api/bookings/mine').set(renter.auth)).body[0].canHandOver).toBe(true);
      await act(owner, bk, 'handover').expect(200);
      expect((await act(owner, bk, 'handover')).status).toBe(409); // double click
      const a = (await avail(id)).body;
      expect(a).toMatchObject({ state: 'BOOKED_NOW', freeFrom: '2026-12-17' });
      expect((await act(renter, bk, 'cancel')).status).toBe(409); // cannot cancel a vehicle you are holding
      expect((await act(owner, bk, 'cancel')).status).toBe(409);
    });

    test('TC126 returning early frees the remaining days at once (FR-BOOK-4)', async () => {
      setToday('2026-12-15');
      await act(owner, bk, 'return').expect(200);
      expect((await act(owner, bk, 'return')).status).toBe(409);
      const a = (await avail(id)).body;
      expect(a.state).toBe('AVAILABLE');
      expect(a.ranges).toEqual([]);
      const done = (await t.api.get('/api/bookings/mine').set(renter.auth)).body.find((b) => b.id === bk);
      expect(done.status).toBe('COMPLETED');
      expect((await book(renter2, id, '2026-12-16', 2)).status).toBe(201);
    });
  });

  // ------------------------------------------------------------------ several people want the same days
  describe('competing requests', () => {
    beforeAll(freshOwner);
    test('TC127 confirming one request declines the others for those days and tells them (FR-BOOK-2)', async () => {
      const id = await liveRent();
      const a = (await book(renter, id, '2026-12-20', 4).expect(201)).body.id;
      const overlapping = (await book(renter2, id, '2026-12-22', 3).expect(201)).body.id;
      const separate = (await book(stranger, id, '2026-12-30', 2).expect(201)).body.id;
      await act(owner, a, 'accept').expect(200);
      const rows = (await t.api.get(`/api/vehicles/${id}/bookings`).set(owner.auth)).body;
      const st = Object.fromEntries(rows.map((b) => [b.id, b.status]));
      expect(st).toEqual({ [a]: 'CONFIRMED', [overlapping]: 'DECLINED', [separate]: 'REQUESTED' });
      expect((await notes(renter2)).some((m) => /booked by someone else/.test(m))).toBe(true);
      expect((await act(owner, overlapping, 'accept')).status).toBe(409); // already closed
      expect((await act(owner, a, 'accept')).status).toBe(409);           // double click
    });

    test('TC128 owner can decline with a reason; the renter is told (FR-BOOK-2)', async () => {
      const id = await liveRent();
      const b = (await book(renter, id, '2026-12-20', 2).expect(201)).body.id;
      await act(owner, b, 'decline', { reason: 'Car is in the workshop' }).expect(200);
      expect((await notes(renter)).some((m) => /declined your request/.test(m) && /workshop/.test(m))).toBe(true);
      expect((await act(owner, b, 'decline')).status).toBe(409);
    });

    test('TC129 confirming needs an active ad and a valid pickup time (FR-BOOK-2)', async () => {
      const id = await liveRent();
      const b = (await book(renter, id, '2026-12-20', 2).expect(201)).body.id;
      expect((await act(owner, b, 'accept', { pickupTime: '25:99' })).status).toBe(400);
      expect((await act(owner, b, 'accept', { note: 'x'.repeat(301) })).status).toBe(400);
      expect((await t.api.patch(`/api/vehicles/${id}/deactivate`).set(owner.auth)).status).toBe(200); // only a request is waiting, so hiding is allowed
      expect((await t.api.get(`/api/vehicles/${id}/bookings`).set(owner.auth)).body[0].status).toBe('DECLINED');
    });
  });

  // ------------------------------------------------------------------ cancelling and refunds
  describe('cancelling', () => {
    beforeAll(freshOwner);
    test('TC130 renter can cancel before paying; once payment is recorded only the owner can cancel and it is marked for refund (FR-BOOK-5)', async () => {
      const id = await liveRent();
      const unpaid = (await book(renter, id, '2026-12-20', 2).expect(201)).body.id;
      await act(owner, unpaid, 'accept').expect(200);
      await act(renter, unpaid, 'cancel').expect(200);
      expect((await avail(id)).body.ranges).toEqual([]); // the days are free again
      expect((await notes(owner)).some((m) => /Renter One cancelled/.test(m))).toBe(true);

      const paid = (await book(renter, id, '2026-12-20', 2).expect(201)).body.id;
      await act(owner, paid, 'accept').expect(200);
      await act(owner, paid, 'payment', { method: 'CASH' }).expect(200);
      const blocked = await act(renter, paid, 'cancel');
      expect(blocked.status).toBe(409);
      expect(blocked.body.error).toMatch(/contact the owner/);
      const res = await act(owner, paid, 'cancel').expect(200);
      expect(res.body).toMatchObject({ status: 'CANCELLED', paymentStatus: 'REFUNDED', cancelledBy: 'OWNER' });
      expect((await notes(renter)).some((m) => /must be returned to you/.test(m))).toBe(true);
      expect((await act(renter, paid, 'cancel')).status).toBe(409); // already closed
    });

    test('TC131 strangers cannot see or act on someone else\'s booking (FR-BOOK-5)', async () => {
      const id = await liveRent();
      const b = (await book(renter, id, '2026-12-20', 2).expect(201)).body.id;
      expect((await act(stranger, b, 'accept')).status).toBe(404);
      expect((await act(stranger, b, 'cancel')).status).toBe(404);
      expect((await act(renter, b, 'accept')).status).toBe(404); // the renter is not the owner
      expect((await t.api.get(`/api/vehicles/${id}/bookings`).set(stranger.auth)).status).toBe(403);
      expect((await t.api.get(`/api/vehicles/${id}/bookings`)).status).toBe(401);
      const nobody = await t.newUser({ verified: true });
      expect((await t.api.get('/api/bookings/mine').set(nobody.auth)).body).toEqual([]); // the list only ever holds your own bookings
      expect((await t.api.get('/api/bookings/mine').set(owner.auth)).body).toEqual([]);  // the owner's list is bookings they made as a renter
    });
  });

  // ------------------------------------------------------------------ time passes
  describe('time passing', () => {
    beforeAll(freshOwner);
    test('TC132 a vehicle that is not returned on time stays booked (overdue) and cannot be double-booked (FR-BOOK-4)', async () => {
      const id = await liveRent();
      const b = (await book(renter, id, '2026-12-12', 2).expect(201)).body.id; // 12-13
      await act(owner, b, 'accept').expect(200);
      await act(owner, b, 'payment', { method: 'CASH' }).expect(200);
      setToday('2026-12-12');
      await act(owner, b, 'handover').expect(200);
      setToday('2026-12-16'); // 3 days late
      const a = (await avail(id)).body;
      expect(a).toMatchObject({ state: 'BOOKED_NOW', overdue: true, freeFrom: '2026-12-17' });
      const clash = await book(renter2, id, '2026-12-16', 2);
      expect(clash.status).toBe(409);
      expect((await t.api.get('/api/bookings/mine').set(renter.auth)).body[0].overdue).toBe(true);
      await act(owner, b, 'return').expect(200);
      expect((await book(renter2, id, '2026-12-16', 2)).status).toBe(201);
    });

    test('TC133 handover is refused while the previous renter still has the vehicle (FR-BOOK-4)', async () => {
      const id = await liveRent();
      const first = (await book(renter, id, '2026-12-11', 1).expect(201)).body.id;
      await act(owner, first, 'accept').expect(200);
      await act(owner, first, 'payment', { method: 'CASH' }).expect(200);
      await act(owner, first, 'handover').expect(200);
      const second = (await book(renter2, id, '2026-12-12', 2).expect(201)).body.id;
      await act(owner, second, 'accept').expect(200);
      await act(owner, second, 'payment', { method: 'CASH' }).expect(200);
      setToday('2026-12-12'); // first rental ended yesterday but nobody marked it returned
      const res = await act(owner, second, 'handover');
      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/previous rental/);
    });

    test('TC134 a request nobody answered expires when its start date passes (FR-BOOK-6)', async () => {
      const id = await liveRent();
      const b = (await book(renter, id, '2026-12-13', 2).expect(201)).body.id;
      setToday('2026-12-14');
      const mine = (await t.api.get('/api/bookings/mine').set(renter.auth)).body.find((x) => x.id === b);
      expect(mine.status).toBe('EXPIRED');
      expect((await act(owner, b, 'accept')).status).toBe(409);
      expect((await notes(renter)).some((m) => /expired because the owner did not answer/.test(m))).toBe(true);
    });

    test('TC135 a confirmed booking never picked up expires; a paid one is marked for refund and the owner is told (FR-BOOK-6)', async () => {
      const id = await liveRent();
      const b = (await book(renter, id, '2026-12-13', 2).expect(201)).body.id;
      await act(owner, b, 'accept').expect(200);
      await act(owner, b, 'payment', { method: 'BANK' }).expect(200);
      setToday('2026-12-15');
      const row = (await t.api.get(`/api/vehicles/${id}/bookings`).set(owner.auth)).body.find((x) => x.id === b);
      expect(row).toMatchObject({ status: 'EXPIRED', paymentStatus: 'REFUNDED', cancelledBy: 'SYSTEM' });
      expect((await notes(owner)).some((m) => /not picked up/.test(m) && /return Rs 10,000/.test(m))).toBe(true);
      expect((await avail(id)).body.ranges).toEqual([]);
    });
  });

  // ------------------------------------------------------------------ taking the ad down
  describe('hiding or deleting a rental ad', () => {
    beforeAll(freshOwner);
    test('TC136 the owner cannot hide or delete an ad with confirmed bookings; waiting requests are closed politely (FR-BOOK-7)', async () => {
      const id = await liveRent();
      const waiting = (await book(renter, id, '2026-12-20', 2).expect(201)).body.id;
      const confirmed = (await book(renter2, id, '2026-12-25', 2).expect(201)).body.id;
      await act(owner, confirmed, 'accept').expect(200);
      const hide = await t.api.patch(`/api/vehicles/${id}/deactivate`).set(owner.auth);
      expect(hide.status).toBe(409);
      expect(hide.body.error).toMatch(/confirmed or running bookings/);
      expect((await t.api.delete(`/api/vehicles/${id}`).set(owner.auth)).status).toBe(409);
      // nothing was touched by the refused action
      expect((await t.api.get(`/api/vehicles/${id}/bookings`).set(owner.auth)).body.find((b) => b.id === waiting).status).toBe('REQUESTED');
      await act(owner, confirmed, 'cancel').expect(200);
      await t.api.patch(`/api/vehicles/${id}/deactivate`).set(owner.auth).expect(200);
      expect((await t.api.get(`/api/vehicles/${id}/bookings`).set(owner.auth)).body.find((b) => b.id === waiting).status).toBe('DECLINED');
      expect((await notes(renter)).some((m) => /ad is no longer available/.test(m))).toBe(true);
      await t.api.delete(`/api/vehicles/${id}`).set(owner.auth).expect(200);
    });

    test('TC137 an admin can always take an ad down: confirmed bookings are cancelled, paid ones marked for refund, everyone told (FR-BOOK-7)', async () => {
      const id = await liveRent();
      const b = (await book(renter, id, '2026-12-20', 2).expect(201)).body.id;
      await act(owner, b, 'accept').expect(200);
      await act(owner, b, 'payment', { method: 'CASH' }).expect(200);
      await t.api.patch(`/api/vehicles/${id}/deactivate`).set(admin.auth).send({ reason: 'Fake photos' }).expect(200);
      const row = (await t.api.get(`/api/vehicles/${id}/bookings`).set(owner.auth)).body.find((x) => x.id === b);
      expect(row).toMatchObject({ status: 'CANCELLED', paymentStatus: 'REFUNDED', cancelledBy: 'ADMIN' });
      expect((await notes(renter)).some((m) => /ad was taken down/.test(m) && /payment of Rs 10,000/.test(m))).toBe(true);
      expect((await notes(owner)).some((m) => /return the payment to the renter/.test(m))).toBe(true);
    });

    test('TC138 a completed rental does not stop the owner from hiding the ad (FR-BOOK-7)', async () => {
      const id = await liveRent();
      const b = (await book(renter, id, '2026-12-11', 1).expect(201)).body.id;
      await act(owner, b, 'accept').expect(200);
      await act(owner, b, 'payment', { method: 'CASH' }).expect(200);
      await act(owner, b, 'handover').expect(200);
      expect((await t.api.patch(`/api/vehicles/${id}/deactivate`).set(owner.auth)).status).toBe(409); // still out
      await act(owner, b, 'return').expect(200);
      await t.api.patch(`/api/vehicles/${id}/deactivate`).set(owner.auth).expect(200);
    });
  });

  // ------------------------------------------------------------------ find a free vehicle by dates
  describe('searching by dates', () => {
    beforeAll(freshOwner);
    test('TC139 availableFrom / availableTo keeps only rentals that are free on every one of those days (FR-RENT-3)', async () => {
      const busy = await liveRent({ title: 'Busy rental' });
      const free = await liveRent({ title: 'Free rental' });
      const b = (await book(renter, busy, '2026-12-20', 3).expect(201)).body.id;
      await act(owner, b, 'accept').expect(200);
      const ids = async (q) => (await t.api.get(`/api/vehicles?listingType=RENT&${q}`)).body.map((v) => v.id);
      const hit = await ids('availableFrom=2026-12-21&availableTo=2026-12-24');
      expect(hit).toContain(free);
      expect(hit).not.toContain(busy);
      expect(await ids('availableFrom=2026-12-23&availableTo=2026-12-24')).toContain(busy); // starts the day after
      expect(await ids('availableFrom=2026-12-19&availableTo=2026-12-20')).not.toContain(busy);
    });

    test('TC140 bad date filters are refused (FR-RENT-3)', async () => {
      const code = async (q) => (await t.api.get(`/api/vehicles?${q}`)).status;
      expect(await code('listingType=RENT&availableFrom=2026-12-24&availableTo=2026-12-21')).toBe(400);
      expect(await code('listingType=RENT&availableFrom=2026-12-01')).toBe(400); // in the past
      expect(await code('listingType=RENT&availableFrom=nope')).toBe(400);
      expect(await code('listingType=SALE&availableFrom=2026-12-21')).toBe(400);
      expect(await code('listingType=RENT&availableFrom=2026-12-21&availableTo=2027-06-01')).toBe(400);
    });
  });
});
