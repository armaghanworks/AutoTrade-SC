'use strict';
const { makeApp } = require('./helpers');

describe('accounts, roles and errors', () => {
  let t;
  beforeAll(async () => { t = await makeApp(); });

  test('TC01 register with valid data creates an account (FR-AUTH-1)', async () => {
    const r = await t.api.post('/api/auth/register').send({ name: 'Ali Khan', email: 'ali@example.com', phone: '03001112222', password: 'Secret123' });
    expect(r.status).toBe(201);
    expect(r.body.user.role).toBe('user');
    expect(r.body.user.passwordHash).toBeUndefined();
  });

  test('TC02 weak password is rejected with a message (FR-AUTH-1)', async () => {
    const r = await t.api.post('/api/auth/register').send({ name: 'Ali Khan', email: 'a2@example.com', phone: '03001112222', password: 'abc' });
    expect(r.status).toBe(400);
    expect(r.body.error).toMatch(/Password needs/);
  });

  test('TC03 duplicate email returns 409 (FR-AUTH-2)', async () => {
    const body = { name: 'Dup User', email: 'dup@example.com', phone: '03001112222', password: 'Secret123' };
    await t.api.post('/api/auth/register').send(body).expect(201);
    const r = await t.api.post('/api/auth/register').send(body);
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('Email already registered.');
  });

  test('TC04 passwords are stored only as bcrypt hashes (FR-AUTH-3)', async () => {
    const row = await t.container.db.queryOne('SELECT password_hash FROM Users WHERE email = :p_email', { p_email: 'ali@example.com' });
    expect(row.password_hash).toMatch(/^\$2[aby]\$/);
    expect(row.password_hash).not.toContain('Secret123');
  });

  test('TC05 wrong password gives one generic message (FR-AUTH-4)', async () => {
    const r = await t.api.post('/api/auth/login').send({ email: 'ali@example.com', password: 'Wrong999' });
    expect(r.status).toBe(401);
    expect(r.body.error).toBe('Invalid email or password.');
    const unknown = await t.api.post('/api/auth/login').send({ email: 'nobody@example.com', password: 'Wrong999' });
    expect(unknown.body.error).toBe(r.body.error);
  });

  test('TC06 correct login returns a token (FR-AUTH-4)', async () => {
    const r = await t.api.post('/api/auth/login').send({ email: 'ali@example.com', password: 'Secret123' });
    expect(r.status).toBe(200);
    expect(typeof r.body.token).toBe('string');
  });

  test('TC07 normal user calling an admin route gets 403, visitor gets 401 (FR-AUTH-5)', async () => {
    const u = await t.newUser();
    expect((await t.api.get('/api/admin/pending-ads').set(u.auth)).status).toBe(403);
    expect((await t.api.get('/api/admin/pending-ads')).status).toBe(401);
  });

  test('TC08 unknown vehicle returns a clear 404 and the server keeps running (FR-ERR-1)', async () => {
    const r = await t.api.get('/api/vehicles/9999');
    expect(r.status).toBe(404);
    expect(r.body.error).toBe('Vehicle not found.');
    expect(r.body.stack).toBeUndefined();
    expect((await t.api.get('/api/categories')).status).toBe(200);
  });

  test('TC09 malformed JSON gives a 400 message, not a crash (FR-ERR-3)', async () => {
    const r = await t.api.post('/api/auth/login').set('Content-Type', 'application/json').send('{bad json');
    expect(r.status).toBe(400);
  });
});
