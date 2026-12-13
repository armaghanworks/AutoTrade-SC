'use strict';
// Composition root: builds every object once and wires them together (dependency injection).
// Tests pass a fake geminiClient, a fake placeClient and an in-memory database through the overrides.
const Security = require('./utils/security');
const GeminiClient = require('./ai/GeminiClient');
const UserRepository = require('./repositories/UserRepository');
const VehicleRepository = require('./repositories/VehicleRepository');
const OfferRepository = require('./repositories/OfferRepository');
const NotificationRepository = require('./repositories/NotificationRepository');
const PreferenceRepository = require('./repositories/PreferenceRepository');
const VerificationRepository = require('./repositories/VerificationRepository');
const LookupRepository = require('./repositories/LookupRepository');
const BookingRepository = require('./repositories/BookingRepository');
const WishlistRepository = require('./repositories/WishlistRepository');
const PhoneRequestRepository = require('./repositories/PhoneRequestRepository');
const PlaceSearchClient = require('./geo/PlaceSearchClient');
const LocationService = require('./services/LocationService');
const AuthService = require('./services/AuthService');
const NotificationService = require('./services/NotificationService');
const VerificationService = require('./services/VerificationService');
const ListingService = require('./services/ListingService');
const OfferService = require('./services/OfferService');
const BookingService = require('./services/BookingService');
const WishlistService = require('./services/WishlistService');
const PhoneService = require('./services/PhoneService');
const RecommendationService = require('./services/RecommendationService');

function createContainer(cfg, overrides = {}) {
  const db = overrides.db; // an initialised database from createDatabase() (see server.js)
  if (!db) throw new Error('createContainer needs overrides.db');
  const security = new Security({ jwtSecret: cfg.jwtSecret, cnicSecret: cfg.cnicSecret });

  const userRepo = new UserRepository(db);
  const vehicleRepo = new VehicleRepository(db);
  const offerRepo = new OfferRepository(db);
  const notificationRepo = new NotificationRepository(db);
  const preferenceRepo = new PreferenceRepository(db);
  const verificationRepo = new VerificationRepository(db);
  const lookupRepo = new LookupRepository(db);
  const bookingRepo = new BookingRepository(db);
  const wishlistRepo = new WishlistRepository(db);
  const phoneRepo = new PhoneRequestRepository(db);

  const notificationService = new NotificationService(notificationRepo, userRepo);
  const authService = new AuthService(userRepo, security);
  const verificationService = new VerificationService({ userRepo, verificationRepo, notificationService, security });
  // overrides.now lets the tests move the clock (rentals work in whole days)
  const phoneService = new PhoneService({ phoneRepo, vehicleRepo, userRepo, offerRepo, bookingRepo, notificationService });
  const bookingService = new BookingService({ bookingRepo, vehicleRepo, notificationService, phoneService, timezone: cfg.rentalTimezone, now: overrides.now });
  const wishlistService = new WishlistService({ wishlistRepo, vehicleRepo });
  const listingService = new ListingService({ vehicleRepo, lookupRepo, offerRepo, notificationService, bookingService, phoneService, uploadDir: cfg.uploadDir });
  const offerService = new OfferService({ offerRepo, vehicleRepo, notificationService, phoneService });
  const geminiClient = overrides.geminiClient || new GeminiClient({ apiKey: cfg.geminiKey, model: cfg.geminiModel });
  const recommendationService = new RecommendationService({ vehicleRepo, preferenceRepo, lookupRepo, geminiClient, bookingService });
  const placeClient = overrides.placeClient || new PlaceSearchClient({ userAgent: cfg.placesUserAgent });
  const locationService = new LocationService({ lookupRepo, placeClient });

  return { cfg, db, security, userRepo, vehicleRepo, offerRepo, lookupRepo,
    authService, notificationService, verificationService, listingService, offerService, bookingService, wishlistService, phoneService, recommendationService, geminiClient, placeClient, locationService };
}
module.exports = createContainer;
