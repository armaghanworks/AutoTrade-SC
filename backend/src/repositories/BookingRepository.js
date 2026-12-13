'use strict';
const BaseRepository = require('./BaseRepository');

const SELECT = `
  SELECT b.*, v.title, v.photo_url, v.owner_id, v.brand, v.model_name, c.category_name, l.city,
         li.status AS listing_status,
         ou.name AS owner_name, ou.phone AS owner_phone,
         ru.name AS renter_name, ru.phone AS renter_phone, ru.verification_status AS renter_status
  FROM Bookings b
  JOIN Vehicles v ON v.vehicle_id = b.vehicle_id
  JOIN Categories c ON c.category_id = v.category_id
  JOIN Locations l ON l.location_id = v.location_id
  JOIN Listings li ON li.vehicle_id = v.vehicle_id
  JOIN Users ou ON ou.user_id = v.owner_id
  JOIN Users ru ON ru.user_id = b.renter_id`;

// Only these columns may be changed by transition(); names are fixed here, never taken from a request.
const SETTABLE = ['owner_note', 'pickup_time', 'payment_status', 'payment_method', 'cancelled_by'];
const STAMPS = ['paid_at', 'handed_over_at', 'returned_at'];

class BookingRepository extends BaseRepository {
  create(b) {
    return this._exec(() => this.db.insert(`INSERT INTO Bookings (vehicle_id, renter_id, start_date, end_date, days, daily_rate, total_price, renter_note)
      VALUES (:p_vid, :p_renter, :p_start, :p_end, :p_days, :p_rate, :p_total, :p_note)`,
    { p_vid: b.vehicleId, p_renter: b.renterId, p_start: b.startDate, p_end: b.endDate, p_days: b.days, p_rate: b.dailyRate, p_total: b.totalPrice, p_note: b.renterNote }, 'booking_id'));
  }

  findById(id) { return this._exec(() => this.db.queryOne(`${SELECT} WHERE b.booking_id = :p_id`, { p_id: id })); }
  listByRenter(renterId) { return this._exec(() => this.db.query(`${SELECT} WHERE b.renter_id = :p_id ORDER BY b.booking_id DESC`, { p_id: renterId })); }
  listByVehicle(vehicleId) { return this._exec(() => this.db.query(`${SELECT} WHERE b.vehicle_id = :p_id ORDER BY b.start_date DESC, b.booking_id DESC`, { p_id: vehicleId })); }
  listOpenRequests(vehicleId) { return this._exec(() => this.db.query(`${SELECT} WHERE b.vehicle_id = :p_id AND b.status = 'REQUESTED'`, { p_id: vehicleId })); }
  listLiveForVehicle(vehicleId) { return this._exec(() => this.db.query(`${SELECT} WHERE b.vehicle_id = :p_id AND b.status IN ('REQUESTED', 'CONFIRMED', 'ACTIVE')`, { p_id: vehicleId })); }

  // Public availability: the bookings that keep a vehicle busy (dates and status only, no people).
  blockingForVehicle(vehicleId) {
    return this._exec(() => this.db.query("SELECT vehicle_id, start_date, end_date, status FROM Bookings WHERE vehicle_id = :p_id AND status IN ('CONFIRMED', 'ACTIVE')", { p_id: vehicleId }));
  }
  // Every busy booking from today on (plus vehicles still out), used to decorate a whole search result in one query.
  blockingAll(today) {
    return this._exec(() => this.db.query("SELECT vehicle_id, start_date, end_date, status FROM Bookings WHERE status = 'ACTIVE' OR (status = 'CONFIRMED' AND end_date >= :p_today)", { p_today: today }));
  }

  countOpenRequestsByRenter(renterId) {
    return this._exec(async () => (await this.db.queryOne("SELECT COUNT(*) AS n FROM Bookings WHERE renter_id = :p_id AND status = 'REQUESTED'", { p_id: renterId })).n);
  }
  // A waiting, confirmed or running booking of this renter on the vehicle
  hasLiveByRenter(vehicleId, renterId) {
    return this._exec(async () => (await this.db.queryOne("SELECT COUNT(*) AS n FROM Bookings WHERE vehicle_id = :p_vid AND renter_id = :p_uid AND status IN ('REQUESTED', 'CONFIRMED', 'ACTIVE')", { p_vid: vehicleId, p_uid: renterId })).n > 0);
  }

  // ----- chat of one booking
  addMessage(bookingId, senderId, body) {
    return this._exec(() => this.db.insert('INSERT INTO BookingMessages (booking_id, sender_id, body) VALUES (:p_bid, :p_sender, :p_body)', { p_bid: bookingId, p_sender: senderId, p_body: body }, 'message_id'));
  }
  messages(bookingId) {
    return this._exec(() => this.db.query(`SELECT m.message_id, m.sender_id, m.body, m.created_at, u.name AS sender_name
      FROM BookingMessages m JOIN Users u ON u.user_id = m.sender_id WHERE m.booking_id = :p_bid ORDER BY m.message_id`, { p_bid: bookingId }));
  }

  hasActive(vehicleId, exceptId = 0) {
    return this._exec(async () => (await this.db.queryOne("SELECT COUNT(*) AS n FROM Bookings WHERE vehicle_id = :p_vid AND status = 'ACTIVE' AND booking_id <> :p_ex", { p_vid: vehicleId, p_ex: exceptId })).n > 0);
  }

  // Takes a row lock on the vehicle so two owners' clicks (or a request and an accept) on the same vehicle run one after the other.
  // On SQLite the single connection already does this, so the statement is harmless there.
  lockVehicle(vehicleId) { return this._exec(() => this.db.execute('UPDATE Vehicles SET title = title WHERE vehicle_id = :p_id', { p_id: vehicleId })); }

  // Moves a booking to a new status ONLY if it is still in one of the expected statuses. Returns true if it moved.
  // This is what stops a double click or two people acting at once from applying the same step twice.
  transition(id, { from, to, set = {}, stamp = null, paymentIs = null }) {
    return this._exec(async () => {
      const binds = { p_id: id, p_to: to };
      const sets = ['status = :p_to'];
      for (const [col, val] of Object.entries(set)) {
        if (!SETTABLE.includes(col)) throw new Error(`column not allowed: ${col}`);
        sets.push(`${col} = :p_${col}`); binds[`p_${col}`] = val;
      }
      if (stamp) { if (!STAMPS.includes(stamp)) throw new Error('stamp not allowed'); sets.push(`${stamp} = ${this.db.now}`); }
      const marks = from.map((s, i) => { binds[`p_from${i}`] = s; return `:p_from${i}`; });
      let where = `booking_id = :p_id AND status IN (${marks.join(', ')})`;
      if (paymentIs) { where += ' AND payment_status = :p_paycheck'; binds.p_paycheck = paymentIs; }
      const { changes } = await this.db.execute(`UPDATE Bookings SET ${sets.join(', ')} WHERE ${where}`, binds);
      return changes === 1;
    });
  }

  // Requests nobody answered before their start day, and confirmed bookings whose renter never collected the vehicle.
  // Returns the bookings that were really expired by this call (so each person is told once).
  expireStale(today) {
    return this._exec(async () => {
      const stale = [
        ...(await this.db.query(`${SELECT} WHERE b.status = 'REQUESTED' AND b.start_date < :p_today`, { p_today: today })),
        ...(await this.db.query(`${SELECT} WHERE b.status = 'CONFIRMED' AND b.end_date < :p_today`, { p_today: today })),
      ];
      const expired = [];
      for (const b of stale) {
        const set = { cancelled_by: 'SYSTEM' };
        if (b.payment_status === 'PAID') set.payment_status = 'REFUNDED'; // the owner still holds the money and must give it back
        if (await this.transition(b.booking_id, { from: [b.status], to: 'EXPIRED', set })) expired.push(b);
      }
      return expired;
    });
  }
}
module.exports = BookingRepository;
