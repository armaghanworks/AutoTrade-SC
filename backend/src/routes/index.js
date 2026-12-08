'use strict';
const express = require('express');
const { authenticate, authorizeRole, requireVerified } = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');

// Maps URLs to controllers and attaches the middleware each route needs.
function buildRoutes(c, ctrl, upload) {
  const r = express.Router();
  const needLogin = authenticate(c);
  const maybeLogin = authenticate(c, { optional: true });
  const adminOnly = [needLogin, authorizeRole('admin')];
  const aiLimit = rateLimit({ max: 10 });
  const placeLimit = rateLimit({ max: 40 });
  const chatLimit = rateLimit({ max: 60 });
  // Slows down password guessing and mass sign-ups. Switched off while the Jest tests run.
  const authLimit = process.env.NODE_ENV === 'test' ? (req, res, next) => next() : rateLimit({ max: 10 });

  // public
  r.post('/auth/register', authLimit, ctrl.auth.register);
  r.post('/auth/login', authLimit, ctrl.auth.login);
  r.get('/categories', ctrl.lookup.categories);
  r.get('/locations', ctrl.lookup.locations);
  r.get('/places', placeLimit, ctrl.lookup.places);
  r.get('/stats', ctrl.lookup.stats);
  r.get('/vehicles', ctrl.vehicles.list);

  // logged-in user
  r.get('/auth/me', needLogin, ctrl.auth.me);
  r.post('/locations', needLogin, placeLimit, ctrl.lookup.saveLocation);
  r.get('/vehicles/mine', needLogin, ctrl.vehicles.mine);
  r.get('/vehicles/:id', maybeLogin, ctrl.vehicles.get);
  r.post('/vehicles', needLogin, requireVerified, upload.vehiclePhoto, ctrl.vehicles.create);
  r.put('/vehicles/:id', needLogin, upload.vehiclePhoto, ctrl.vehicles.update);
  r.delete('/vehicles/:id', needLogin, ctrl.vehicles.remove);
  r.patch('/vehicles/:id/sold', needLogin, ctrl.vehicles.sold);
  r.patch('/vehicles/:id/deactivate', needLogin, ctrl.vehicles.deactivate);
  r.patch('/vehicles/:id/activate', needLogin, ctrl.vehicles.activate);
  r.post('/vehicles/:id/reactivation-request', needLogin, ctrl.vehicles.requestReactivation);


  r.post('/vehicles/:id/offers', needLogin, requireVerified, ctrl.offers.create);
  r.get('/vehicles/:id/offers', needLogin, ctrl.offers.forVehicle);
  r.get('/offers/mine', needLogin, ctrl.offers.mine);
  r.patch('/offers/:id/accept', needLogin, ctrl.offers.accept);
  r.patch('/offers/:id/reject', needLogin, ctrl.offers.reject);
  r.patch('/offers/:id/withdraw', needLogin, ctrl.offers.withdraw);
  r.get('/offers/:id/thread', needLogin, ctrl.offers.thread);
  r.post('/offers/:id/counter', needLogin, chatLimit, ctrl.offers.counter);
  r.post('/offers/:id/messages', needLogin, chatLimit, ctrl.offers.message);

  r.post('/verification', needLogin, upload.cnicPhoto, ctrl.verification.submit);
  r.get('/verification/mine', needLogin, ctrl.verification.mine);

  r.get('/preferences', needLogin, ctrl.preferences.get);
  r.put('/preferences', needLogin, ctrl.preferences.save);
  r.get('/recommendations', needLogin, aiLimit, ctrl.preferences.recommend);

  r.get('/notifications', needLogin, ctrl.notifications.list);
  r.patch('/notifications/read-all', needLogin, ctrl.notifications.readAll);
  r.patch('/notifications/:id/read', needLogin, ctrl.notifications.read);

  // admin
  r.get('/admin/stats', ...adminOnly, ctrl.admin.stats);
  r.get('/admin/verifications', ...adminOnly, ctrl.admin.verifications);
  r.get('/admin/verifications/:id/photo', ...adminOnly, ctrl.admin.verificationPhoto);
  r.patch('/admin/verifications/:id', ...adminOnly, ctrl.admin.decideVerification);
  r.get('/admin/pending-ads', ...adminOnly, ctrl.admin.pendingAds);
  r.get('/admin/ads', ...adminOnly, ctrl.admin.ads);
  r.patch('/admin/vehicles/:id', ...adminOnly, ctrl.admin.decideAd);
  r.patch('/admin/vehicles/:id/reactivate', ...adminOnly, ctrl.admin.decideReactivation);

  return r;
}
module.exports = buildRoutes;