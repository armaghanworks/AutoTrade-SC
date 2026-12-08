SELECT v.vehicle_id,
       v.title,
       v.brand,
       v.model_name,
       v.model_year,
       v.price,
       v.lowest_price,
       v.fuel_average,
       v.kilometers,
       v.fuel_type,
       c.category_name                       AS category,
       loc.city                              AS location,
       l.status                              AS listing_status,
       CASE l.status
            WHEN 'ACTIVE'   THEN 'Available'
            WHEN 'SOLD'     THEN 'Sold'
            WHEN 'PENDING'  THEN 'Waiting for admin approval'
            WHEN 'INACTIVE' THEN 'Hidden by seller or admin'
            WHEN 'REJECTED' THEN 'Rejected by admin'
       END                                   AS status_meaning,
       CASE WHEN l.status = 'SOLD' THEN 'Sold' ELSE 'Unsold' END AS sold_or_unsold,
       l.rejection_reason,
       l.post_date,
       u.user_id                             AS owner_id,
       u.name                                AS owner_name,
       u.email                               AS owner_email,
       u.phone                               AS owner_phone,
       u.verification_status                 AS owner_verified
FROM   Vehicles   v
JOIN   Listings   l   ON l.vehicle_id  = v.vehicle_id
JOIN   Users      u   ON u.user_id     = v.owner_id
JOIN   Categories c   ON c.category_id = v.category_id
JOIN   Locations  loc ON loc.location_id = v.location_id
ORDER  BY l.status, v.vehicle_id;

-- 1. Live ads with their seller, city and category (JOIN of five tables)
SELECT v.vehicle_id, v.title, v.price, c.category_name, l.city, u.name AS seller, u.verification_status
FROM Vehicles v
JOIN Listings li ON li.vehicle_id = v.vehicle_id
JOIN Categories c ON c.category_id = v.category_id
JOIN Locations l ON l.location_id = v.location_id
JOIN Users u ON u.user_id = v.owner_id
WHERE li.status = 'ACTIVE'
ORDER BY v.vehicle_id DESC;

-- 2. Number of ads and average price per status and category (GROUP BY)
SELECT li.status, c.category_name, COUNT(*) AS ads, ROUND(AVG(v.price)) AS avg_price
FROM Vehicles v
JOIN Listings li ON li.vehicle_id = v.vehicle_id
JOIN Categories c ON c.category_id = v.category_id
GROUP BY li.status, c.category_name
ORDER BY li.status, c.category_name;

-- 3. Cities with more than one live ad (HAVING)
SELECT l.city, COUNT(*) AS live_ads
FROM Vehicles v
JOIN Listings li ON li.vehicle_id = v.vehicle_id
JOIN Locations l ON l.location_id = v.location_id
WHERE li.status = 'ACTIVE'
GROUP BY l.city
HAVING COUNT(*) > 1
ORDER BY live_ads DESC;

-- 4. Open offers with the buyer, the ad and the asking price
SELECT o.offer_id, b.name AS buyer, v.title, v.price AS asking_price, o.amount AS offered, o.status
FROM Offers o
JOIN Users b ON b.user_id = o.buyer_id
JOIN Vehicles v ON v.vehicle_id = o.vehicle_id
WHERE o.status = 'OPEN';

-- 5. CNIC requests waiting for an admin (the full CNIC is never stored, only a hash and the last 4 digits)
SELECT r.request_id, u.name, u.email, u.cnic_last4, r.submitted_at
FROM VerificationRequests r
JOIN Users u ON u.user_id = r.user_id
WHERE r.status = 'PENDING';

-- 6. Unread notifications per user
SELECT u.name, COUNT(*) AS unread
FROM Notifications n
JOIN Users u ON u.user_id = n.user_id
WHERE n.is_read = 0
GROUP BY u.name
ORDER BY unread DESC;

-- 7. Users who have posted more than one ad (subquery)
SELECT name FROM Users
WHERE user_id IN (SELECT owner_id FROM Vehicles GROUP BY owner_id HAVING COUNT(*) > 1);

-- 8. Table row counts
SELECT 'Users' AS tbl, COUNT(*) AS n FROM Users UNION ALL
SELECT 'Vehicles', COUNT(*) FROM Vehicles UNION ALL
SELECT 'Listings', COUNT(*) FROM Listings UNION ALL
SELECT 'Offers', COUNT(*) FROM Offers UNION ALL
SELECT 'Notifications', COUNT(*) FROM Notifications;

