'use strict';
const BaseRepository = require('./BaseRepository');

class UserRepository extends BaseRepository {
  findByEmail(email) { return this._exec(() => this.db.queryOne('SELECT * FROM Users WHERE email = :p_email', { p_email: email })); }
  findById(id) { return this._exec(() => this.db.queryOne('SELECT * FROM Users WHERE user_id = :p_id', { p_id: id })); }
  findByCnicHash(hash) { return this._exec(() => this.db.queryOne('SELECT * FROM Users WHERE cnic_hash = :p_hash', { p_hash: hash })); }
  adminIds() {
    return this._exec(async () => (await this.db.query("SELECT user_id FROM Users WHERE user_role = 'admin'")).map((r) => r.user_id));
  }
  hasAdmin() {
    return this._exec(async () => (await this.db.queryOne("SELECT COUNT(*) AS n FROM Users WHERE user_role = 'admin'")).n > 0);
  }

  create({ name, email, passwordHash, phone, role = 'user', verificationStatus = 'NONE' }) {
    return this._exec(() => this.db.insert(
      'INSERT INTO Users (name, email, password_hash, phone, user_role, verification_status) VALUES (:p_name, :p_email, :p_hash, :p_phone, :p_role, :p_vs)',
      { p_name: name, p_email: email, p_hash: passwordHash, p_phone: phone, p_role: role, p_vs: verificationStatus }, 'user_id'));
  }

  setVerification(userId, { status, cnicHash = null, last4 = null }) {
    return this._exec(() => this.db.execute(
      'UPDATE Users SET verification_status = :p_status, cnic_hash = :p_hash, cnic_last4 = :p_last4 WHERE user_id = :p_id',
      { p_status: status, p_hash: cnicHash, p_last4: last4, p_id: userId }));
  }
  setVerificationStatusOnly(userId, status) {
    return this._exec(() => this.db.execute('UPDATE Users SET verification_status = :p_status WHERE user_id = :p_id', { p_status: status, p_id: userId }));
  }
}
module.exports = UserRepository;
