-- AutoTrade demo data. Run as the AUTOTRADE user AFTER 01_create_tables.sql (open the file, press F5 "Run Script").
-- Plain INSERT statements: the demo accounts, all 28 demo ads and their pictures live in Oracle, and you can read or
-- change them in SQL Developer. No "npm run seed" is needed any more.
--
-- ACCOUNTS CREATED HERE (three demo accounts, all with the password  Demo1234)
--   armaghan@autotrade.pk   (Muhammad Armaghan Khan)  verified
--   roman@autotrade.pk      (Muhammad Roman)          verified
--   newuser@autotrade.pk    (New Visitor)             NOT verified: log in with it to show the CNIC verification flow
-- Every other user is created from the Register page of the site and is stored in the Users table automatically
-- (a new account starts as not verified).
-- The admin is NOT in this file: the server creates it from ADMIN_EMAIL / ADMIN_PASSWORD in .env on its first start.
--
-- PASSWORDS: the password_hash column holds a bcrypt hash, never the plain password (the login compares hashes).
--   To make a hash for a different password, run in the backend folder:
--   node -e "console.log(require('bcryptjs').hashSync('YourPassword1', 10))"
--   then: UPDATE Users SET password_hash = '<paste hash>' WHERE email = 'armaghan@autotrade.pk';  COMMIT;
--
-- PICTURES: photo_url holds the address of an image (the same way the old autotrade_v3 project stored image_url).
--   A NULL photo_url makes the site draw a car or bike illustration instead. To give an ad a picture:
--   UPDATE Vehicles SET photo_url = 'https://.../picture.jpg' WHERE vehicle_id = 1;  COMMIT;
--   (max 200 characters). Pictures uploaded from the Sell page are saved by the server and show up here as /uploads/... paths.
--
-- LOWEST PRICE: every ad has a lowest_price (about 88% of its asking price here). It is hidden from buyers: an offer below it
--   is refused with "Price is too low, not acceptable." The app also requires lowest_price to be at least 15% of the price.
--   To change one: UPDATE Vehicles SET lowest_price = 4000000 WHERE vehicle_id = 1;  COMMIT;
--
-- Demo rows use ids below 1000. New rows made by the app get ids from 1000 upwards, so the two never clash.
--
-- NOTE: the 28 ads are shared between Armaghan (14) and Roman (14). The app allows at most 5 pending or active ads
-- per user, and that limit is only checked when someone posts a NEW ad. So armaghan@ and roman@ cannot post another ad
-- until they mark some as sold or delete some. To demo posting an ad, register a new account, get it verified, and post from that.


-- Categories
INSERT INTO Categories (category_id, category_name) VALUES (1, 'Car');
INSERT INTO Categories (category_id, category_name) VALUES (2, 'Bike');

-- Locations: the 10 fixed cities (kind CITY). Places that sellers pick from the place search are added by the app with kind PLACE.
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (1, 'Islamabad', 33.6844, 73.0479, 'CITY');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (2, 'Rawalpindi', 33.5651, 73.0169, 'CITY');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (3, 'Lahore', 31.5204, 74.3587, 'CITY');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (4, 'Karachi', 24.8607, 67.0011, 'CITY');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (5, 'Peshawar', 34.0151, 71.5249, 'CITY');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (6, 'Quetta', 30.1798, 66.975, 'CITY');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (7, 'Multan', 30.1575, 71.5249, 'CITY');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (8, 'Faisalabad', 31.4504, 73.135, 'CITY');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (9, 'Sialkot', 32.4945, 74.5229, 'CITY');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (10, 'Hyderabad', 25.396, 68.3578, 'CITY');

-- Users (password for all three: Demo1234)
INSERT INTO Users (user_id, name, email, password_hash, phone, user_role, verification_status)
  VALUES (1, 'Muhammad Armaghan Khan', 'armaghan@autotrade.pk', '$2b$10$pz6zeqflixSwMomLkModWOcKDYu9xGonglMm3l22Rb02.lrgSgyni', '03123456789', 'user', 'VERIFIED');
INSERT INTO Users (user_id, name, email, password_hash, phone, user_role, verification_status)
  VALUES (2, 'Muhammad Roman', 'roman@autotrade.pk', '$2b$10$pz6zeqflixSwMomLkModWOcKDYu9xGonglMm3l22Rb02.lrgSgyni', '03219876543', 'user', 'VERIFIED');
INSERT INTO Users (user_id, name, email, password_hash, phone, user_role, verification_status)
  VALUES (3, 'New Visitor', 'newuser@autotrade.pk', '$2b$10$pz6zeqflixSwMomLkModWOcKDYu9xGonglMm3l22Rb02.lrgSgyni', '03451234567', 'user', 'NONE');

-- Vehicles (owner_id 1 = Armaghan, 2 = Roman, shared out one by one; category_id 1 = Car, 2 = Bike)
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (1, 1, 1, 2, 'Toyota Corolla Altis 2018', 'Toyota', 'Corolla Altis', 2018, 4650000, 4090000, 13, 62000, 'Petrol', 'Sedan', 5, NULL, 'First owner, original paint, full service history.', 'https://images.unsplash.com/photo-1619682817481-e994891cd1f5?w=600');
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (2, 1, 2, 2, 'Honda CD 70 2022', 'Honda', 'CD 70', 2022, 155000, 135000, 60, 9000, 'Petrol', NULL, NULL, 70, 'Daily rider, never repainted.', NULL);
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (3, 2, 1, 1, 'Suzuki Alto VXL 2019', 'Suzuki', 'Alto VXL', 2019, 1950000, 1715000, 20, 41000, 'Petrol', 'Hatchback', 4, NULL, 'Automatic, very low running cost, ideal for city use.', NULL);
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (4, 2, 2, 3, 'Honda CG 125 2021', 'Honda', 'CG 125', 2021, 270000, 240000, 45, 14000, 'Petrol', NULL, NULL, 125, 'Self start, new chain kit, first owner.', NULL);
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (5, 1, 1, 3, 'Suzuki Cultus VXL 2018', 'Suzuki', 'Cultus VXL', 2018, 2450000, 2155000, 17, 58000, 'Petrol', 'Hatchback', 5, NULL, 'Single hand used, genuine mileage, new tyres.', NULL);
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (6, 1, 2, 1, 'Yamaha YBR 125G 2020', 'Yamaha', 'YBR 125G', 2020, 330000, 290000, 42, 18000, 'Petrol', NULL, NULL, 125, 'Sporty looks, smooth engine, all papers complete.', NULL);
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (7, 2, 1, 1, 'Honda City Aspire 2020', 'Honda', 'City Aspire', 2020, 4300000, 3785000, 14, 38000, 'Petrol', 'Sedan', 5, NULL, 'Sunroof, alloy rims, maintained by the dealer.', NULL);
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (8, 2, 2, 4, 'Suzuki GS 150 2021', 'Suzuki', 'GS 150', 2021, 340000, 300000, 40, 12000, 'Petrol', NULL, NULL, 150, 'Strong engine, perfect for long rides.', NULL);
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (9, 1, 1, 3, 'Honda Civic Oriel 2017', 'Honda', 'Civic Oriel', 2017, 4600000, 4050000, 13, 71000, 'Petrol', 'Sedan', 5, NULL, 'Turbo model, touchscreen, accident free.', 'https://images.unsplash.com/photo-1761315087712-4b1bd53ce39b?w=600');
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (10, 1, 2, 2, 'Honda CB 150F 2022', 'Honda', 'CB 150F', 2022, 430000, 380000, 38, 8000, 'Petrol', NULL, NULL, 150, 'Digital meter, disc brake, like new.', NULL);
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (11, 2, 1, 4, 'Toyota Yaris ATIV X 2021', 'Toyota', 'Yaris ATIV X', 2021, 4050000, 3565000, 15, 27000, 'Petrol', 'Sedan', 5, NULL, 'Almost new, still under the dealer warranty.', NULL);
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (12, 2, 2, 7, 'United US 70 2021', 'United', 'US 70', 2021, 112000, 100000, 62, 15000, 'Petrol', NULL, NULL, 70, 'Budget friendly and reliable.', NULL);
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (13, 1, 1, 1, 'KIA Sportage Alpha 2021', 'KIA', 'Sportage Alpha', 2021, 7550000, 6645000, 11, 33000, 'Petrol', 'SUV', 5, NULL, 'Panoramic roof, leather seats, one owner.', NULL);
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (14, 1, 2, 8, 'Yamaha YB125Z-DX 2023', 'Yamaha', 'YB125Z-DX', 2023, 405000, 355000, 44, 4000, 'Petrol', NULL, NULL, 125, 'Almost new, still on the original tyres.', NULL);
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (15, 2, 1, 3, 'Hyundai Tucson AWD 2022', 'Hyundai', 'Tucson AWD', 2022, 8450000, 7435000, 10, 19000, 'Petrol', 'SUV', 5, NULL, 'All-wheel drive, fully loaded, showroom condition.', NULL);
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (16, 2, 2, 9, 'Suzuki GD 110S 2022', 'Suzuki', 'GD 110S', 2022, 305000, 270000, 48, 7000, 'Petrol', NULL, NULL, 110, 'Smooth gearbox, light and easy to handle.', NULL);
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (17, 1, 1, 7, 'Suzuki Wagon R VXL 2019', 'Suzuki', 'Wagon R VXL', 2019, 2250000, 1980000, 19, 46000, 'Petrol', 'Hatchback', 5, NULL, 'Tall seating, good ground clearance, economical.', NULL);
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (18, 1, 2, 5, 'Honda Pridor 2019', 'Honda', 'Pridor', 2019, 178000, 155000, 50, 21000, 'Petrol', NULL, NULL, 100, 'Waiting for admin approval.', NULL);
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (19, 2, 1, 8, 'Toyota Vitz 2016', 'Toyota', 'Vitz', 2016, 2400000, 2110000, 18, 69000, 'Petrol', 'Hatchback', 5, NULL, 'Imported, auction sheet available, very clean.', NULL);
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (20, 2, 2, 4, 'Yamaha YBR 125 2018', 'Yamaha', 'YBR 125', 2018, 285000, 250000, 42, 30000, 'Petrol', NULL, NULL, 125, 'Sold last week.', NULL);
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (21, 1, 1, 4, 'Suzuki Swift DLX 2020', 'Suzuki', 'Swift DLX', 2020, 3050000, 2685000, 16, 29000, 'Petrol', 'Hatchback', 5, NULL, 'Push start, rear camera, bumper to bumper original.', 'https://images.unsplash.com/photo-1663852408695-f57f4d75a536?w=600');
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (22, 2, 1, 2, 'Changan Alsvin Lumiere 2022', 'Changan', 'Alsvin Lumiere', 2022, 3900000, 3430000, 15, 22000, 'Petrol', 'Sedan', 5, NULL, 'Under warranty, leather interior, spotless.', NULL);
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (23, 1, 1, 1, 'MG HS Essence 2021', 'MG', 'HS Essence', 2021, 7200000, 6335000, 11, 36000, 'Petrol', 'Crossover', 5, NULL, 'Smart key, 360 camera, serviced on schedule.', NULL);
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (24, 2, 1, 5, 'Toyota Hilux Revo 2020', 'Toyota', 'Hilux Revo', 2020, 10200000, 8975000, 9, 54000, 'Diesel', 'Pickup', 5, NULL, 'Double cabin, genuine condition, ready for work or family.', NULL);
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (25, 1, 1, 10, 'Daihatsu Mira 2015', 'Daihatsu', 'Mira', 2015, 1750000, 1540000, 21, 74000, 'Petrol', 'Hatchback', 4, NULL, 'Small, thrifty and easy to park.', NULL);
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (26, 2, 1, 3, 'Toyota Prius 2017', 'Toyota', 'Prius', 2017, 5900000, 5190000, 22, 47000, 'Hybrid', 'Hatchback', 5, NULL, 'Hybrid battery tested, excellent fuel average.', NULL);
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (27, 1, 1, 1, 'Suzuki Cultus Auto Gear Shift 2022', 'Suzuki', 'Cultus Auto Gear Shift', 2022, 3300000, 2905000, 18, 15000, 'Petrol', 'Hatchback', 5, NULL, 'Waiting for admin approval.', NULL);
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (28, 2, 1, 3, 'Honda BR-V 2019', 'Honda', 'BR-V', 2019, 4700000, 4135000, 12, 52000, 'Petrol', 'SUV', 7, NULL, 'Seven seater, sold to the first buyer.', NULL);

-- Listings (every ad needs one row: ACTIVE ads are public, PENDING waits for the admin, SOLD is finished)
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (1, 1, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '28' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (2, 2, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '27' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (3, 3, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '26' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (4, 4, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '25' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (5, 5, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '24' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (6, 6, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '23' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (7, 7, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '22' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (8, 8, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '21' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (9, 9, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '20' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (10, 10, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '19' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (11, 11, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '18' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (12, 12, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '17' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (13, 13, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '16' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (14, 14, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '15' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (15, 15, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '14' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (16, 16, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '13' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (17, 17, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '12' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (18, 18, 'PENDING', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '11' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (19, 19, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '10' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (20, 20, 'SOLD', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '9' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (21, 21, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '8' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (22, 22, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '7' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (23, 23, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '6' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (24, 24, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '5' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (25, 25, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '4' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (26, 26, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '3' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (27, 27, 'PENDING', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '2' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (28, 28, 'SOLD', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '1' DAY);

-- Offers (each team member has made offers on the other one's ads).
-- amount is the current price in the negotiation; turn says who must answer next (SELLER or BUYER).
INSERT INTO Offers (offer_id, vehicle_id, buyer_id, amount, status, turn) VALUES (1, 1, 2, 4510000, 'OPEN', 'BUYER');
INSERT INTO Offers (offer_id, vehicle_id, buyer_id, amount, status, turn) VALUES (2, 7, 1, 3955000, 'OPEN', 'SELLER');
INSERT INTO Offers (offer_id, vehicle_id, buyer_id, amount, status, turn) VALUES (3, 9, 2, 4325000, 'OPEN', 'SELLER');

-- The conversation of each offer (OfferEvents): the first offer, and here also a counter offer from the seller
INSERT INTO OfferEvents (offer_id, sender_id, kind, amount, message) VALUES (1, 2, 'OFFER', 4325000, 'Salam, is this still available? I can pay in cash.');
INSERT INTO OfferEvents (offer_id, sender_id, kind, amount, message) VALUES (1, 1, 'COUNTER', 4510000, 'This is my best price, the car is in very good condition.');
INSERT INTO OfferEvents (offer_id, sender_id, kind, amount, message) VALUES (2, 1, 'OFFER', 3955000, NULL);
INSERT INTO OfferEvents (offer_id, sender_id, kind, amount, message) VALUES (3, 2, 'OFFER', 4325000, NULL);

-- Notifications
INSERT INTO Notifications (user_id, notif_type, message, target_link) VALUES (1, 'OFFER_RECEIVED', 'Muhammad Roman offered Rs 4,325,000 for Toyota Corolla Altis 2018.', '#/my-ads');
INSERT INTO Notifications (user_id, notif_type, message, target_link) VALUES (2, 'OFFER_COUNTER', 'Muhammad Armaghan Khan countered with Rs 4,510,000 on Toyota Corolla Altis 2018.', '#/my-offers');
INSERT INTO Notifications (user_id, notif_type, message, target_link) VALUES (2, 'OFFER_RECEIVED', 'Muhammad Armaghan Khan offered Rs 3,955,000 for Honda City Aspire 2020.', '#/my-ads');
INSERT INTO Notifications (user_id, notif_type, message, target_link) VALUES (1, 'OFFER_RECEIVED', 'Muhammad Roman offered Rs 4,325,000 for Honda Civic Oriel 2017.', '#/my-ads');

-- A saved preference so the For you page has something to work with
INSERT INTO BuyerPreferences (user_id, max_budget, category_id, min_fuel_avg, location_id) VALUES (2, 5000000, 1, 12, 1);

COMMIT;

-- Quick check: row counts
SELECT 'Users' AS tbl, COUNT(*) AS n FROM Users UNION ALL SELECT 'Vehicles', COUNT(*) FROM Vehicles UNION ALL SELECT 'Listings', COUNT(*) FROM Listings UNION ALL SELECT 'Offers', COUNT(*) FROM Offers UNION ALL SELECT 'OfferEvents', COUNT(*) FROM OfferEvents;
