-- AutoTrade demo data. Run as the AUTOTRADE user AFTER 01_create_tables.sql (open the file, press F5 "Run Script").
-- Plain INSERT statements: the demo accounts, all 18 demo ads and their pictures live in Oracle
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

-- PICTURES: photo_url holds the address of an image (external URLs for demo ads, or /uploads/vehicles/... for local uploads).
--   A NULL photo_url makes the site draw a car or bike illustration instead. To give an ad a picture:
--   UPDATE Vehicles SET photo_url = 'https://.../picture.jpg' WHERE vehicle_id = 1;  COMMIT;
--   (max 200 characters). Pictures uploaded from the Sell page by real users are saved in backend/uploads/vehicles/
--   and stored here as /uploads/vehicles/... paths automatically.
--
-- LOWEST PRICE: every ad has a lowest_price. It is hidden from buyers: an offer below it
--   is refused with "Price is too low, not acceptable." The app also requires lowest_price to be at least 85% of the price.
--   To change one: UPDATE Vehicles SET lowest_price = 4000000 WHERE vehicle_id = 1;  COMMIT;
--
-- Demo rows use ids below 1000. New rows made by the app get ids from 1000 upwards, so the two never clash.
--
-- NOTE: the 18 demo ads are split between Armaghan (10: 7 active, 2 sold, 1 pending) and Roman (8: 5 active, 1 sold, 2 pending),
-- ordered with Islamabad places first (1-9) followed by other cities (10-18). The app allows up to 10 pending or active ads
-- per user, so both demo accounts can still post new ads right away.


-- Categories
INSERT INTO Categories (category_id, category_name) VALUES (1, 'Car');
INSERT INTO Categories (category_id, category_name) VALUES (2, 'Bike');

-- Locations: the 10 fixed cities (kind CITY, Islamabad first) + neighborhood/sector places (kind PLACE, Islamabad places first).
-- Additional places that real sellers pick from the place search are added by the app with kind PLACE.
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (1, 'Islamabad', 33.684400, 73.047900, 'CITY');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (2, 'Rawalpindi', 33.565100, 73.016900, 'CITY');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (3, 'Lahore', 31.520400, 74.358700, 'CITY');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (4, 'Karachi', 24.860700, 67.001100, 'CITY');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (5, 'Peshawar', 34.015100, 71.524900, 'CITY');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (6, 'Quetta', 30.179800, 66.975000, 'CITY');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (7, 'Multan', 30.157500, 71.524900, 'CITY');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (8, 'Faisalabad', 31.450400, 73.135000, 'CITY');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (9, 'Sialkot', 32.494500, 74.522900, 'CITY');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (10, 'Hyderabad', 25.396000, 68.357800, 'CITY');

INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (11, 'F-8 Markaz, Islamabad', 33.720000, 73.078000, 'PLACE');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (12, 'H-8, Islamabad', 33.677000, 73.038000, 'PLACE');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (13, 'I-8, Islamabad', 33.660000, 73.025000, 'PLACE');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (14, 'F-10 Markaz, Islamabad', 33.691500, 73.011500, 'PLACE');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (15, 'Bahria Town Phase 7, Rawalpindi', 33.524500, 73.095500, 'PLACE');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (16, 'Satellite Town, Rawalpindi', 33.636500, 73.071500, 'PLACE');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (17, 'Gulberg III, Lahore', 31.530000, 74.343500, 'PLACE');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (18, 'Model Town, Lahore', 31.583000, 74.344000, 'PLACE');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (19, 'DHA Phase 5, Lahore', 31.467500, 74.405500, 'PLACE');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (20, 'Johar Town, Lahore', 31.469700, 74.272800, 'PLACE');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (21, 'Gulshan-e-Iqbal, Karachi', 24.943000, 67.116000, 'PLACE');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (22, 'DHA Phase 5, Karachi', 24.823000, 67.063000, 'PLACE');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (23, 'Nazimabad, Karachi', 24.920800, 67.033500, 'PLACE');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (24, 'Bahria Town, Karachi', 24.850000, 67.130000, 'PLACE');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (25, 'University Town, Peshawar', 33.998500, 71.484500, 'PLACE');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (26, 'Jinnah Town, Quetta', 30.193500, 66.996500, 'PLACE');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (27, 'Cantt, Multan', 30.197500, 71.442500, 'PLACE');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (28, 'Peoples Colony, Faisalabad', 31.412500, 73.112500, 'PLACE');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (29, 'Cantt, Sialkot', 32.512500, 74.548500, 'PLACE');
INSERT INTO Locations (location_id, city, latitude, longitude, kind) VALUES (30, 'Latifabad, Hyderabad', 25.367500, 68.348500, 'PLACE');

-- Users (password for all three: Demo1234)
INSERT INTO Users (user_id, name, email, password_hash, phone, user_role, verification_status)
  VALUES (1, 'Muhammad Armaghan Khan', 'armaghan@autotrade.pk', '$2b$10$pz6zeqflixSwMomLkModWOcKDYu9xGonglMm3l22Rb02.lrgSgyni', '03123456789', 'user', 'VERIFIED');
INSERT INTO Users (user_id, name, email, password_hash, phone, user_role, verification_status)
  VALUES (2, 'Muhammad Roman', 'roman@autotrade.pk', '$2b$10$pz6zeqflixSwMomLkModWOcKDYu9xGonglMm3l22Rb02.lrgSgyni', '03219876543', 'user', 'VERIFIED');
INSERT INTO Users (user_id, name, email, password_hash, phone, user_role, verification_status)
  VALUES (3, 'New Visitor', 'newuser@autotrade.pk', '$2b$10$pz6zeqflixSwMomLkModWOcKDYu9xGonglMm3l22Rb02.lrgSgyni', '03451234567', 'user', 'NONE');

-- Vehicles (18 total: 10 for owner_id 1 = Armaghan, 8 for owner_id 2 = Roman; Islamabad places 1-9 first, then other cities 10-18)
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (1, 1, 1, 11, 'Toyota Corolla Altis 2018', 'Toyota', 'Corolla Altis', 2018, 4650000, 4090000, 13, 62000, 'Petrol', 'Sedan', 5, NULL, 'First owner, original paint, full service history.', 'https://www.car4sure.com/upload/car_post/0a03ef65a8666a4515b10695b47e5653.JPG?w=600');
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (2, 2, 1, 13, 'Honda City Aspire 2020', 'Honda', 'City Aspire', 2020, 4300000, 3785000, 14, 38000, 'Petrol', 'Sedan', 5, NULL, 'Sunroof, alloy rims, maintained by the dealer.', 'https://i.ytimg.com/vi/SQaATkgx6Tw/maxresdefault.jpg?w=600');
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (3, 1, 2, 12, 'Yamaha YBR 125 2020', 'Yamaha', 'YBR 125G', 2020, 330000, 290000, 42, 18000, 'Petrol', NULL, NULL, 125, 'Sporty looks, smooth engine, all papers complete.', 'https://i.ytimg.com/vi/OYD389CTOss/maxresdefault.jpg?w=600');
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (4, 2, 1, 11, 'Suzuki Alto VXL 2019', 'Suzuki', 'Alto VXL', 2019, 1950000, 1715000, 20, 41000, 'Petrol', 'Hatchback', 4, NULL, 'Automatic, very low running cost, ideal for city use.', 'https://sigmamotors.pk/wp-content/uploads/2026/04/WhatsApp-Image-2026-04-29-at-1.54.55-PM.jpeg?w=600');
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (5, 1, 1, 14, 'KIA Sportage Alpha 2021', 'KIA', 'Sportage Alpha', 2021, 7550000, 6645000, 11, 33000, 'Petrol', 'SUV', 5, NULL, 'Panoramic roof, leather seats, one owner.', 'https://prod.pictures.autoscout24.net/listing-images/5c1b9524-b6be-47ac-83eb-a0b5af4c072f_42f6c4f6-f3c8-4ff7-9ddb-1763e8b89c21.jpg/1920x1080.webp?w=600');
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (6, 2, 1, 14, 'Toyota Yaris ATIV X 2021', 'Toyota', 'Yaris ATIV X', 2021, 4050000, 3565000, 15, 27000, 'Petrol', 'Sedan', 5, NULL, 'Almost new, still under the dealer warranty.', 'https://images.unsplash.com/photo-1619682817481-e994891cd1f5?w=600');
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (7, 1, 1, 11, 'MG HS Essence 2021', 'MG', 'HS Essence', 2021, 7200000, 6335000, 11, 36000, 'Petrol', 'Crossover', 5, NULL, 'Smart key, 360 camera, serviced on schedule.', 'https://images10.gaadi.com/usedcar_image/5654627/original/processed_dc4e132ec74dd075bdaf7f6bbdb288df.jpg?w=600');
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (8, 2, 2, 13, 'Suzuki GD 110S 2022', 'Suzuki', 'GD 110S', 2022, 305000, 270000, 48, 7000, 'Petrol', NULL, NULL, 110, 'Waiting for admin approval.', 'https://cache1.pakwheels.com/ad_pictures/1365/suzuki-gd-110s-2022-136519104.webp?w=600');
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (9, 1, 1, 12, 'Suzuki Cultus Auto Gear Shift 2022', 'Suzuki', 'Cultus Auto Gear Shift', 2022, 3300000, 2905000, 18, 15000, 'Petrol', 'Hatchback', 5, NULL, 'Waiting for admin approval.', 'https://cache2.pakwheels.com/ad_pictures/1145/suzuki-cultus-auto-gear-shift-vxl-2022-114590510.webp?w=600');
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (10, 1, 1, 19, 'Honda Civic Oriel 2017', 'Honda', 'Civic Oriel', 2017, 4600000, 4050000, 13, 71000, 'Petrol', 'Sedan', 5, NULL, 'Turbo model, touchscreen, accident free.', 'https://brabantcustom.nl/wp-content/uploads/2022/02/Airlift-Performance-airride-Honda-Civic-10th.jpg?w=600');
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (11, 2, 2, 17, 'Honda CG 125 2021', 'Honda', 'CG 125', 2021, 270000, 240000, 45, 14000, 'Petrol', NULL, NULL, 125, 'Self start, new chain kit, first owner.', 'https://i.ytimg.com/vi/34eg1omFDP8/maxresdefault.jpg?sqp=-oaymwEmCIAKENAF8quKqQMa8AEB-AH-CYAC0AWKAgwIABABGGUgZShlMA8=&rs=AOn4CLCEl56hdzb_z48FnFNzhrpzBjrwPA?w=600');
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (12, 1, 2, 15, 'Honda CB 150F 2022', 'Honda', 'CB 150F', 2022, 430000, 380000, 38, 8000, 'Petrol', NULL, NULL, 150, 'Digital meter, disc brake, like new.', 'https://i.ytimg.com/vi/EHyhDtz95sA/oar2.jpg?sqp=-oaymwEkCJUDENAFSFqQAgHyq4qpAxMIARUAAAAAJQAAyEI9AICiQ3gB&rs=AOn4CLDofVlap-U98S5KwjIx1uXrIx-R1A?w=600');
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (13, 2, 1, 16, 'Changan Alsvin Lumiere 2022', 'Changan', 'Alsvin Lumiere', 2022, 3900000, 3430000, 15, 22000, 'Petrol', 'Sedan', 5, NULL, 'Under warranty, leather interior, spotless.', 'https://autos.hamariweb.com/images/carimages/car_6477_210834.jpg?w=600');
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (14, 1, 1, 24, 'Suzuki Swift 2023', 'Suzuki', 'Swift', 2023, 3050000, 2685000, 16, 29000, 'Petrol', 'Hatchback', 5, NULL, 'Push start, rear camera, bumper to bumper original.', 'https://images.unsplash.com/photo-1663852408695-f57f4d75a536?w=600');
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (15, 2, 2, 21, 'Suzuki GS 150 2021', 'Suzuki', 'GS 150', 2021, 340000, 300000, 40, 12000, 'Petrol', NULL, NULL, 150, 'Waiting for admin approval.', 'https://i.ytimg.com/vi/iH64YojFIh0/maxresdefault.jpg?w=600');
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (16, 1, 2, 16, 'Kawasaki Ninja 400', 'Kawasaki', 'Ninja 400', 2023, 9055000, 8555000, 25, 9000, 'Petrol', NULL, NULL, 399, 'Sold last week.', 'https://images.unsplash.com/photo-1595472167001-dbe2069e1b07?w=600');
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (17, 1, 1, 30, 'Daihatsu Mira 2015', 'Daihatsu', 'Mira', 2015, 1750000, 1540000, 21, 74000, 'Petrol', 'Hatchback', 4, NULL, 'Small, thrifty and easy to park. Sold.', 'https://sbimotor.com/uploads/car/images/366306/1559420686A.jpg?w=600');
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, price, lowest_price, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (18, 2, 1, 19, 'Honda BR-V 2019', 'Honda', 'BR-V', 2019, 4700000, 4135000, 12, 52000, 'Petrol', 'SUV', 7, NULL, 'Seven seater, sold to the first buyer.', 'https://vianke.com/wp-content/uploads/2022/09/290112827_1015829199305370_429069588336844748_n-e1663906622519.jpeg?w=600');

-- Listings
-- Armaghan (10): 7 ACTIVE (1, 3, 5, 7, 10, 12, 14), 2 SOLD (16, 17), 1 PENDING (9)
-- Roman    (8):  5 ACTIVE (2, 4, 6, 11, 13),     1 SOLD (18),     2 PENDING (8, 15)
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (1, 1, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '18' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (2, 2, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '17' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (3, 3, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '16' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (4, 4, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '15' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (5, 5, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '14' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (6, 6, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '13' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (7, 7, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '12' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (8, 8, 'PENDING', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '11' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (9, 9, 'PENDING', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '10' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (10, 10, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '9' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (11, 11, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '8' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (12, 12, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '7' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (13, 13, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '6' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (14, 14, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '5' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (15, 15, 'PENDING', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '4' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (16, 16, 'SOLD', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '3' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (17, 17, 'SOLD', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '2' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (18, 18, 'SOLD', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '1' DAY);

-- Offers (each team member has made offers on the other one's ads).
-- amount is the current price in the negotiation; turn says who must answer next (SELLER or BUYER).
INSERT INTO Offers (offer_id, vehicle_id, buyer_id, amount, status, turn) VALUES (1, 1, 2, 4510000, 'OPEN', 'BUYER');
INSERT INTO Offers (offer_id, vehicle_id, buyer_id, amount, status, turn) VALUES (2, 2, 1, 3955000, 'OPEN', 'SELLER');
INSERT INTO Offers (offer_id, vehicle_id, buyer_id, amount, status, turn) VALUES (3, 10, 2, 4325000, 'OPEN', 'SELLER');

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


-- ---------------------------------------------------------------- Rentals (demo)
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, listing_type, rent_price_per_day, rent_min_days, rent_max_days, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (19, 2, 1, 11, 'Suzuki Cultus VXL 2019 (for rent)', 'Suzuki', 'Cultus VXL', 2019, 'RENT', 6000, 1, 14, 16, 52000, 'Petrol', 'Hatchback', 4, NULL, 'Clean and economical, ideal for city trips. CNIC and driving licence required at pickup.', 'https://i.redd.it/jjakwdqmzcnf1.jpg?w=600');
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, listing_type, rent_price_per_day, rent_min_days, rent_max_days, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (20, 2, 1, 13, 'Toyota Corolla GLi 2017 (for rent)', 'Toyota', 'Corolla GLi', 2017, 'RENT', 9500, 2, 21, 12, 88000, 'Petrol', 'Sedan', 5, NULL, 'Comfortable for family trips and weddings. Fuel is on the renter.', 'https://cdn.drivepk.com/bulk-upload/6aaea39f6855aac9cc042ab9/1789831031986-9srjjh1vs9m-image-1.jpg?w=600');
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, listing_type, rent_price_per_day, rent_min_days, rent_max_days, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (21, 1, 1, 11, 'Honda Civic Oriel 2018 (for rent)', 'Honda', 'Civic Oriel', 2018, 'RENT', 12000, 1, 10, 13, 64000, 'Petrol', 'Sedan', 5, NULL, 'Sunroof, leather seats, well maintained. Pickup in the city centre.', 'https://sigmamotors.pk/wp-content/uploads/2026/01/WhatsApp-Image-2026-01-26-at-12.36.16-1.jpeg?w=600');
INSERT INTO Vehicles (vehicle_id, owner_id, category_id, location_id, title, brand, model_name, model_year, listing_type, rent_price_per_day, rent_min_days, rent_max_days, fuel_average, kilometers, fuel_type, body_type, seats, engine_cc, description, photo_url)
  VALUES (22, 1, 2, 12, 'Honda CG 125 2021 (for rent)', 'Honda', 'CG 125', 2021, 'RENT', 1500, 1, 30, 45, 21000, 'Petrol', NULL, NULL, 125, 'Reliable daily bike. Helmet included.', 'https://cache2.pakwheels.com/ad_pictures/8343/honda-cg-125-2-2021-83439618.webp?w=600');
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (19, 19, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '3' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (20, 20, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '4' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (21, 21, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '5' DAY);
INSERT INTO Listings (listing_id, vehicle_id, status, post_date) VALUES (22, 22, 'ACTIVE', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '6' DAY);
-- A confirmed booking in a few days (shows as booked on the ad, payment not recorded yet)
INSERT INTO Bookings (vehicle_id, renter_id, start_date, end_date, days, daily_rate, total_price, status, renter_note, owner_note, pickup_time, payment_status, payment_method, paid_at, handed_over_at, cancelled_by)
  VALUES (19, 1, TO_CHAR(TRUNC(SYSDATE) + (3), 'YYYY-MM-DD'), TO_CHAR(TRUNC(SYSDATE) + (5), 'YYYY-MM-DD'), 3, 6000, 18000, 'CONFIRMED', 'Need it for a family trip to Murree.', 'Meet at the F-10 Markaz parking.', '10:00', 'UNPAID', NULL, NULL, NULL, NULL);
-- A rental that is out right now: payment recorded, vehicle handed over (shows as Booked on the ad)
INSERT INTO Bookings (vehicle_id, renter_id, start_date, end_date, days, daily_rate, total_price, status, renter_note, owner_note, pickup_time, payment_status, payment_method, paid_at, handed_over_at, cancelled_by)
  VALUES (20, 1, TO_CHAR(TRUNC(SYSDATE) + (-1), 'YYYY-MM-DD'), TO_CHAR(TRUNC(SYSDATE) + (1), 'YYYY-MM-DD'), 3, 9500, 28500, 'ACTIVE', NULL, 'Bring your CNIC and licence.', '09:30', 'PAID', 'CASH', SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '2' DAY, SYS_EXTRACT_UTC(SYSTIMESTAMP) - INTERVAL '1' DAY, NULL);
-- A new request waiting for the owner (log in as armaghan@autotrade.pk and open My ads)
INSERT INTO Bookings (vehicle_id, renter_id, start_date, end_date, days, daily_rate, total_price, status, renter_note, owner_note, pickup_time, payment_status, payment_method, paid_at, handed_over_at, cancelled_by)
  VALUES (21, 2, TO_CHAR(TRUNC(SYSDATE) + (5), 'YYYY-MM-DD'), TO_CHAR(TRUNC(SYSDATE) + (6), 'YYYY-MM-DD'), 2, 12000, 24000, 'REQUESTED', 'Weekend trip, will drive carefully.', NULL, NULL, 'UNPAID', NULL, NULL, NULL, NULL);
INSERT INTO Notifications (user_id, notif_type, message, target_link) VALUES (1, 'BOOKING_REQUESTED', 'Muhammad Roman wants to rent Honda Civic Oriel 2018 (for rent) for 2 days (Rs 24,000).', '#/my-ads');
-- A private wishlist note (only Roman can see it; Armaghan, the seller, never does)
INSERT INTO Wishlist (user_id, vehicle_id, note) VALUES (2, 1, '1st priority to check. I will call him on Friday and ask about the service history.');

-- Rental chat and a phone-number request on the waiting booking (log in as armaghan@autotrade.pk, My ads > Bookings)
INSERT INTO BookingMessages (booking_id, sender_id, body)
  VALUES ((SELECT booking_id FROM Bookings WHERE vehicle_id = 21 AND renter_id = 2), 2, 'Hello! Can I collect the car at 9am on the first day?');
INSERT INTO PhoneRequests (vehicle_id, requester_id, status, share_mine) VALUES (21, 2, 'PENDING', 1);

-- A saved preference so the For you page has something to work with
INSERT INTO BuyerPreferences (user_id, max_budget, category_id, min_fuel_avg, location_id) VALUES (2, 5000000, 1, 12, 1);

COMMIT;

-- Quick check: row counts
SELECT 'Users' AS tbl, COUNT(*) AS n FROM Users UNION ALL SELECT 'Vehicles', COUNT(*) FROM Vehicles UNION ALL SELECT 'Listings', COUNT(*) FROM Listings UNION ALL SELECT 'Offers', COUNT(*) FROM Offers UNION ALL SELECT 'OfferEvents', COUNT(*) FROM OfferEvents UNION ALL SELECT 'Bookings', COUNT(*) FROM Bookings UNION ALL SELECT 'Wishlist', COUNT(*) FROM Wishlist UNION ALL SELECT 'BookingMessages', COUNT(*) FROM BookingMessages UNION ALL SELECT 'PhoneRequests', COUNT(*) FROM PhoneRequests;