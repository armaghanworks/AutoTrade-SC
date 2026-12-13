'use strict';
const BaseRepository = require('./BaseRepository');

// Every query here is filtered by user_id. A wishlist row is never read through any seller / renter query.
class WishlistRepository extends BaseRepository {
  find(userId, vehicleId) {
    return this._exec(() => this.db.queryOne('SELECT * FROM Wishlist WHERE user_id = :p_uid AND vehicle_id = :p_vid', { p_uid: userId, p_vid: vehicleId }));
  }
  count(userId) { return this._exec(async () => (await this.db.queryOne('SELECT COUNT(*) AS n FROM Wishlist WHERE user_id = :p_uid', { p_uid: userId })).n); }
  insert(userId, vehicleId, note) {
    return this._exec(() => this.db.insert('INSERT INTO Wishlist (user_id, vehicle_id, note) VALUES (:p_uid, :p_vid, :p_note)', { p_uid: userId, p_vid: vehicleId, p_note: note }, 'wish_id'));
  }
  updateNote(userId, vehicleId, note) {
    return this._exec(async () => (await this.db.execute(`UPDATE Wishlist SET note = :p_note, updated_at = ${this.db.now} WHERE user_id = :p_uid AND vehicle_id = :p_vid`,
      { p_note: note, p_uid: userId, p_vid: vehicleId })).changes === 1);
  }
  remove(userId, vehicleId) {
    return this._exec(() => this.db.execute('DELETE FROM Wishlist WHERE user_id = :p_uid AND vehicle_id = :p_vid', { p_uid: userId, p_vid: vehicleId }));
  }
  listByUser(userId) {
    return this._exec(() => this.db.query(`
      SELECT w.wish_id, w.vehicle_id, w.note, w.created_at, w.updated_at,
             v.title, v.brand, v.model_name, v.model_year, v.photo_url, v.listing_type, v.price, v.rent_price_per_day, v.body_type,
             c.category_name, l.city, li.status AS listing_status
      FROM Wishlist w
      JOIN Vehicles v ON v.vehicle_id = w.vehicle_id
      JOIN Categories c ON c.category_id = v.category_id
      JOIN Locations l ON l.location_id = v.location_id
      JOIN Listings li ON li.vehicle_id = v.vehicle_id
      WHERE w.user_id = :p_uid ORDER BY w.wish_id DESC`, { p_uid: userId }));
  }
}
module.exports = WishlistRepository;
