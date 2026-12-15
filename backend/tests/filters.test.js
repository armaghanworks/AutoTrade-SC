'use strict';
const { makeApp } = require('./helpers');

test('brand and year filters narrow the public list', async () => {
  const t = await makeApp();
  const admin = await t.newAdmin();
  const owner = await t.newUser({ verified: true });
  const toyota = await t.liveAd(owner, admin, t.carForm({ brand: 'Toyota', year: 2018 }));
  const honda = await t.liveAd(owner, admin, t.carForm({ brand: 'Honda', year: 2021 }));
  const ids = async (qs) => (await t.api.get(`/api/vehicles?${qs}`).expect(200)).body.map((v) => v.id);
  expect(await ids('brand=toyota')).toEqual([toyota]);
  expect(await ids('minYear=2019')).toEqual([honda]);
  expect(await ids('maxYear=2019')).toEqual([toyota]);
  expect(await ids('brand=Honda&maxYear=2019')).toEqual([]);
  await t.api.get('/api/vehicles?minYear=abc').expect(400);
});
