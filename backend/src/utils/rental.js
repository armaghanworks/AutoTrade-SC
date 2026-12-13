'use strict';
// Rental rules in one place (shared by the model, the services and the tests).
module.exports = {
  LISTING_TYPES: ['SALE', 'RENT'],
  MAX_RATE_PER_DAY: 10000000,
  MAX_DAYS_LIMIT: 90,        // no ad may allow a single booking longer than this
  DEFAULT_MIN_DAYS: 1,
  DEFAULT_MAX_DAYS: 30,
  MAX_ADVANCE_DAYS: 180,     // a booking may start at most this many days from today
  MAX_OPEN_REQUESTS: 10,     // pending requests one renter may have at the same time (stops spamming)
  MAX_WISHLIST: 100,
  NOTE_MAX: 300,
  WISH_NOTE_MAX: 500,
  PAYMENT_METHODS: ['CASH', 'BANK', 'JAZZCASH', 'EASYPAISA', 'OTHER'],
  // a booking in one of these states keeps the vehicle busy for its dates
  BLOCKING: ['CONFIRMED', 'ACTIVE'],
  LIVE: ['REQUESTED', 'CONFIRMED', 'ACTIVE'],
};
