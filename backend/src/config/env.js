'use strict';
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '..', '.env'), quiet: true });

// All configuration comes from environment variables (.env is never committed).
function load(overrides = {}) {
  const env = { ...process.env, ...overrides };
  const cfg = {
    port: Number(env.PORT) || 3000,
    dbDriver: (env.DB_DRIVER || 'oracle').toLowerCase(),
    dbUser: env.DB_USER || '',
    dbPassword: env.DB_PASSWORD || '',
    dbConnect: env.DB_CONNECT_STRING || '',
    sqlitePath: env.SQLITE_PATH || path.join(__dirname, '..', '..', 'data', 'autotrade.db'),
    uploadDir: env.UPLOAD_DIR || path.join(__dirname, '..', '..', 'uploads'),
    jwtSecret: env.JWT_SECRET,
    cnicSecret: env.CNIC_HASH_SECRET,
    geminiKey: env.GEMINI_API_KEY || '',
    geminiModel: env.GEMINI_MODEL || 'gemini-flash-latest',
    placesUserAgent: env.PLACES_USER_AGENT || 'AutoTrade-SC/1.0 (university project)',
    rentalTimezone: env.RENTAL_TIMEZONE || 'Asia/Karachi', // "today" for rentals
    adminEmail: env.ADMIN_EMAIL || '',
    adminPassword: env.ADMIN_PASSWORD || '',
    frontendDir: path.join(__dirname, '..', '..', '..', 'frontend'),
  };
  if (!cfg.jwtSecret || !cfg.cnicSecret) {
    throw new Error('JWT_SECRET and CNIC_HASH_SECRET must be set. Copy .env.example to .env and fill them in.');
  }
  return cfg;
}
module.exports = { load };
