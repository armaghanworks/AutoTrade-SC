'use strict';
const BaseRepository = require('./BaseRepository');

const SELECT = `
  SELECT pr.*, v.owner_id, v.title, v.listing_type, u.name AS requester_name
  FROM PhoneRequests pr
  JOIN Vehicles v ON v.vehicle_id = pr.vehicle_id
  JOIN Users u ON u.user_id = pr.requester_id`;

class PhoneRequestRepository extends BaseRepository {
  find(vehicleId, requesterId) {
    return this._exec(() => this.db.queryOne(`${SELECT} WHERE pr.vehicle_id = :p_vid AND pr.requester_id = :p_uid`, { p_vid: vehicleId, p_uid: requesterId }));
  }
  findById(id) { return this._exec(() => this.db.queryOne(`${SELECT} WHERE pr.request_id = :p_id`, { p_id: id })); }
  listByVehicle(vehicleId) { return this._exec(() => this.db.query(`${SELECT} WHERE pr.vehicle_id = :p_vid`, { p_vid: vehicleId })); }
  listByRequester(userId) { return this._exec(() => this.db.query(`${SELECT} WHERE pr.requester_id = :p_uid`, { p_uid: userId })); }

  insert(vehicleId, requesterId, shareMine) {
    return this._exec(() => this.db.insert('INSERT INTO PhoneRequests (vehicle_id, requester_id, share_mine) VALUES (:p_vid, :p_uid, :p_share)',
      { p_vid: vehicleId, p_uid: requesterId, p_share: shareMine ? 1 : 0 }, 'request_id'));
  }
  setStatus(id, status) {
    return this._exec(async () => (await this.db.execute(`UPDATE PhoneRequests SET status = :p_status, decided_at = ${this.db.now} WHERE request_id = :p_id`, { p_status: status, p_id: id })).changes === 1);
  }
}
module.exports = PhoneRequestRepository;
