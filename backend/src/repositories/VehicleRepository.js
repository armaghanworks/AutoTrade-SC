'use strict';
const BaseRepository = require('./BaseRepository');

const SELECT = `
  SELECT v.*, c.category_name, l.city, l.latitude, l.longitude,
         li.status AS listing_status, li.rejection_reason, li.deactivated_by, li.reactivation_note, li.post_date,
         u.name AS seller_name, u.verification_status AS seller_status, u.phone AS seller_phone
  FROM Vehicles v
  JOIN Categories c ON c.category_id = v.category_id
  JOIN Locations l ON l.location_id = v.location_id
  JOIN Listings li ON li.vehicle_id = v.vehicle_id
  JOIN Users u ON u.user_id = v.owner_id`;

// Turns a row object into named binds (p_ prefix keeps the names clear of Oracle keywords).
const binds = (row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [`p_${k}`, v]));

class VehicleRepository extends BaseRepository {
  // Creates the vehicle and its PENDING listing together (BR-1).
  create(row) {
    return this.transaction(async () => {
      const id = await this.db.insert(`INSERT INTO Vehicles
        (owner_id, category_id, location_id, title, brand, model_name, model_year, listing_type, price, lowest_price, rent_price_per_day, rent_min_days, rent_max_days, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
        VALUES (:p_owner_id, :p_category_id, :p_location_id, :p_title, :p_brand, :p_model_name, :p_model_year, :p_listing_type, :p_price, :p_lowest_price, :p_rent_price_per_day, :p_rent_min_days, :p_rent_max_days, :p_fuel_average, :p_kilometers, :p_fuel_type, :p_body_type, :p_seats, :p_engine_cc, :p_description, :p_photo_url)`,
      binds(row), 'vehicle_id');
      await this.db.execute("INSERT INTO Listings (vehicle_id, status) VALUES (:p_vid, 'PENDING')", { p_vid: id });
      return id;
    });
  }

  update(id, row) {
    return this._exec(() => this.db.execute(`UPDATE Vehicles SET category_id = :p_category_id, location_id = :p_location_id, title = :p_title, brand = :p_brand,
      model_name = :p_model_name, model_year = :p_model_year, price = :p_price, lowest_price = :p_lowest_price,
      rent_price_per_day = :p_rent_price_per_day, rent_min_days = :p_rent_min_days, rent_max_days = :p_rent_max_days, fuel_average = :p_fuel_average, kilometers = :p_kilometers, fuel_type = :p_fuel_type,
      body_type = :p_body_type, seats = :p_seats, engine_cc = :p_engine_cc, description = :p_description, photo_url = :p_photo_url WHERE vehicle_id = :p_id`,
    { ...binds({ category_id: row.category_id, location_id: row.location_id, title: row.title, brand: row.brand, model_name: row.model_name, model_year: row.model_year,
      price: row.price, lowest_price: row.lowest_price, rent_price_per_day: row.rent_price_per_day, rent_min_days: row.rent_min_days, rent_max_days: row.rent_max_days, fuel_average: row.fuel_average, kilometers: row.kilometers, fuel_type: row.fuel_type, body_type: row.body_type, seats: row.seats,
      engine_cc: row.engine_cc, description: row.description, photo_url: row.photo_url }), p_id: id }));
  }

  delete(id) { return this._exec(() => this.db.execute('DELETE FROM Vehicles WHERE vehicle_id = :p_id', { p_id: id })); }

  findRowById(id) { return this._exec(() => this.db.queryOne(`${SELECT} WHERE v.vehicle_id = :p_id`, { p_id: id })); }

  setStatus(id, status, reason = null, { deactivatedBy = null, reactivationNote = null } = {}) {
    return this._exec(() => this.db.execute(
      'UPDATE Listings SET status = :p_status, rejection_reason = :p_reason, deactivated_by = :p_deact_by, reactivation_note = :p_react_note WHERE vehicle_id = :p_id',
      { p_status: status, p_reason: reason, p_deact_by: deactivatedBy, p_react_note: reactivationNote, p_id: id }
    ));
  }

  setReactivationNote(id, note) {
    return this._exec(() => this.db.execute(
      'UPDATE Listings SET reactivation_note = :p_note WHERE vehicle_id = :p_id',
      { p_note: note, p_id: id }
    ));
  }

  countOpenByOwner(ownerId) {
    return this._exec(async () => (await this.db.queryOne(`SELECT COUNT(*) AS n FROM Listings li JOIN Vehicles v ON v.vehicle_id = li.vehicle_id
      WHERE v.owner_id = :p_owner AND li.status IN ('PENDING', 'ACTIVE')`, { p_owner: ownerId })).n);
  }

  findByOwner(ownerId) { return this._exec(() => this.db.query(`${SELECT} WHERE v.owner_id = :p_owner ORDER BY v.vehicle_id DESC`, { p_owner: ownerId })); }
  findByStatus(status) { return this._exec(() => this.db.query(`${SELECT} WHERE li.status = :p_status ORDER BY v.vehicle_id ASC`, { p_status: status })); }

  // Public listing: only ACTIVE ads (FR-SRCH-1). Filters are combined with AND.
  // listingType: 'SALE', 'RENT' or 'ALL' (default). For rentals the price filters and price sort use the price PER DAY.
  search({ categoryId, locationId, minPrice, maxPrice, q, sort, verifiedOnly, listingType = 'ALL', brand, minYear, maxYear } = {}) {
    const where = ["li.status = 'ACTIVE'"];
    const b = {};
    const priceCol = listingType === 'RENT' ? 'v.rent_price_per_day' : 'v.price';
    if (listingType === 'SALE' || listingType === 'RENT') { where.push('v.listing_type = :p_ltype'); b.p_ltype = listingType; }
    if (categoryId) { where.push('v.category_id = :p_cat'); b.p_cat = categoryId; }
    if (locationId) { where.push('v.location_id = :p_loc'); b.p_loc = locationId; }
    if (minPrice != null) { where.push(`${priceCol} >= :p_min`); b.p_min = minPrice; }
    if (maxPrice != null) { where.push(`${priceCol} <= :p_max`); b.p_max = maxPrice; }
    if (verifiedOnly) where.push("u.verification_status = 'VERIFIED'");
    if (brand) { where.push('UPPER(v.brand) = :p_brand'); b.p_brand = brand.toUpperCase(); }
    if (minYear != null) { where.push('v.model_year >= :p_ymin'); b.p_ymin = minYear; }
    if (maxYear != null) { where.push('v.model_year <= :p_ymax'); b.p_ymax = maxYear; }
    if (q) {
      where.push('(UPPER(v.title) LIKE :p_q1 OR UPPER(v.brand) LIKE :p_q2 OR UPPER(v.model_name) LIKE :p_q3)');
      const like = `%${q.toUpperCase()}%`; b.p_q1 = like; b.p_q2 = like; b.p_q3 = like;
    }
    // In a mixed list rentals have no sale price; the CASE keeps them last in both Oracle and SQLite.
    const nullsLast = listingType === 'ALL' ? 'CASE WHEN v.price IS NULL THEN 1 ELSE 0 END, ' : '';
    const order = { price_asc: `${nullsLast}${priceCol} ASC`, price_desc: `${nullsLast}${priceCol} DESC`, newest: 'v.vehicle_id DESC' }[sort] || 'v.vehicle_id DESC';
    return this._exec(() => this.db.query(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY ${order}`, b));
  }

  // Rental candidates for the assistant: live rentals up to a little over the daily budget (the service filters by dates)
  shortlistRentals({ maxPerDay, categoryId, excludeOwnerId }) {
    const where = ["li.status = 'ACTIVE'", "v.listing_type = 'RENT'", 'v.rent_price_per_day <= :p_rate', 'v.owner_id <> :p_owner'];
    const b = { p_rate: maxPerDay * 1.1, p_owner: excludeOwnerId };
    if (categoryId) { where.push('v.category_id = :p_cat'); b.p_cat = categoryId; }
    return this._exec(() => this.db.query(`${SELECT} WHERE ${where.join(' AND ')}`, b));
  }

  // Candidate ads for recommendations: ACTIVE, not owned by the buyer, up to 10% over budget.
  shortlistCandidates({ maxBudget, categoryId, excludeOwnerId }) {
    const where = ["li.status = 'ACTIVE'", "v.listing_type = 'SALE'", 'v.price <= :p_budget', 'v.owner_id <> :p_owner'];
    const b = { p_budget: maxBudget * 1.1, p_owner: excludeOwnerId };
    if (categoryId) { where.push('v.category_id = :p_cat'); b.p_cat = categoryId; }
    return this._exec(() => this.db.query(`${SELECT} WHERE ${where.join(' AND ')}`, b));
  }

  findActiveByIds(ids) {
    if (!ids.length) return Promise.resolve([]);
    const b = {}; const marks = ids.map((id, i) => { b[`p_id${i}`] = id; return `:p_id${i}`; });
    return this._exec(() => this.db.query(`${SELECT} WHERE li.status = 'ACTIVE' AND v.vehicle_id IN (${marks.join(', ')})`, b));
  }

  stats() {
    return this._exec(async () => {
      const one = async (sql) => (await this.db.queryOne(sql)).n;
      return {
        activeAds: await one("SELECT COUNT(*) AS n FROM Listings WHERE status = 'ACTIVE'"),
        pendingAds: await one("SELECT COUNT(*) AS n FROM Listings WHERE status = 'PENDING'"),
        soldAds: await one("SELECT COUNT(*) AS n FROM Listings WHERE status = 'SOLD'"),
        verifiedUsers: await one("SELECT COUNT(*) AS n FROM Users WHERE verification_status = 'VERIFIED' AND user_role = 'user'"),
        pendingVerifications: await one("SELECT COUNT(*) AS n FROM VerificationRequests WHERE status = 'PENDING'"),
        openOffers: await one("SELECT COUNT(*) AS n FROM Offers WHERE status = 'OPEN'"),
        activeRentals: await one("SELECT COUNT(*) AS n FROM Listings li JOIN Vehicles v ON v.vehicle_id = li.vehicle_id WHERE li.status = 'ACTIVE' AND v.listing_type = 'RENT'"),
      };
    });
  }
}
module.exports = VehicleRepository;