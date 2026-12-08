'use strict';
const { AppError, ConflictError, DatabaseError } = require('../errors');

// Oracle error numbers for rule violations: unique (1), check (2290), parent missing (2291), child exists (2292).
const ORACLE_RULE_ERRORS = new Set([1, 2290, 2291, 2292]);

// Every repository extends this. It turns raw database failures into safe errors,
// so technical details are logged on the server but never shown to the user.
class BaseRepository {
  constructor(db) { this.db = db; }

  async _exec(fn) {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof AppError) throw err;
      const broken = (typeof err.code === 'string' && err.code.startsWith('SQLITE_CONSTRAINT')) || ORACLE_RULE_ERRORS.has(err.errorNum);
      if (broken) {
        console.error('[db rule]', err.message);
        throw new ConflictError('That value is already in use or breaks a rule.');
      }
      console.error('[db error]', err);
      throw new DatabaseError();
    }
  }

  // Runs several statements as one unit: all succeed or all roll back.
  transaction(fn) { return this._exec(() => this.db.transaction(fn)); }
}
module.exports = BaseRepository;
