'use strict';
const BaseRepository = require('./BaseRepository');

class OfferRepository extends BaseRepository {
  create(vehicleId, buyerId, amount) {
    return this._exec(() => this.db.insert('INSERT INTO Offers (vehicle_id, buyer_id, amount) VALUES (:p_vid, :p_buyer, :p_amount)',
      { p_vid: vehicleId, p_buyer: buyerId, p_amount: amount }, 'offer_id'));
  }
  // A counter offer: the new price, and the turn passes to the other person.
  setAmountAndTurn(id, amount, turn) {
    return this._exec(() => this.db.execute('UPDATE Offers SET amount = :p_amount, turn = :p_turn WHERE offer_id = :p_id', { p_amount: amount, p_turn: turn, p_id: id }));
  }

  // The conversation: offers, counters, messages and the final answer, oldest first.
  addEvent({ offerId, senderId, kind, amount = null, message = null }) {
    return this._exec(() => this.db.insert('INSERT INTO OfferEvents (offer_id, sender_id, kind, amount, message) VALUES (:p_offer, :p_sender, :p_kind, :p_amount, :p_message)',
      { p_offer: offerId, p_sender: senderId, p_kind: kind, p_amount: amount, p_message: message }, 'event_id'));
  }
  events(offerId) {
    return this._exec(() => this.db.query(`SELECT e.event_id, e.sender_id, e.kind, e.amount, e.message, e.created_at, u.name AS sender_name
      FROM OfferEvents e JOIN Users u ON u.user_id = e.sender_id WHERE e.offer_id = :p_offer ORDER BY e.event_id`, { p_offer: offerId }));
  }

  // Does this buyer have an open or accepted offer on the vehicle? (needed before they may ask for a phone number)
  hasLiveByBuyer(vehicleId, buyerId) {
    return this._exec(async () => (await this.db.queryOne("SELECT COUNT(*) AS n FROM Offers WHERE vehicle_id = :p_vid AND buyer_id = :p_buyer AND status IN ('OPEN', 'ACCEPTED')", { p_vid: vehicleId, p_buyer: buyerId })).n > 0);
  }
  findById(id) { return this._exec(() => this.db.queryOne('SELECT * FROM Offers WHERE offer_id = :p_id', { p_id: id })); }

  // The buyer's older open offers on this ad become REPLACED (BR-7).
  replaceOpenOffers(vehicleId, buyerId) {
    return this._exec(() => this.db.execute("UPDATE Offers SET status = 'REPLACED' WHERE vehicle_id = :p_vid AND buyer_id = :p_buyer AND status = 'OPEN'",
      { p_vid: vehicleId, p_buyer: buyerId }));
  }
  setStatus(id, status) { return this._exec(() => this.db.execute('UPDATE Offers SET status = :p_status WHERE offer_id = :p_id', { p_status: status, p_id: id })); }

  // Declines every other open offer on the ad and returns the affected buyers (BR-8).
  declineOpenExcept(vehicleId, exceptOfferId = 0) {
    return this._exec(async () => {
      const rows = await this.db.query("SELECT offer_id, buyer_id FROM Offers WHERE vehicle_id = :p_vid AND status = 'OPEN' AND offer_id <> :p_except",
        { p_vid: vehicleId, p_except: exceptOfferId });
      await this.db.execute("UPDATE Offers SET status = 'DECLINED' WHERE vehicle_id = :p_vid AND status = 'OPEN' AND offer_id <> :p_except",
        { p_vid: vehicleId, p_except: exceptOfferId });
      return rows;
    });
  }

  listByBuyer(buyerId) {
    return this._exec(() => this.db.query(`SELECT o.*, v.title, v.photo_url, v.price AS asking_price, c.category_name, li.status AS listing_status
      FROM Offers o JOIN Vehicles v ON v.vehicle_id = o.vehicle_id JOIN Categories c ON c.category_id = v.category_id
      JOIN Listings li ON li.vehicle_id = v.vehicle_id WHERE o.buyer_id = :p_buyer ORDER BY o.offer_id DESC`, { p_buyer: buyerId }));
  }
  listByVehicle(vehicleId) {
    return this._exec(() => this.db.query(`SELECT o.*, u.name AS buyer_name, u.verification_status AS buyer_status
      FROM Offers o JOIN Users u ON u.user_id = o.buyer_id WHERE o.vehicle_id = :p_vid ORDER BY o.offer_id DESC`, { p_vid: vehicleId }));
  }
}
module.exports = OfferRepository;
