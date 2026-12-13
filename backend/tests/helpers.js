'use strict';
const os = require('os');
const fs = require('fs');
const path = require('path');
const request = require('supertest');
const { load } = require('../src/config/env');
const createApp = require('../src/app');
const { SqliteDatabase } = require('../src/db');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

async function makeApp(overrides = {}) {
  process.env.JWT_SECRET = 'test-secret';
  process.env.CNIC_HASH_SECRET = 'test-cnic-secret';
  const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'autotrade-'));
  const cfg = load({ DB_DRIVER: 'sqlite', UPLOAD_DIR: uploadDir });
  const db = await new SqliteDatabase(':memory:').init();
  const { app, container } = createApp(cfg, { ...overrides, db });
  await container.lookupRepo.ensureDefaults(); // Car, Bike, Islamabad(1), Rawalpindi(2), Lahore(3), Karachi(4) ...
  const api = request(app);
  let counter = 0;

  async function newUser({ verified = false, name = 'Test User' } = {}) {
    counter += 1;
    const email = `user${counter}@example.com`;
    const body = { name, email, phone: '03001234567', password: 'Passw0rdX' };
    await api.post('/api/auth/register').send(body).expect(201);
    const login = await api.post('/api/auth/login').send({ email, password: body.password }).expect(200);
    if (verified) await container.userRepo.setVerificationStatusOnly(login.body.user.id, 'VERIFIED');
    return { id: login.body.user.id, email, token: login.body.token, auth: { Authorization: `Bearer ${login.body.token}` } };
  }

  async function newAdmin() {
    await container.authService.ensureAdmin('admin@example.com', 'AdminPass1');
    return api.post('/api/auth/login').send({ email: 'admin@example.com', password: 'AdminPass1' }).then((r) => ({ id: r.body.user.id, auth: { Authorization: `Bearer ${r.body.token}` } }));
  }

  function carForm(overrides = {}) {
    return { category: 'Car', title: 'Toyota Corolla 2018', brand: 'Toyota', model: 'Corolla', year: 2018, price: 2850000, fuelAverage: 14,
      kilometers: 60000, fuelType: 'Petrol', bodyType: 'Sedan', seats: 5, locationId: 2, description: 'Clean car', ...overrides };
  }

  function postAd(user, form = carForm()) {
    const req = api.post('/api/vehicles').set(user.auth);
    Object.entries(form).forEach(([k, v]) => req.field(k, String(v)));
    return req;
  }

  async function liveAd(owner, admin, form = carForm()) {
    const res = await postAd(owner, form).expect(201);
    await api.patch(`/api/admin/vehicles/${res.body.id}`).set(admin.auth).send({ decision: 'approve' }).expect(200);
    return res.body.id;
  }

  return { api, app, container, newUser, newAdmin, carForm, postAd, liveAd, PNG };
}
module.exports = { makeApp, PNG };
