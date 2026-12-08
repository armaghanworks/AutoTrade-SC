'use strict';
const fs = require('fs');
const path = require('path');
const Database = require('./Database');

// SQLite driver. Used by the automated tests (in-memory) and as an optional local mode (DB_DRIVER=sqlite).
// Oracle is the real database of the project.
class SqliteDatabase extends Database {
  constructor(file = ':memory:') {
    super();
    const Sqlite = require('better-sqlite3'); // loaded only when this driver is used
    if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
    this.db = new Sqlite(file);
    this.db.pragma('foreign_keys = ON');
    this.lock = Promise.resolve();
  }

  get now() { return "datetime('now')"; }

  async init() {
    this.db.exec(fs.readFileSync(path.join(__dirname, 'sqlite-schema.sql'), 'utf8'));
    return this;
  }
  async close() { this.db.close(); }

  async _run(conn, sql, binds, opts) {
    const stmt = this.db.prepare(sql);
    if (/^\s*(select|with)\b/i.test(sql)) {
      let rows = stmt.all(binds);
      if (opts.maxRows) rows = rows.slice(0, opts.maxRows);
      return { rows, changes: 0, lastId: null };
    }
    const r = stmt.run(binds);
    return { rows: [], changes: r.changes, lastId: opts.idColumn ? Number(r.lastInsertRowid) : null };
  }

  // One connection only, so transactions are queued one after another.
  async _begin() {
    let release;
    const gate = new Promise((res) => { release = res; });
    const previous = this.lock;
    this.lock = previous.then(() => gate);
    await previous;
    this.db.exec('BEGIN');
    return { release };
  }
  async _commit() { this.db.exec('COMMIT'); }
  async _rollback() { this.db.exec('ROLLBACK'); }
  async _release(conn) { conn.release(); }
}
module.exports = SqliteDatabase;
