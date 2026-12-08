'use strict';
const { load } = require('./config/env');
const { createDatabase } = require('./db');
const createApp = require('./app');

async function main() {
  const cfg = load();
  const db = await createDatabase(cfg);
  const { app, container } = createApp(cfg, { db });
  try {
    await container.lookupRepo.ensureDefaults(); // Car, Bike and the default cities
  } catch (err) {
    console.error('The database tables are missing or not reachable. Run database/01_create_tables.sql in SQL Developer first.');
    throw err;
  }
  if (await container.authService.ensureAdmin(cfg.adminEmail, cfg.adminPassword)) console.log('Admin account created from .env');

  app.listen(cfg.port, () => {
    console.log(`AutoTrade running at http://localhost:${cfg.port} (database: ${cfg.dbDriver})`);
    if (!cfg.geminiKey) console.log('GEMINI_API_KEY not set: recommendations will use the rule-based scoring.');
  });
}
main().catch((err) => { console.error(err.message); process.exit(1); });
