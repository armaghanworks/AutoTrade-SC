# Changes after Assignment 3

Three additions: place search and distance, deactivate or activate an ad, and negotiation (counter offers, chat and a hidden lowest price). Use this page to update the SRS, the SDS and the final report.

---

# 1. Place search and distance

## New requirements
| ID | Requirement |
|---|---|
| FR-LOC-1 | A logged-in user can save a place (name and coordinates). Saving the same place again returns the same location id. |
| FR-LOC-2 | The server rejects a place outside Pakistan, a name shorter than 2 characters, or missing or non numeric coordinates. |
| FR-LOC-3 | While typing (3 letters or more) the user sees place suggestions from OpenStreetMap; the 10 fixed cities are always suggested first. |
| FR-LOC-4 | If place search is unavailable the user sees a clear message and can still choose a city. |
| FR-LOC-5 | An ad points to a saved location, and its card and details show the place name. |
| FR-SRCH-4 | Buyers can search near a typed place, a city or their own location, optionally within 5, 10, 20, 50 or 100 km; results are nearest first and show the distance (one decimal). |
| FR-SRCH-5 | The server validates the search point (inside Pakistan) and the radius (greater than 0). |

## Design changes
- **Locations table.** `city` is now 120 characters and holds the place name; new column `kind` (`CITY` or `PLACE`); `UNIQUE(city)` is replaced by `UNIQUE(latitude, longitude)` (4 decimals, about 11 m). The 10 default cities have kind `CITY`; places saved from the search have kind `PLACE`. `GET /api/locations` lists only cities.
- **New classes.** `PlaceSearchClient` (the only class that talks to OpenStreetMap: User-Agent, one call per second, cache, timeout, errors become `PlaceServiceError`), `LocationService` (suggestions and saving a place), `utils/geo.js` (Pakistan bounds, coordinate checks, rounding). `ProximitySorter` gained `withDistance` (decimals) and the old `sortByDistance` is unchanged.
- **New API.** `GET /api/places?q=` (public, rate limited), `POST /api/locations` (login, rate limited), and `GET /api/vehicles` accepts `lat`, `lon`, `radiusKm`. Ad details now include `locationId`, `latitude`, `longitude`.
- **Front end.** `js/places.js` (place picker with keyboard support), used on the Sell page and in the Browse filters (Near, Use my location, Within).
- **Limits.** The distance is a straight line, not a road distance. The For you page still gives its "in your city" bonus only when an ad is on exactly the chosen city row.

---

# 2. Deactivate and activate an ad

| ID | Requirement |
|---|---|
| FR-AD-8 | A seller can deactivate their own live ad. An inactive ad is hidden from the public listings and search, gets no new offers, and stays visible to its owner (and admins). The seller can edit it, activate it again (no new approval) or mark it sold. |
| BR-2 (changed) | Allowed status changes: Pending to Active or Rejected; Active to Sold or Inactive; Inactive to Active or Sold. |
| BR-9 (changed to 10) | A user can have at most 10 pending or active ads (the proposal said 5; the number is `MAX_OPEN_ADS` in `ListingService`). |
| BR-9 (extended) | Activating an inactive ad is refused if the seller already has 10 pending or active ads. Inactive ads do not count towards the 10. |

Design: new status `INACTIVE` in `Listings.status` (CHECK constraint updated in `01_create_tables.sql`, so re-run it); new `PATCH /api/vehicles/:id/deactivate` and `/activate` (login required, owner only); `ListingService.deactivate` and `activate`; a new "Inactive" tab with Deactivate and Activate buttons on My ads.

---

# 3. Negotiation: counter offers, chat and a hidden lowest price

| ID | Requirement |
|---|---|
| FR-NEG-1 | The seller can answer an offer with a counter offer. The counter must be at most the asking price, at least the seller's lowest price, and higher than the buyer's offer. |
| FR-NEG-2 | The buyer can answer a counter offer with a lower counter, which must be below the seller's price and not below the hidden lowest price. |
| FR-NEG-3 | Only the person whose turn it is can counter or accept. Every offer shows whose turn it is (Your turn or Waiting for ...). |
| FR-NEG-4 | The buyer can accept the seller's counter offer: the ad is sold at that price and other open offers are declined (BR-8). |
| FR-NEG-5 | While an offer is open, the buyer and the seller can chat in its thread (messages up to 500 characters). Only the two of them can read or write in it. |
| FR-NEG-6 | The seller can reject at any time; the buyer can withdraw at any time. A finished negotiation is read-only. |
| FR-NEG-7 | If the ad is inactive, counters and accepting are paused; chat still works. |
| FR-NEG-8 | The other person gets a notification for every offer, counter offer, message, acceptance, rejection and withdrawal. |
| BR-10 | The seller sets a lowest acceptable price on every ad. It must be at least 85% of the asking price (the number is `MIN_FLOOR_PERCENT` in `backend/src/utils/negotiation.js`) and at most the asking price. If the seller leaves it empty it defaults to the lowest allowed value. |
| BR-11 | The lowest price is hidden from buyers and the public (only the owner's views include it). A buyer's offer or counter below it is refused with "Price is too low, not acceptable." and the message does not reveal the number. After 5 refused prices on one ad within an hour, further too-low tries get "Too many prices that are too low" (429) so the hidden price cannot be found by guessing. |

Design: `Vehicles.lowest_price` (new column, `CHECK lowest_price > 0 AND lowest_price <= price`); `Offers.turn` (SELLER or BUYER) and the new status `WITHDRAWN`; new table `OfferEvents` (offer_id, sender_id, kind OFFER/COUNTER/MESSAGE/ACCEPT/REJECT/WITHDRAW, amount, message, created_at). `Offers.amount` is always the current price. New API: `GET /api/offers/:id/thread`, `POST /api/offers/:id/counter`, `POST /api/offers/:id/messages`, `PATCH /api/offers/:id/withdraw`; `POST /api/vehicles/:id/offers` takes an optional `message`; `PATCH /api/offers/:id/accept` now works for the buyer on a counter offer. Ads take and return `lowestPrice` (owner views only). New error class `RateLimitError` (429). The front end has `js/negotiation.js` (thread with price bubbles, counter form, chat, accept, reject, withdraw, refreshes every few seconds) used on My ads, My offers and the ad details page.

Limits: the too-low counter lives in memory, so it resets when the server restarts. The refresh is polling (every 8 seconds), not a live connection.


---

# 4. Safety fixes added after review

| Change | Where |
|---|---|
| Login and register are limited to 10 requests per minute per address (off while Jest runs) | `routes/index.js` |
| Uploaded photos must start with a real JPG, PNG or WebP signature, not only a matching MIME type | `middleware/uploads.js` |
| A cached recommendation list is re-checked against ACTIVE ads before it is returned (BR-12) | `RecommendationService.js` |
| City names are escaped before they are written into the page | `frontend/js/store.js` |
| A budget must be greater than 0 (the price slider still starts at 0) | `RecommendationService.savePreferences` |
