'use strict';
const { AppError } = require('../errors');

// One place that turns every error into a short, clear JSON message.
// Stack traces and database details stay in the server log only (FR-ERR-1).
function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  if (res.headersSent) return next(err);
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ error: err.message, field: err.field || undefined });
  }
  if (err && err.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ error: 'Photo must be 2 MB or smaller.' });
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'The request was not valid JSON.' });
  if (err && err.name === 'MulterError') return res.status(400).json({ error: 'The photo could not be uploaded.' });
  console.error('[unexpected]', err);
  return res.status(500).json({ error: 'Something went wrong. Please try again.' });
}
module.exports = errorHandler;
