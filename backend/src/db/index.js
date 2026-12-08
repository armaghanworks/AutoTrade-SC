'use strict';
const OracleDatabase = require('./OracleDatabase');
const SqliteDatabase = require('./SqliteDatabase');

// Builds and starts the database chosen in .env (DB_DRIVER=oracle by default).
async function createDatabase(cfg) {
  if (cfg.dbDriver === 'sqlite') return new SqliteDatabase(cfg.sqlitePath).init();
  if (!cfg.dbUser || !cfg.dbPassword || !cfg.dbConnect) {
    throw new Error('Set DB_USER, DB_PASSWORD and DB_CONNECT_STRING in .env (see .env.example).');
  }
  try {
    return await new OracleDatabase({ user: cfg.dbUser, password: cfg.dbPassword, connectString: cfg.dbConnect }).init();
  } catch (err) {
    throw new Error(`Could not connect to Oracle: ${err.message}\nCheck DB_USER, DB_PASSWORD and DB_CONNECT_STRING in .env, and that the Oracle service is running.`);
  }
}
module.exports = { createDatabase, SqliteDatabase, OracleDatabase };
