'use strict';
const { makeApp } = require('./helpers');

describe('rental chat between owner and renter', () => {
  let t, owner, renter, stranger, admin, rentId, bookingId;
  const rentForm = () => { const f = { ...t.carForm({ title: 'Chat rental' }), listingType: 'RENT', rentPricePerDay: 5000, rentMinDays: 1, rentMaxDays: 14 }; delete f.price; return f; };
  const day = (n) => new Date(Date.now() + n * 86400000).toLocaleDateString('en-CA');
  const say = (who, id, text) => t.api.post(`/api/bookings/${id}/messages`).set(who.auth).send({ text });
  const read = (who, id) => t.api.get(`/api/bookings/${id}/messages`).set(who.auth);
  const notes = async (u) => (await t.api.get('/api/notifications').set(u.auth)).body.items.map((n) => n.message).join(' | ');

  beforeAll(async () => {
    t = await makeApp();
    owner = await t.newUser({ verified: true, name: 'Olivia Owner' });
    renter = await t.newUser({ verified: true, name: 'Rita Renter' });
    stranger = await t.newUser({ verified: true, name: 'Stranger' });
    admin = await t.newAdmin();
    rentId = await t.liveAd(owner, admin, rentForm());
    bookingId = (await t.api.post(`/api/vehicles/${rentId}/bookings`).set(renter.auth).send({ startDate: day(3), days: 2, note: 'Family trip' }).expect(201)).body.id;
  });

  test('TC173 both people can write while the booking is live, and each sees "mine" correctly (FR-CHAT-1)', async () => {
    await say(renter, bookingId, 'Is the car clean and fuelled?').expect(201);
    await say(owner, bookingId, 'Yes, full tank. See you at 10.').expect(201);
    const asRenter = (await read(renter, bookingId).expect(200)).body;
    expect(asRenter.messages.map((m) => [m.mine, m.text])).toEqual([[true, 'Is the car clean and fuelled?'], [false, 'Yes, full tank. See you at 10.']]);
    expect(asRenter.booking).toMatchObject({ you: 'renter', otherName: 'Olivia Owner', open: true, status: 'REQUESTED', renterNote: 'Family trip', days: 2, totalPrice: 10000 });
    const asOwner = (await read(owner, bookingId).expect(200)).body;
    expect(asOwner.booking).toMatchObject({ you: 'owner', otherName: 'Rita Renter' });
    expect(asOwner.messages[0].mine).toBe(false);
  });

  test('TC174 the other person is notified, and the notification does not contain the message text (FR-CHAT-1, FR-PRIV-5)', async () => {
    expect(await notes(owner)).toMatch(/Rita Renter sent a message about Chat rental/);
    expect(await notes(renter)).toMatch(/Olivia Owner sent a message about Chat rental/);
    expect(await notes(owner)).not.toMatch(/clean and fuelled/);
  });

  test('TC175 messages are validated: empty, blank and too long are refused (FR-CHAT-1)', async () => {
    expect((await say(renter, bookingId, '')).status).toBe(400);
    expect((await say(renter, bookingId, '    ')).status).toBe(400);
    expect((await say(renter, bookingId, 'x'.repeat(501))).status).toBe(400);
    expect((await say(renter, bookingId, '  hello  ').expect(201)).body.sent).toBe(true);
    expect((await read(renter, bookingId)).body.messages.pop().text).toBe('hello'); // trimmed
  });

  test('TC176 strangers, admins and visitors cannot read or write (FR-CHAT-1)', async () => {
    for (const who of [stranger, admin]) {
      expect((await read(who, bookingId)).status).toBe(404);
      expect((await say(who, bookingId, 'hi')).status).toBe(404);
    }
    expect((await t.api.get(`/api/bookings/${bookingId}/messages`)).status).toBe(401);
    expect((await t.api.post(`/api/bookings/${bookingId}/messages`).send({ text: 'hi' })).status).toBe(401);
    expect((await read(owner, 999999)).status).toBe(404);
  });

  test('TC177 it keeps working through confirmed and running; messages are stored as plain text (FR-CHAT-1)', async () => {
    await t.api.patch(`/api/bookings/${bookingId}/accept`).set(owner.auth).send({}).expect(200);
    const tag = '<script>alert(1)</script>';
    await say(owner, bookingId, tag).expect(201);
    const msgs = (await read(renter, bookingId)).body.messages;
    expect(msgs[msgs.length - 1].text).toBe(tag); // stored as text; the page escapes it
    expect((await read(renter, bookingId)).body.booking.status).toBe('CONFIRMED');
  });

  test('TC178 once the booking is over the chat is read-only for both (FR-CHAT-1)', async () => {
    await t.api.patch(`/api/bookings/${bookingId}/cancel`).set(renter.auth).expect(200);
    const view = (await read(owner, bookingId).expect(200)).body;
    expect(view.booking.open).toBe(false);
    expect(view.messages.length).toBeGreaterThan(3); // history is still there
    for (const who of [owner, renter]) {
      const r = await say(who, bookingId, 'one more thing');
      expect(r.status).toBe(409);
      expect(r.body.error).toMatch(/read-only/);
    }
  });

  test('TC179 deleting the ad removes its chats with it (FR-CHAT-1)', async () => {
    const id = await t.liveAd(owner, admin, rentForm());
    const bk = (await t.api.post(`/api/vehicles/${id}/bookings`).set(renter.auth).send({ startDate: day(30), days: 1 }).expect(201)).body.id;
    await say(renter, bk, 'hello').expect(201);
    await t.api.patch(`/api/bookings/${bk}/decline`).set(owner.auth).send({}).expect(200);
    await t.api.delete(`/api/vehicles/${id}`).set(owner.auth).expect(200);
    expect((await read(renter, bk)).status).toBe(404);
  });
});
