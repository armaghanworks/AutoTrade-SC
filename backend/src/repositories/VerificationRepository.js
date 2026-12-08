'use strict';
const BaseRepository = require('./BaseRepository');

class VerificationRepository extends BaseRepository {
  create(userId, photoPath) {
    return this._exec(() => this.db.insert('INSERT INTO VerificationRequests (user_id, photo_path) VALUES (:p_uid, :p_photo)', { p_uid: userId, p_photo: photoPath }, 'request_id'));
  }
  findById(id) { return this._exec(() => this.db.queryOne('SELECT * FROM VerificationRequests WHERE request_id = :p_id', { p_id: id })); }
  findLatestByUser(userId) {
    return this._exec(() => this.db.queryOne('SELECT * FROM VerificationRequests WHERE user_id = :p_uid ORDER BY request_id DESC', { p_uid: userId }));
  }
  findPending() {
    return this._exec(() => this.db.query(`SELECT r.request_id, r.user_id, r.submitted_at, u.name, u.email, u.cnic_last4
      FROM VerificationRequests r JOIN Users u ON u.user_id = r.user_id WHERE r.status = 'PENDING' ORDER BY r.request_id ASC`));
  }
  decide(id, { status, adminId, reason }) {
    return this._exec(() => this.db.execute(`UPDATE VerificationRequests SET status = :p_status, reviewed_by = :p_admin, reviewed_at = ${this.db.now},
      reason = :p_reason, photo_path = NULL WHERE request_id = :p_id`, { p_status: status, p_admin: adminId, p_reason: reason, p_id: id }));
  }
}
module.exports = VerificationRepository;
