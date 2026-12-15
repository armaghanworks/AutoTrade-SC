# AutoTrade

A verified vehicle marketplace for buying, selling and renting vehicles, with structured offers and AI-assisted recommendations.
Software Construction (SEL-311) Lab Group Project, Bahria University Islamabad, Fall 2026.

Repository: https://github.com/armaghanworks/AutoTrade-SC

| Name | Enrollment | GitHub |
|---|---|---|
| Mohammad Roman | 09-131242-046 | [romio7619](https://github.com/romio7619) |
| Muhammad Armaghan Khan | 09-131242-052 | [armaghanworks](https://github.com/armaghanworks) |

Class and section: BSE-5B (Morning)

Instructor: Engr. Saad Mazhar Khan

## What it does

Online vehicle classifieds are open notice boards: ads are often fake, duplicated or already sold, and buyers do not know who they deal with. AutoTrade enforces rules on the server:

- **CNIC verification.** Users send a CNIC number and card photo. An admin reviews it and the user gets a Verified badge. Only verified users can post ads or send offers. Only a keyed hash and the last four digits are stored, and the photo is deleted after the decision.
- **Moderated ads with a fixed lifecycle.** New ads are Pending until an admin approves them (Pending, Active, Inactive, Sold or Rejected). Sold and rejected ads cannot be edited or bought.
- **Offers.** A buyer sends an offer, the seller accepts or rejects it (or counters). A user can have at most 10 pending or active ads. Accepting sells the ad and closes the other open offers in one transaction.
- **AI recommendations.** The buyer sets budget, vehicle type, fuel average and city. The server builds a shortlist of live ads, asks Google Gemini to pick the best five, checks every returned id against the shortlist, and falls back to rule-based scoring if the AI fails.
- **Negotiation.** Sellers set a hidden lowest price on sale ads. A buyer offering less sees "Price is too low, not acceptable.". Sellers can answer an offer with a counter offer, the two can counter back and forth and chat, and either can accept (the seller accepts the buyer's price, the buyer accepts the seller's counter). See `docs/CHANGES_FROM_PROPOSAL.md`.
- **Deactivate and activate.** A seller can hide a live ad (it leaves the listings and gets no new offers) and show it again later without a new approval; see the Inactive tab on My ads and `docs/CHANGES_FROM_PROPOSAL.md`.
- **Place search and distance.** Sellers type an area, city or landmark and pick it from suggestions (OpenStreetMap, through the server); buyers can search near a typed place or their own location, filter by 5 to 100 km, and see "X km away" on every ad. See `docs/CHANGES_FROM_PROPOSAL.md`.
- **Brand and year filters.** Browse can be narrowed by brand and by a from-year and to-year range, together with the existing price, keyword, city and distance filters (FR-SRCH-6).
- **Compare vehicles.** A buyer can pick two vehicles from the cards or the ad page and see them side by side; rows that differ are highlighted, and sold or removed ads are dropped from the comparison (FR-COMP-1).
- **Extra protection.** Login and register are rate limited (10 per minute), uploaded photos are checked by their real file bytes (JPG, PNG or WebP), and cached recommendations are re-checked so a sold ad is never shown.
- **Notifications.** The bell updates every 5 seconds (new offer, offer decision, ad approved or rejected, verification result).

Out of scope: fingerprint or NADRA verification, an online payment gateway and a mobile app. (Chat inside an offer, counter offers, OpenStreetMap place search, rentals, the private wishlist, brand and year filters and vehicle comparison were added after the proposal; see `docs/CHANGES_FROM_PROPOSAL.md`.)

- **Rentals:** request whole-day bookings, confirm availability, record offline payment, hand over and return. Booking chat is private.
- **Wishlist and contact:** private saved notes and consent-based phone sharing.
- **Interface:** comparison, instalment estimates, light/dark theme and rental recommendations.

## Technology

| Layer | Technology |
|---|---|
| Front end | HTML, CSS and JavaScript modules (no framework), responsive |
| Back end | Node.js, Express, ES6 classes |
| Database | **Oracle** (14 related tables, scripts for SQL Developer in `database/`), accessed with node-oracledb (Thin mode, no Oracle Client needed) |
| Security | bcrypt, JSON Web Tokens, keyed hashing (HMAC) for CNIC numbers, bind variables for all SQL |
| AI | Google Gemini API (free tier), called only from the server |
| Tests | Jest and Supertest (187 cases) |

## Architecture

```
Browser (frontend/)  ->  routes + middleware  ->  controllers  ->  services (business rules)
                                                                      |-> repositories (all SQL) -> Oracle
                                                                      |-> GeminiClient (external AI)
```

```
backend/src/
  config/        env.js, lookups.js
  db/            Database (interface), OracleDatabase, SqliteDatabase (tests only)
  routes/        URL map and middleware per route
  controllers/   read request, call one service, send response
  services/      AuthService, VerificationService, ListingService, OfferService,
                 NotificationService, RecommendationService
  repositories/  one class per table group, all SQL
  models/        Vehicle (abstract), Car, Bike, User (abstract), RegularUser, Admin, Offer, VehicleFactory
  middleware/    authenticate, authorizeRole, requireVerified, rate limit, uploads, errorHandler
  errors/        AppError and subclasses
  ai/            GeminiClient
  utils/         ProximitySorter, validators, security
backend/tests/   automated tests
frontend/        index.html, css/styles.css, js/ (api, store, router, ui, pages/)
database/        database script
docs/            Specifications, prototypes, report, presentation and testing documentation
```

Where each construction concept is used:

| Concept | Where |
|---|---|
| Encapsulation | Private `#` fields with validated setters in `models/Vehicle.js`, `User.js`, `Offer.js`; SQL only in `repositories/`; Gemini only in `ai/GeminiClient.js` |
| Collections and iteration | `Map` of allowed status changes and `Set` of shortlist ids (`ListingService`, `RecommendationService`); `filter`, `sort`, `map` in search and ranking; loops in `utils/ProximitySorter.js` |
| Inheritance | `Car` and `Bike` extend `Vehicle`; `RegularUser` and `Admin` extend `User`; errors extend `AppError` |
| Polymorphism | `validateSpecs()`, `calculateListingFee()`, `matchScore()` and `getPermissions()` are overridden and called through the parent type |
| Error handling | Services throw `AppError` subclasses; `middleware/errorHandler.js` returns clear JSON; repositories wrap database failures; AI failures trigger the fallback |

## How to run

You need Node.js 18 or newer, and Oracle Database with SQL Developer (Oracle XE 21c is fine).

### 1. Create the database user and tables (SQL Developer)

1. In SQL Developer, connect as **SYSTEM** to your pluggable database (service name `XEPDB1` on XE 21c, `XE` on XE 11g).
2. Create the `autotrade` database user with a local password and appropriate CREATE SESSION, CREATE TABLE privileges and tablespace quota if it does not exist. Create a new connection in SQL Developer for the **autotrade** user (host `localhost`, port `1521`, same service name) and connect with it.
3. With that connection open, run `database/01_create_tables.sql` (F5), then `database/02_insert_data.sql` (F5). You should now see 14 tables under Tables, with the demo accounts, 18 ads and the 10 cities already inside.

`01_create_tables.sql` drops the old tables first, so running it again gives you a clean database (then run `02_insert_data.sql` again). `database/03_queries.sql` has ready-made SELECT queries for checking the data. There is no seed script: all demo data is plain SQL in `02_insert_data.sql`.

### 2. Configure and start the server

1. Copy `.env.example` to `.env` **in the project root** and fill it in: `DB_PASSWORD` (the password from step 2 above), `DB_CONNECT_STRING`, two long random strings for `JWT_SECRET` and `CNIC_HASH_SECRET`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` (the first admin is created on the first start). `PLACES_USER_AGENT` is optional: put your email in it, as the OpenStreetMap usage policy asks:
   ```
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
   Never commit `.env`.
2. Install and start:
   ```
   cd backend
   npm install
   npm start
   ```
3. Open http://localhost:3000.

Demo logins (all use the password `Demo1234`, for local demonstration only): `armaghan@autotrade.pk` and `roman@autotrade.pk` (verified, own the demo ads and offers) and `newuser@autotrade.pk` (not verified, to try the CNIC flow). Log in as the admin with the email and password from `.env`. Anyone who registers on the site is stored in the `Users` table automatically.

### If something goes wrong

| Message | What to check |
|---|---|
| `ORA-01017 invalid username/password` | `DB_USER` and `DB_PASSWORD` in `.env` must match the user you created |
| `ORA-12541` or `NJS-503` or "connection refused" | The Oracle listener or database service is not running. Start the Oracle services, then try again |
| `ORA-12514` or "service name" errors | The service name in `DB_CONNECT_STRING` is wrong. Use the one you used in SQL Developer (`XEPDB1` or `XE`) |
| `ORA-00942 table or view does not exist` | Run `01_create_tables.sql` while connected as `autotrade` |
| `ORA-01950 no privileges on tablespace` | Ask the Oracle administrator to grant the autotrade user quota on the users tablespace; the old script was removed. |

### Place search (OpenStreetMap)

Needs internet. The browser asks our server (`GET /api/places?q=`), and the server asks OpenStreetMap Nominatim, at most once per second, with a short cache. If it is unreachable, the page says so and the 10 cities still work. Keep your usage light (it is a free public service) and set `PLACES_USER_AGENT` in `.env`. "Use my location" works on `http://localhost` and on https, and the browser asks permission first.

### Gemini setup (optional)

Create a key in Google AI Studio and put it in `.env` as `GEMINI_API_KEY`. Do not enable billing. Without a key, or if the free quota runs out, recommendations use rule-based scoring and say so on screen. Check the model name in AI Studio if needed (`GEMINI_MODEL`).

### Run the tests

```
cd backend
npm test
```

The tests do not need Oracle. They use an in-memory SQLite database (a development-only dependency) through the same repository layer, a fake AI client, and a fake `oracledb` to check the Oracle driver code. See `docs/TEST_CASES.md`.

## Database

All SQL lives in `backend/src/repositories/` and is written once with named binds (`:p_email`) so it runs on Oracle and on the SQLite test database. Tables and constraints are in `database/01_create_tables.sql`; the SQLite copy used by the tests is `backend/src/db/sqlite-schema.sql` and must be kept in step. Timestamps are stored in UTC. Passwords are never stored in plain text, CNIC numbers are stored only as a keyed hash plus the last four digits, and the application connects as its own `autotrade` user, not SYSTEM.

## Git workflow

The planned workflow used feature branches and reviewed pull requests. In practice most implementation commits went directly to main; no pull requests were opened according to PROGRESS_LOG.md. Preserve the actual history. Update the progress log after real commits and tag the final reviewed commit v1.0.

## Final project documents

- [Updated SRS](docs/AutoTrade_SRS.pdf)
- [Updated SDS](docs/AutoTrade_SDS.pdf)
- [Change rationale](docs/CHANGES_FROM_PROPOSAL.md)
- [Tests](docs/TEST_CASES.md) and [bug log](docs/BUG_LOG.md)

- [Original project proposal](docs/proposal/AutoTrade_SC_Project_Proposal.pdf)
- [Low-fidelity prototype](docs/AutoTrade_LowFi_Prototype.pdf)
- [High-fidelity prototype and conformance comparison](docs/AutoTrade_High_Fidelity_Prototype.pdf)
- [Figma design](https://www.figma.com/design/RRcHCoIQ2bxZxtGhWBmIvO/AutoTrade?node-id=0-1)
- [Final project report](docs/AutoTrade_Final_Report.pdf)
- [Final presentation](docs/AutoTrade_Final_Presentation.pptx)

The original low-fidelity prototype remains the design baseline. Do not include `.env` in the submission archive.
