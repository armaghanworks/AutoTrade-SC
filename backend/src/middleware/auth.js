'use strict';
const { AuthError, ForbiddenError } = require('../errors');

// Reads the Bearer token and loads the user. With optional=true a missing token just means "visitor".
function authenticate({ security, authService }, { optional = false } = {}) {
  return async (req, res, next) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return optional ? next() : next(new AuthError());
    try {
      const payload = security.verifyToken(token);
      req.user = await authService.getUser(payload.sub);
      next();
    } catch (err) {
      if (optional) return next();
      next(err.name === 'TokenExpiredError' ? new AuthError('Your session expired. Please log in again.') : new AuthError());
    }
  };
}

function authorizeRole(...roles) {
  return (req, res, next) => (roles.includes(req.user.role) ? next() : next(new ForbiddenError('You are not allowed to open this.')));
}

function requireVerified(req, res, next) {
  return req.user.isVerified() ? next() : next(new ForbiddenError('Please verify your CNIC first.'));
}

module.exports = { authenticate, authorizeRole, requireVerified };
