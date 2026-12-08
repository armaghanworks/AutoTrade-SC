'use strict';
const { AsyncLocalStorage } = require('node:async_hooks');

// Common interface for the database drivers. Repositories only use these methods, so they never
// know which database is underneath:
//   query(sql, binds, { maxRows })  -> array of rows (keys in lower case)
//   queryOne(sql, binds)            -> first row or undefined
//   execute(sql, binds)             -> { changes }
//   insert(sql, binds, idColumn)    -> id of the new row
//   transaction(fn)                 -> runs fn in one transaction (commit, or rollback if it throws)
// SQL is written once, with named binds like :p_email, and works on Oracle and SQLite.
class Database {
  constructor() {
    this.als = new AsyncLocalStorage(); // remembers the connection of the running transaction
  }

  // Current UTC time as a SQL expression (differs per database).
  get now() { throw new Error('abstract'); }

  _conn() { return this.als.getStore() || null; }

  async query(sql, binds = {}, opts = {}) {
    const r = await this._run(this._conn(), sql, this._clean(binds), opts);
    return r.rows;
  }
  async queryOne(sql, binds = {}) {
    const rows = await this.query(sql, binds, { maxRows: 1 });
    return rows[0];
  }
  async execute(sql, binds = {}) {
    const r = await this._run(this._conn(), sql, this._clean(binds), {});
    return { changes: r.changes };
  }
  async insert(sql, binds, idColumn) {
    const r = await this._run(this._conn(), sql, this._clean(binds), { idColumn });
    return r.lastId;
  }

  // Nested calls join the transaction that is already open.
  async transaction(fn) {
    if (this._conn()) return fn();
    const conn = await this._begin();
    try {
      const result = await this.als.run(conn, fn);
      await this._commit(conn);
      return result;
    } catch (err) {
      try { await this._rollback(conn); } catch { /* keep the original error */ }
      throw err;
    } finally {
      await this._release(conn);
    }
  }

  _clean(binds) {
    const out = {};
    for (const [k, v] of Object.entries(binds)) out[k] = v === undefined ? null : v;
    return out;
  }
}
module.exports = Database;
