'use strict';
const fs = require('fs');
const { makeApp, PNG } = require('./helpers');

describe('CNIC verification', () => {
  let t;
  beforeAll(async () => { t = await makeApp(); });
  let user, admin;
  beforeAll(async () => { user = await t.newUser(); admin = await t.newAdmin(); });

  const submit = (u, cnic, withPhoto = true) => {
    const req = t.api.post('/api/verification').set(u.auth).field('cnic', cnic);
    return withPhoto ? req.attach('photo', PNG, { filename: 'card.png', contentType: 'image/png' }) : req;
  };

  test('TC10 invalid CNIC format is rejected (FR-VER-2)', async () => {
    const r = await submit(user, '12345');
    expect(r.status).toBe(400);
    expect(r.body.error).toMatch(/13 digits/);
  });

  test('TC10b a fake image (text file renamed to .png) is rejected', async () => {
    const r = await t.api.post('/api/verification').set(user.auth).field('cnic', '3520112345671')
      .attach('photo', Buffer.from('this is not an image'), { filename: 'card.png', contentType: 'image/png' });
    expect(r.status).toBe(400);
    expect(r.body.error).toMatch(/real JPG, PNG or WebP/);
  });
  
  test('TC11 missing photo is rejected', async () => {
    const r = await submit(user, '3520212345671', false);
    expect(r.status).toBe(400);
  });

  test('TC12 unverified user cannot post an ad (FR-VER-6)', async () => {
    const r = await t.postAd(user);
    expect(r.status).toBe(403);
    expect(r.body.error).toBe('Please verify your CNIC first.');
  });

  test('TC13 valid CNIC creates a pending request and stores only hash + last 4 (FR-VER-1, FR-VER-3)', async () => {
    const r = await submit(user, '35202-1234567-1');
    expect(r.status).toBe(201);
    const row = await t.container.db.queryOne('SELECT cnic_hash, cnic_last4, verification_status FROM Users WHERE user_id = :p_id', { p_id: user.id });
    expect(row.verification_status).toBe('PENDING');
    expect(row.cnic_last4).toBe('5671');
    expect(row.cnic_hash).not.toContain('3520212345671');
    expect(row.cnic_hash).toHaveLength(64);
  });

  test('TC14 the same CNIC cannot be used by another account (FR-VER-2)', async () => {
    const other = await t.newUser();
    const r = await submit(other, '3520212345671');
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('This CNIC is already linked to another account.');
  });

  test('TC15 admin approves: user becomes verified, photo deleted, user notified (FR-VER-3, FR-VER-4)', async () => {
    const pending = await t.api.get('/api/admin/verifications').set(admin.auth);
    expect(pending.body).toHaveLength(1);
    const reqId = pending.body[0].id;
    const photoPath = (await t.container.db.queryOne('SELECT photo_path FROM VerificationRequests WHERE request_id = :p_id', { p_id: reqId })).photo_path;
    expect(fs.existsSync(photoPath)).toBe(true);
    await t.api.patch(`/api/admin/verifications/${reqId}`).set(admin.auth).send({ decision: 'approve' }).expect(200);
    await new Promise((r) => setTimeout(r, 50));
    expect(fs.existsSync(photoPath)).toBe(false);
    const me = await t.api.get('/api/auth/me').set(user.auth);
    expect(me.body.user.verified).toBe(true);
    const n = await t.api.get('/api/notifications').set(user.auth);
    expect(n.body.items.some((i) => i.type === 'VERIFICATION_APPROVED')).toBe(true);
  });

  test('TC16 rejecting needs a reason and frees the CNIC (FR-VER-4)', async () => {
    const u2 = await t.newUser();
    await submit(u2, '3520299999999').expect(201);
    const reqId = (await t.api.get('/api/admin/verifications').set(admin.auth)).body[0].id;
    const noReason = await t.api.patch(`/api/admin/verifications/${reqId}`).set(admin.auth).send({ decision: 'reject' });
    expect(noReason.status).toBe(400);
    await t.api.patch(`/api/admin/verifications/${reqId}`).set(admin.auth).send({ decision: 'reject', reason: 'Photo is blurry' }).expect(200);
    const status = await t.api.get('/api/verification/mine').set(u2.auth);
    expect(status.body).toEqual({ status: 'REJECTED', reason: 'Photo is blurry' });
    const again = await submit(u2, '3520299999999');
    expect(again.status).toBe(201);
  });
});
