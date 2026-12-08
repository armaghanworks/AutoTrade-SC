'use strict';
const oracledb = require('oracledb');
const Database = require('./Database');

// Oracle driver (node-oracledb in Thin mode: no Oracle Client install needed).
oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;
oracledb.autoCommit = false;

const pad = (n) => String(n).padStart(2, '0');
// Oracle returns TIMESTAMP columns as JS Dates built from the stored wall-clock fields.
// The tables store UTC, so the wall-clock fields are formatted back as "YYYY-MM-DD HH:MM:SS".
const asText = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

class OracleDatabase extends Database {
  constructor({ user, password, connectString }) {
    super();
    this.cfg = { user, password, connectString };
    this.pool = null;
  }

  get now() { return 'SYS_EXTRACT_UTC(SYSTIMESTAMP)'; }

  async init() {
    this.pool = await oracledb.createPool({ ...this.cfg, poolMin: 1, poolMax: 6, poolIncrement: 1 });
    const conn = await this.pool.getConnection();
    try { await conn.execute('SELECT 1 FROM dual'); } finally { await conn.close(); }
    return this;
  }

  async close() { if (this.pool) await this.pool.close(0); }

  _row(raw) {
    const row = {};
    for (const [k, v] of Object.entries(raw)) row[k.toLowerCase()] = v instanceof Date ? asText(v) : v;
    return row;
  }

  async _run(conn, sql, binds, opts) {
    const own = !conn;
    const c = conn || (await this.pool.getConnection());
    try {
      let text = sql; const b = { ...binds };
      const options = { autoCommit: own };
      if (opts.maxRows) options.maxRows = opts.maxRows;
      if (opts.idColumn) {
        text = `${sql} RETURNING ${opts.idColumn} INTO :p_out_id`;
        b.p_out_id = { dir: oracledb.BIND_OUT, type: oracledb.NUMBER };
      }
      const res = await c.execute(text, b, options);
      return {
        rows: (res.rows || []).map((r) => this._row(r)),
        changes: res.rowsAffected || 0,
        lastId: opts.idColumn ? res.outBinds.p_out_id[0] : null,
      };
    } finally {
      if (own) await c.close();
    }
  }

  _begin() { return this.pool.getConnection(); }
  _commit(conn) { return conn.commit(); }
  _rollback(conn) { return conn.rollback(); }
  _release(conn) { return conn.close(); }
}
module.exports = OracleDatabase;
