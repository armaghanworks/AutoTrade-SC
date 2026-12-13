'use strict';
// Controllers only read the request, call one service method and send the answer. No rules and no SQL here.
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

function buildControllers(c) {
  const { authService, verificationService, listingService, offerService, bookingService, wishlistService, phoneService, recommendationService, notificationService, lookupRepo, locationService } = c;

  return {
    auth: {
      register: wrap(async (req, res) => res.status(201).json({ user: await authService.register(req.body) })),
      login: wrap(async (req, res) => res.json(await authService.login(req.body))),
      me: wrap((req, res) => res.json({ user: req.user.toPublic() })),
    },
    lookup: {
      categories: wrap(async (req, res) => res.json(await lookupRepo.categories())),
      locations: wrap(async (req, res) => res.json(await lookupRepo.locations())),
      places: wrap(async (req, res) => res.json(await locationService.search(req.query.q))),
      saveLocation: wrap(async (req, res) => res.json(await locationService.resolve(req.body))),
      stats: wrap(async (req, res) => {
        const s = await listingService.stats();
        res.json({ activeAds: s.activeAds, verifiedUsers: s.verifiedUsers, soldAds: s.soldAds });
      }),
    },
    vehicles: {
      list: wrap(async (req, res) => res.json(await listingService.search(req.query))),
      mine: wrap(async (req, res) => res.json(await listingService.listMine(req.user))),
      get: wrap(async (req, res) => res.json(await listingService.getById(req.params.id, req.user))),
      create: wrap(async (req, res) => res.status(201).json(await listingService.createAd(req.user, req.body, req.file))),
      update: wrap(async (req, res) => res.json(await listingService.updateAd(req.user, req.params.id, req.body, req.file))),
      remove: wrap(async (req, res) => res.json(await listingService.deleteAd(req.user, req.params.id))),
      sold: wrap(async (req, res) => res.json(await listingService.markSold(req.user, req.params.id))),
     deactivate: wrap(async (req, res) => res.json(await listingService.deactivate(req.user, req.params.id, req.body?.reason))),
     activate: wrap(async (req, res) => res.json(await listingService.activate(req.user, req.params.id))),
     requestReactivation: wrap(async (req, res) => res.json(await listingService.requestReactivation(req.user, req.params.id, req.body.message))),
    },
    offers: {
      create: wrap(async (req, res) => res.status(201).json(await offerService.makeOffer(req.user, req.params.id, req.body.amount, req.body.message))),
      mine: wrap(async (req, res) => res.json(await offerService.listMine(req.user))),
      forVehicle: wrap(async (req, res) => res.json(await offerService.listForVehicle(req.user, req.params.id))),
      accept: wrap(async (req, res) => res.json(await offerService.accept(req.user, req.params.id))),
      reject: wrap(async (req, res) => res.json(await offerService.reject(req.user, req.params.id))),
      withdraw: wrap(async (req, res) => res.json(await offerService.withdraw(req.user, req.params.id))),
      thread: wrap(async (req, res) => res.json(await offerService.thread(req.user, req.params.id))),
      counter: wrap(async (req, res) => res.json(await offerService.counter(req.user, req.params.id, req.body.amount, req.body.message))),
      message: wrap(async (req, res) => res.status(201).json(await offerService.message(req.user, req.params.id, req.body.text))),
    },
    bookings: {
      availability: wrap(async (req, res) => res.json(await bookingService.availability(req.params.id))),
      create: wrap(async (req, res) => res.status(201).json(await bookingService.request(req.user, req.params.id, req.body || {}))),
      forVehicle: wrap(async (req, res) => res.json(await bookingService.listForVehicle(req.user, req.params.id))),
      mine: wrap(async (req, res) => res.json(await bookingService.listMine(req.user))),
      accept: wrap(async (req, res) => res.json(await bookingService.accept(req.user, req.params.id, req.body || {}))),
      decline: wrap(async (req, res) => res.json(await bookingService.decline(req.user, req.params.id, req.body || {}))),
      payment: wrap(async (req, res) => res.json(await bookingService.recordPayment(req.user, req.params.id, req.body || {}))),
      handover: wrap(async (req, res) => res.json(await bookingService.handOver(req.user, req.params.id))),
      returned: wrap(async (req, res) => res.json(await bookingService.markReturned(req.user, req.params.id))),
      cancel: wrap(async (req, res) => res.json(await bookingService.cancel(req.user, req.params.id))),
      messages: wrap(async (req, res) => res.json(await bookingService.messages(req.user, req.params.id))),
      sendMessage: wrap(async (req, res) => res.status(201).json(await bookingService.sendMessage(req.user, req.params.id, req.body?.text))),
    },
    phone: {
      request: wrap(async (req, res) => res.status(201).json(await phoneService.request(req.user, req.params.id, req.body || {}))),
      respond: wrap(async (req, res) => res.json(await phoneService.respond(req.user, req.params.id, req.body?.allow))),
    },
    wishlist: {
      list: wrap(async (req, res) => res.json(await wishlistService.list(req.user))),
      get: wrap(async (req, res) => res.json(await wishlistService.get(req.user, req.params.vehicleId))),
      save: wrap(async (req, res) => res.status(201).json(await wishlistService.save(req.user, req.body?.vehicleId, req.body?.note))),
      update: wrap(async (req, res) => res.json(await wishlistService.updateNote(req.user, req.params.vehicleId, req.body?.note))),
      remove: wrap(async (req, res) => res.json(await wishlistService.remove(req.user, req.params.vehicleId))),
    },
    verification: {
      submit: wrap(async (req, res) => res.status(201).json(await verificationService.submit(req.user, req.body.cnic, req.file))),
      mine: wrap(async (req, res) => res.json(await verificationService.myStatus(req.user))),
    },
    preferences: {
      get: wrap(async (req, res) => res.json(await recommendationService.getPreferences(req.user))),
      save: wrap(async (req, res) => res.json(await recommendationService.savePreferences(req.user, req.body))),
      recommend: wrap(async (req, res) => res.json(await recommendationService.recommend(req.user))),
    },
    notifications: {
      list: wrap(async (req, res) => res.json(await notificationService.list(req.user.id))),
      read: wrap(async (req, res) => res.json(await notificationService.markRead(req.user.id, Number(req.params.id)))),
      readAll: wrap(async (req, res) => res.json(await notificationService.markAllRead(req.user.id))),
    },
    admin: {
      stats: wrap(async (req, res) => res.json(await listingService.stats())),
      verifications: wrap(async (req, res) => res.json(await verificationService.listPending())),
      verificationPhoto: wrap(async (req, res) => res.sendFile(await verificationService.photoPath(Number(req.params.id)))),
      decideVerification: wrap(async (req, res) => res.json(await verificationService.review(req.user, Number(req.params.id), req.body.decision, req.body.reason))),
      pendingAds: wrap(async (req, res) => res.json(await listingService.listPending())),
      ads: wrap(async (req, res) => res.json(await listingService.listByStatus(req.query.status || 'ACTIVE'))),
      decideAd: wrap(async (req, res) => res.json(await listingService.moderate(req.user, req.params.id, req.body.decision, req.body.reason))),
      decideReactivation: wrap(async (req, res) => res.json(await listingService.reviewReactivation(req.user, req.params.id, req.body.decision, req.body.reason))),
    },
  };
}
module.exports = buildControllers;