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
const PlaceSearchClient = require('./geo/PlaceSearchClient');
const LocationService = require('./services/LocationService');
const AuthService = require('./services/AuthService');
const NotificationService = require('./services/NotificationService');
const VerificationService = require('./services/VerificationService');
const ListingService = require('./services/ListingService');
const OfferService = require('./services/OfferService');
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

  const notificationService = new NotificationService(notificationRepo, userRepo);
  const authService = new AuthService(userRepo, security);
  const verificationService = new VerificationService({ userRepo, verificationRepo, notificationService, security });
  const listingService = new ListingService({ vehicleRepo, lookupRepo, offerRepo, notificationService, uploadDir: cfg.uploadDir });
  const offerService = new OfferService({ offerRepo, vehicleRepo, notificationService });
  const geminiClient = overrides.geminiClient || new GeminiClient({ apiKey: cfg.geminiKey, model: cfg.geminiModel });
  const recommendationService = new RecommendationService({ vehicleRepo, preferenceRepo, lookupRepo, geminiClient });
  const placeClient = overrides.placeClient || new PlaceSearchClient({ userAgent: cfg.placesUserAgent });
  const locationService = new LocationService({ lookupRepo, placeClient });

  return { cfg, db, security, userRepo, vehicleRepo, offerRepo, lookupRepo,
    authService, notificationService, verificationService, listingService, offerService, recommendationService, geminiClient, placeClient, locationService };
}
module.exports = createContainer;
