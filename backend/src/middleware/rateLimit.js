'use strict';
const { AppError } = require('../errors');

// Simple per-user limit (in memory). Protects the free AI quota.
function rateLimit({ max, windowMs = 60000 }) {
  const hits = new Map();
  return (req, res, next) => {
    const key = req.user ? `u${req.user.id}` : req.ip;
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= max) return next(new AppError('Too many requests. Please wait a moment.', 429));
    recent.push(now);
    hits.set(key, recent);
    next();
  };
}
module.exports = rateLimit;
