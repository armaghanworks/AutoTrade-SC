'use strict';
// The real Oracle database is not needed here: oracledb is replaced by a fake that records what the driver sends.
const calls = [];
let nextResult = { rows: [], rowsAffected: 0 };
const mockMakeConn = (id) => ({
  id,
  execute: jest.fn(async (sql, binds, options) => { calls.push({ conn: id, sql, binds, options }); return nextResult; }),
  commit: jest.fn(async () => { calls.push({ conn: id, commit: true }); }),
  rollback: jest.fn(async () => { calls.push({ conn: id, rollback: true }); }),
  close: jest.fn(async () => { calls.push({ conn: id, closed: true }); }),
});
let mockConnCounter = 0;
jest.mock('oracledb', () => ({
  OUT_FORMAT_OBJECT: 4002, BIND_OUT: 3003, NUMBER: 2010,
  createPool: jest.fn(async () => ({ getConnection: async () => mockMakeConn(++mockConnCounter), close: jest.fn() })),
}), { virtual: false });

const OracleDatabase = require('../src/db/OracleDatabase');
const BaseRepository = require('../src/repositories/BaseRepository');
const { ConflictError, DatabaseError } = require('../src/errors');

describe('Oracle driver (with a fake oracledb)', () => {
  let db;
  beforeEach(async () => { calls.length = 0; nextResult = { rows: [], rowsAffected: 0 }; db = await new OracleDatabase({ user: 'u', password: 'p', connectString: 'x' }).init(); calls.length = 0; });

  test('TC54 rows come back with lower case keys and Oracle dates become text', async () => {
    nextResult = { rows: [{ USER_ID: 7, NAME: 'Ali', CREATED_AT: new Date(2026, 10, 18, 9, 5, 3) }] };
    const rows = await db.query('SELECT * FROM Users WHERE user_id = :p_id', { p_id: 7 });
    expect(rows).toEqual([{ user_id: 7, name: 'Ali', created_at: '2026-11-18 09:05:03' }]);
  });

  test('TC55 a plain statement commits by itself and gives the connection back', async () => {
    await db.execute('UPDATE Users SET phone = :p_phone WHERE user_id = :p_id', { p_phone: '0300', p_id: 1 });
    const run = calls.find((c) => c.sql);
    expect(run.options.autoCommit).toBe(true);
    expect(calls.some((c) => c.closed)).toBe(true);
  });

  test('TC56 insert asks Oracle for the new id with RETURNING ... INTO', async () => {
    nextResult = { rows: [], rowsAffected: 1, outBinds: { p_out_id: [42] } };
    const id = await db.insert('INSERT INTO Users (name) VALUES (:p_name)', { p_name: 'A' }, 'user_id');
    expect(id).toBe(42);
    const run = calls.find((c) => c.sql);
    expect(run.sql).toBe('INSERT INTO Users (name) VALUES (:p_name) RETURNING user_id INTO :p_out_id');
    expect(run.binds.p_out_id.dir).toBe(3003);
  });

  test('TC57 undefined values are sent as NULL and maxRows is passed on', async () => {
    await db.queryOne('SELECT * FROM Users WHERE email = :p_email', { p_email: undefined });
    const run = calls.find((c) => c.sql);
    expect(run.binds.p_email).toBeNull();
    expect(run.options.maxRows).toBe(1);
  });

  test('TC58 a transaction uses one connection, does not auto-commit, then commits once', async () => {
    await db.transaction(async () => {
      await db.execute('UPDATE Offers SET status = :p_s WHERE offer_id = :p_id', { p_s: 'ACCEPTED', p_id: 1 });
      await db.execute('UPDATE Listings SET status = :p_s WHERE vehicle_id = :p_id', { p_s: 'SOLD', p_id: 2 });
    });
    const runs = calls.filter((c) => c.sql);
    expect(new Set(runs.map((c) => c.conn)).size).toBe(1);
    expect(runs.every((c) => c.options.autoCommit === false)).toBe(true);
    expect(calls.filter((c) => c.commit)).toHaveLength(1);
    expect(calls.filter((c) => c.closed)).toHaveLength(1);
  });

  test('TC59 a failing transaction is rolled back and the connection is released', async () => {
    await expect(db.transaction(async () => {
      await db.execute('UPDATE Offers SET status = :p_s WHERE offer_id = :p_id', { p_s: 'ACCEPTED', p_id: 1 });
      throw new Error('boom');
    })).rejects.toThrow('boom');
    expect(calls.some((c) => c.rollback)).toBe(true);
    expect(calls.some((c) => c.commit)).toBe(false);
    expect(calls.some((c) => c.closed)).toBe(true);
  });

  test('TC60 a transaction started inside a transaction joins it', async () => {
    await db.transaction(async () => { await db.transaction(async () => { await db.execute('DELETE FROM Offers WHERE offer_id = :p_id', { p_id: 1 }); }); });
    expect(calls.filter((c) => c.commit)).toHaveLength(1);
    expect(new Set(calls.map((c) => c.conn)).size).toBe(1);
  });

  test('TC61 Oracle rule errors become a clear conflict, other errors a safe message', async () => {
    const repo = new BaseRepository(db);
    await expect(repo._exec(async () => { throw Object.assign(new Error('ORA-00001: unique constraint violated'), { errorNum: 1 }); })).rejects.toBeInstanceOf(ConflictError);
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(repo._exec(async () => { throw Object.assign(new Error('ORA-12541: no listener'), { errorNum: 12541 }); })).rejects.toBeInstanceOf(DatabaseError);
    spy.mockRestore();
  });

  test('TC62 the current UTC time expression is the Oracle one', () => {
    expect(db.now).toBe('SYS_EXTRACT_UTC(SYSTIMESTAMP)');
  });
});
