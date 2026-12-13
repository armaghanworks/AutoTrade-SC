-- SQLite version of the schema, used only by the automated tests and DB_DRIVER=sqlite.
-- The real schema for Oracle is database/01_create_tables.sql (keep the two in step).
CREATE TABLE IF NOT EXISTS Users (
  user_id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, phone TEXT,
  user_role TEXT NOT NULL DEFAULT 'user' CHECK (user_role IN ('user','admin')),
  verification_status TEXT NOT NULL DEFAULT 'NONE' CHECK (verification_status IN ('NONE','PENDING','VERIFIED','REJECTED')),
  cnic_hash TEXT UNIQUE, cnic_last4 TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS VerificationRequests (
  request_id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES Users(user_id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED')), photo_path TEXT,
  submitted_at TEXT NOT NULL DEFAULT (datetime('now')), reviewed_by INTEGER REFERENCES Users(user_id), reviewed_at TEXT, reason TEXT);
CREATE TABLE IF NOT EXISTS Categories (category_id INTEGER PRIMARY KEY AUTOINCREMENT, category_name TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS Locations (
  location_id INTEGER PRIMARY KEY AUTOINCREMENT, city TEXT NOT NULL, latitude REAL NOT NULL, longitude REAL NOT NULL,
  kind TEXT NOT NULL DEFAULT 'PLACE' CHECK (kind IN ('CITY','PLACE')), UNIQUE (latitude, longitude));
CREATE TABLE IF NOT EXISTS Vehicles (
  vehicle_id INTEGER PRIMARY KEY AUTOINCREMENT, owner_id INTEGER NOT NULL REFERENCES Users(user_id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES Categories(category_id), location_id INTEGER NOT NULL REFERENCES Locations(location_id),
  title TEXT NOT NULL, brand TEXT NOT NULL, model_name TEXT NOT NULL, model_year INTEGER NOT NULL CHECK (model_year BETWEEN 1980 AND 2100),
  listing_type TEXT NOT NULL DEFAULT 'SALE' CHECK (listing_type IN ('SALE','RENT')),
  price REAL, lowest_price REAL,
  rent_price_per_day REAL, rent_min_days INTEGER, rent_max_days INTEGER,
  fuel_average REAL NOT NULL CHECK (fuel_average > 0), kilometers INTEGER NOT NULL DEFAULT 0 CHECK (kilometers >= 0),
  fuel_type TEXT NOT NULL DEFAULT 'Petrol', body_type TEXT, seats INTEGER, engine_cc INTEGER, description TEXT, photo_url TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CONSTRAINT ck_veh_pricing CHECK (
    (listing_type = 'SALE' AND price IS NOT NULL AND lowest_price IS NOT NULL AND price > 0 AND lowest_price > 0 AND lowest_price <= price)
    OR (listing_type = 'RENT' AND rent_price_per_day IS NOT NULL AND rent_price_per_day > 0 AND rent_min_days >= 1 AND rent_max_days >= rent_min_days)));
CREATE TABLE IF NOT EXISTS Listings (
  listing_id INTEGER PRIMARY KEY AUTOINCREMENT, vehicle_id INTEGER NOT NULL UNIQUE REFERENCES Vehicles(vehicle_id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','ACTIVE','INACTIVE','SOLD','REJECTED')),
  post_date TEXT NOT NULL DEFAULT (datetime('now')), rejection_reason TEXT,
  deactivated_by TEXT CHECK (deactivated_by IS NULL OR deactivated_by IN ('SELLER','ADMIN')),
  reactivation_note TEXT);
CREATE TABLE IF NOT EXISTS Offers (
  offer_id INTEGER PRIMARY KEY AUTOINCREMENT, vehicle_id INTEGER NOT NULL REFERENCES Vehicles(vehicle_id) ON DELETE CASCADE,
  buyer_id INTEGER NOT NULL REFERENCES Users(user_id) ON DELETE CASCADE, amount REAL NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','ACCEPTED','REJECTED','DECLINED','REPLACED','WITHDRAWN')),
  turn TEXT NOT NULL DEFAULT 'SELLER' CHECK (turn IN ('SELLER','BUYER')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS OfferEvents (
  event_id INTEGER PRIMARY KEY AUTOINCREMENT, offer_id INTEGER NOT NULL REFERENCES Offers(offer_id) ON DELETE CASCADE,
  sender_id INTEGER NOT NULL REFERENCES Users(user_id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('OFFER','COUNTER','MESSAGE','ACCEPT','REJECT','WITHDRAW')),
  amount REAL CHECK (amount IS NULL OR amount > 0), message TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS idx_events_offer ON OfferEvents(offer_id);
CREATE TABLE IF NOT EXISTS Notifications (
  notification_id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES Users(user_id) ON DELETE CASCADE,
  notif_type TEXT NOT NULL, message TEXT NOT NULL, target_link TEXT, is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS BuyerPreferences (
  user_id INTEGER PRIMARY KEY REFERENCES Users(user_id) ON DELETE CASCADE,
  max_budget REAL CHECK (max_budget IS NULL OR max_budget >= 0),   -- purchase budget (empty until the user looks to buy)
  category_id INTEGER REFERENCES Categories(category_id), min_fuel_avg REAL NOT NULL CHECK (min_fuel_avg >= 0), location_id INTEGER REFERENCES Locations(location_id),
  goal TEXT NOT NULL DEFAULT 'BUY' CHECK (goal IN ('BUY','RENT')),
  rent_max_per_day REAL CHECK (rent_max_per_day IS NULL OR rent_max_per_day > 0), rent_from TEXT, rent_to TEXT);
CREATE INDEX IF NOT EXISTS idx_listings_status ON Listings(status);
CREATE INDEX IF NOT EXISTS idx_vehicles_search ON Vehicles(category_id, location_id, price);
CREATE INDEX IF NOT EXISTS idx_offers_vehicle ON Offers(vehicle_id, status);
CREATE INDEX IF NOT EXISTS idx_notif_user ON Notifications(user_id, is_read);

-- Rentals: one row per booking request. Dates are 'YYYY-MM-DD' text (day precision, end_date is the last rental day, inclusive).
CREATE TABLE IF NOT EXISTS Bookings (
  booking_id INTEGER PRIMARY KEY AUTOINCREMENT, vehicle_id INTEGER NOT NULL REFERENCES Vehicles(vehicle_id) ON DELETE CASCADE,
  renter_id INTEGER NOT NULL REFERENCES Users(user_id) ON DELETE CASCADE,
  start_date TEXT NOT NULL, end_date TEXT NOT NULL, days INTEGER NOT NULL CHECK (days >= 1),
  daily_rate REAL NOT NULL CHECK (daily_rate > 0), total_price REAL NOT NULL CHECK (total_price > 0),
  status TEXT NOT NULL DEFAULT 'REQUESTED' CHECK (status IN ('REQUESTED','CONFIRMED','ACTIVE','COMPLETED','DECLINED','CANCELLED','EXPIRED')),
  renter_note TEXT, owner_note TEXT, pickup_time TEXT,
  payment_status TEXT NOT NULL DEFAULT 'UNPAID' CHECK (payment_status IN ('UNPAID','PAID','REFUNDED')),
  payment_method TEXT CHECK (payment_method IS NULL OR payment_method IN ('CASH','BANK','JAZZCASH','EASYPAISA','OTHER')),
  paid_at TEXT, handed_over_at TEXT, returned_at TEXT,
  cancelled_by TEXT CHECK (cancelled_by IS NULL OR cancelled_by IN ('RENTER','OWNER','ADMIN','SYSTEM')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')), CHECK (end_date >= start_date));
CREATE INDEX IF NOT EXISTS idx_bookings_vehicle ON Bookings(vehicle_id, status);
CREATE INDEX IF NOT EXISTS idx_bookings_renter ON Bookings(renter_id, status);

-- Wishlist: private to its owner. Nothing here is ever sent to the seller or renter of the vehicle.
CREATE TABLE IF NOT EXISTS Wishlist (
  wish_id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES Users(user_id) ON DELETE CASCADE,
  vehicle_id INTEGER NOT NULL REFERENCES Vehicles(vehicle_id) ON DELETE CASCADE, note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE (user_id, vehicle_id));
CREATE INDEX IF NOT EXISTS idx_wishlist_user ON Wishlist(user_id);

-- Rental chat: messages between the owner and the renter of one booking.
CREATE TABLE IF NOT EXISTS BookingMessages (
  message_id INTEGER PRIMARY KEY AUTOINCREMENT, booking_id INTEGER NOT NULL REFERENCES Bookings(booking_id) ON DELETE CASCADE,
  sender_id INTEGER NOT NULL REFERENCES Users(user_id) ON DELETE CASCADE, body TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS idx_bmsg_booking ON BookingMessages(booking_id, message_id);

-- Phone numbers are private. A buyer / renter asks for the owner's number (only while an offer or booking is live)
-- and the owner allows or declines. share_mine = 1 means the asker also offers their own number to the owner.
CREATE TABLE IF NOT EXISTS PhoneRequests (
  request_id INTEGER PRIMARY KEY AUTOINCREMENT, vehicle_id INTEGER NOT NULL REFERENCES Vehicles(vehicle_id) ON DELETE CASCADE,
  requester_id INTEGER NOT NULL REFERENCES Users(user_id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','ALLOWED','DECLINED')),
  share_mine INTEGER NOT NULL DEFAULT 0 CHECK (share_mine IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')), decided_at TEXT, UNIQUE (vehicle_id, requester_id));
