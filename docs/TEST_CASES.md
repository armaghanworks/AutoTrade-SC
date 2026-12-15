# Automated test cases

Run with `cd backend && npm test`. **All 187 cases passed on the last full run (16 suites, 187 of 187, 15 Dec 2026)**; re-run on your own machine before you submit and change a row if it fails. IDs match the requirement numbers in the SRS where one is named; the requirements added after the proposal (FR-RENT, FR-BOOK, FR-CHAT, FR-PRIV, FR-WISH, FR-REC-7 and FR-REC-8, BR-R1 to BR-R4) are listed in `CHANGES_FROM_PROPOSAL.md`. TC54 to TC62 check the Oracle driver with a fake `oracledb`; the rest use an in-memory test database and a fake AI client. The real Oracle database and the real Gemini service are tested by hand (see the README).

| Group | Test file | Cases |
|---|---|---|
| Accounts and errors | `auth.test.js` | TC01 to TC09 |
| CNIC verification | `verification.test.js` | TC10 to TC16 (with TC10b) |
| Ads, offers, search, admin removal | `ads-offers.test.js` | TC17 to TC32, TC107 |
| AI recommendations (buying) | `recommendation.test.js` | TC33 to TC42 |
| Classes and helpers | `units.test.js` | TC43 to TC53 |
| Oracle driver (fake `oracledb`) | `oracle-driver.test.js` | TC54 to TC62 |
| Places and distance | `places.test.js` | TC63 to TC77 |
| Deactivate and activate | `inactive.test.js` | TC78 to TC86, TC104 to TC106 |
| Negotiation and hidden lowest price | `negotiation.test.js` | TC87 to TC103 |
| Rentals and bookings | `rentals.test.js` | TC108 to TC140 |
| Private wishlist | `wishlist.test.js` | TC141 to TC149 |
| AI assistant suggests rentals | `recommendation-rent.test.js` | TC150 to TC161 |
| Private phone numbers | `contact.test.js` | TC162 to TC172 |
| Rental chat | `booking-chat.test.js` | TC173 to TC179 |
| Rental helpers (dates, availability, phone rule) | `units-rental.test.js` | TC180 to TC185 |
| Brand and year filters | `filters.test.js` | TC186 |

| ID | Case and expected result | Result |
|---|---|---|
| TC01 | register with valid data creates an account (FR-AUTH-1) | Pass |
| TC02 | weak password is rejected with a message (FR-AUTH-1) | Pass |
| TC03 | duplicate email returns 409 (FR-AUTH-2) | Pass |
| TC04 | passwords are stored only as bcrypt hashes (FR-AUTH-3) | Pass |
| TC05 | wrong password gives one generic message (FR-AUTH-4) | Pass |
| TC06 | correct login returns a token (FR-AUTH-4) | Pass |
| TC07 | normal user calling an admin route gets 403, visitor gets 401 (FR-AUTH-5) | Pass |
| TC08 | unknown vehicle returns a clear 404 and the server keeps running (FR-ERR-1) | Pass |
| TC09 | malformed JSON gives a 400 message, not a crash (FR-ERR-3) | Pass |
| TC10 | invalid CNIC format is rejected (FR-VER-2) | Pass |
| TC10b | a fake image (a text file renamed to .png) is rejected (FR-VER-2) | Pass |
| TC11 | missing photo is rejected | Pass |
| TC12 | unverified user cannot post an ad (FR-VER-6) | Pass |
| TC13 | valid CNIC creates a pending request and stores only hash + last 4 (FR-VER-1, FR-VER-3) | Pass |
| TC14 | the same CNIC cannot be used by another account (FR-VER-2) | Pass |
| TC15 | admin approves: user becomes verified, photo deleted, user notified (FR-VER-3, FR-VER-4) | Pass |
| TC16 | rejecting needs a reason and frees the CNIC (FR-VER-4) | Pass |
| TC17 | invalid year and negative price are rejected (FR-AD-1, BR-5) | Pass |
| TC18 | car and bike specs are validated by their own class (polymorphism) | Pass |
| TC19 | a new ad is Pending and hidden from the public list (FR-AD-2, BR-1) | Pass |
| TC20 | admin approval makes the ad visible (FR-AD-8) | Pass |
| TC21 | only the owner can edit (FR-AD-4, BR-3) | Pass |
| TC22 | only Pending to Active/Rejected and Active to Sold are allowed (FR-AD-7, BR-2) | Pass |
| TC23 | a user cannot offer on their own ad (FR-OFF-2, BR-6) | Pass |
| TC24 | an unverified user cannot send an offer (FR-VER-6) | Pass |
| TC25 | a second offer from the same buyer replaces the first (FR-OFF-3, BR-7) | Pass |
| TC26 | non-positive offers are rejected (FR-OFF-1) | Pass |
| TC27 | seller gets a notification for a new offer (FR-NOT-1) | Pass |
| TC28 | accepting an offer sells the ad and declines the others in one step (FR-OFF-5, BR-8) | Pass |
| TC29 | a sold ad cannot be edited or receive offers (FR-AD-4, BR-4) | Pass |
| TC30 | a user can have at most 10 pending or active ads (FR-AD-3, BR-9) | Pass |
| TC31 | distance sorting lists nearer cities first (FR-SRCH-3) | Pass |
| TC32 | filters combine: price range and keyword (FR-SRCH-2) | Pass |
| TC33 | invalid preferences are rejected, including a budget of 0 (FR-REC-2) | Pass |
| TC34 | recommendations need saved preferences first | Pass |
| TC35 | AI answer is used and only ACTIVE ads are ever shortlisted (FR-REC-3, BR-12) | Pass |
| TC36 | no personal data goes to the AI service (FR-REC-4) | Pass |
| TC37 | an invented id from the AI is discarded (FR-REC-5) | Pass |
| TC38 | a pending ad named by the AI is discarded (BR-12) | Pass |
| TC39 | if every AI id is invalid the rule-based fallback is used (FR-REC-6, BR-13) | Pass |
| TC40 | AI timeout still returns recommendations (FR-REC-6) | Pass |
| TC41 | identical requests are answered from a short cache (protects the free AI quota) | Pass |
| TC42 | notifications can be marked as read (FR-NOT-3) | Pass |
| TC43 | Vehicle is abstract and Car/Bike are Vehicles | Pass |
| TC44 | private fields are reached only through validated setters | Pass |
| TC45 | listing fee is overridden per type but called through the parent | Pass |
| TC46 | an over-budget vehicle scores lower than an in-budget one | Pass |
| TC47 | Car and Bike give different partial fuel credit (polymorphism) | Pass |
| TC48 | factory builds the right subclass from a category name | Pass |
| TC49 | permissions differ by role and verification (polymorphism) | Pass |
| TC50 | ProximitySorter orders vehicles by distance | Pass |
| TC51 | GeminiClient returns the array from a valid reply | Pass |
| TC52 | invalid JSON, wrong shape, HTTP errors and a missing key all become AiServiceError | Pass |
| TC53 | a slow AI service is stopped after the time limit | Pass |
| TC54 | rows come back with lower case keys and Oracle dates become text | Pass |
| TC55 | a plain statement commits by itself and gives the connection back | Pass |
| TC56 | insert asks Oracle for the new id with RETURNING ... INTO | Pass |
| TC57 | undefined values are sent as NULL and maxRows is passed on | Pass |
| TC58 | a transaction uses one connection, does not auto-commit, then commits once | Pass |
| TC59 | a failing transaction is rolled back and the connection is released | Pass |
| TC60 | a transaction started inside a transaction joins it | Pass |
| TC61 | Oracle rule errors become a clear conflict, other errors a safe message | Pass |
| TC62 | the current UTC time expression is the Oracle one | Pass |
| TC63 | saving a place needs a login (FR-LOC-1) | Pass |
| TC64 | a chosen place is saved once and the same place gives the same id (FR-LOC-1) | Pass |
| TC65 | places outside Pakistan, short names and missing coordinates are rejected (FR-LOC-2) | Pass |
| TC66 | the city list only contains the fixed cities, not saved places | Pass |
| TC67 | place suggestions come from the place client and the text is validated (FR-LOC-3) | Pass |
| TC68 | if the place service is down the user gets a clear message, not a crash (FR-LOC-4) | Pass |
| TC69 | an ad can be posted at a saved place and shows the place name (FR-LOC-5) | Pass |
| TC70 | near search sorts the nearest first and adds the distance (FR-SRCH-4) | Pass |
| TC71 | the radius keeps only vehicles within that many km (FR-SRCH-4) | Pass |
| TC72 | a price sort still works together with near search | Pass |
| TC73 | bad near parameters are rejected (FR-SRCH-5) | Pass |
| TC74 | PlaceSearchClient keeps short Pakistani places, drops duplicates, and identifies itself | Pass |
| TC75 | repeated searches are answered from a cache | Pass |
| TC76 | HTTP errors, wrong replies and network failures become PlaceServiceError | Pass |
| TC77 | ProximitySorter gives whole km by default and one decimal on request | Pass |
| TC78 | a live ad can be deactivated and then it leaves the public list (FR-AD-8) | Pass |
| TC79 | an inactive ad is hidden from the public but the owner can still open it (FR-AD-8) | Pass |
| TC80 | an inactive ad cannot receive offers (FR-AD-8, BR-4) | Pass |
| TC81 | activating brings the ad back without a new approval (FR-AD-8) | Pass |
| TC82 | only the owner can deactivate or activate, and a login is needed (FR-AD-8) | Pass |
| TC83 | wrong states are refused: pending cannot be deactivated, live cannot be activated, sold cannot come back (BR-2) | Pass |
| TC84 | an inactive ad can be marked sold (BR-2) | Pass |
| TC85 | activating is refused when the owner already has 10 open ads (BR-9) | Pass |
| TC86 | the status rules know the INACTIVE state (BR-2) | Pass |
| TC87 | the lowest price must be between 85% and 100% of the asking price (BR-10) | Pass |
| TC88 | an empty lowest price defaults to the lowest allowed value (BR-10) | Pass |
| TC89 | the lowest price is visible to the owner only, never to buyers or the public (BR-11) | Pass |
| TC90 | an offer below the hidden lowest price is refused with a plain message (BR-11) | Pass |
| TC91 | repeated too-low tries are limited so the hidden price cannot be guessed (BR-11) | Pass |
| TC92 | the seller can counter, the turn passes, and the buyer is notified (FR-NEG-1) | Pass |
| TC93 | seller counters stay between the lowest price and the asking price and above the offer (FR-NEG-1) | Pass |
| TC94 | the buyer can counter back, never below the hidden price, and must go below the seller price (FR-NEG-2, BR-11) | Pass |
| TC95 | only the person whose turn it is can counter or accept (FR-NEG-3) | Pass |
| TC96 | the buyer can accept the seller counter and the ad is sold at that price (FR-NEG-4, BR-8) | Pass |
| TC97 | either person can chat while the offer is open, strangers cannot read or write (FR-NEG-5) | Pass |
| TC98 | the buyer never sees the hidden price in a thread, the seller does (BR-11) | Pass |
| TC99 | the seller can reject and the buyer can withdraw, each only once (FR-NEG-6) | Pass |
| TC100 | a finished negotiation is read-only (FR-NEG-6) | Pass |
| TC101 | an inactive ad pauses counters and accepting, but chat still works (FR-NEG-7) | Pass |
| TC102 | the offer lists show whose turn it is (FR-NEG-3) | Pass |
| TC103 | the seller can change the lowest price while editing the ad (BR-10) | Pass |
| TC104 | an admin can deactivate any user ad and the owner is notified (FR-AD-8) | Pass |
| TC105 | an admin can delete any user ad, other users cannot (BR-3) | Pass |
| TC106 | an admin-deactivated ad needs a reactivation request and admin approval (FR-AD-8) | Pass |
| TC107 | an admin can list and remove any user ad (BR-3) | Pass |
| TC108 | a rental needs a rent per day, not a sale price, and has no hidden lowest price (FR-RENT-1) | Pass |
| TC109 | bad rental values are refused with a clear message (FR-RENT-1) | Pass |
| TC110 | min and max days default to 1 and 30 when left empty (FR-RENT-1) | Pass |
| TC111 | a sale ad still needs its price, and ignores any rent fields (FR-RENT-1) | Pass |
| TC112 | a rental cannot be bought: no offers, no mark-as-sold, no switching type (FR-RENT-2) | Pass |
| TC113 | a rental can be edited (rate, days) and keeps its type (FR-RENT-2) | Pass |
| TC114 | listingType filters sale and rent apart, and the default shows both (FR-RENT-3) | Pass |
| TC115 | for rentals the price filter and sort mean "per day" (FR-RENT-3) | Pass |
| TC116 | rentals are never recommended as purchases (FR-REC-7) | Pass |
| TC117 | the total is rate x days, worked out by the server (FR-BOOK-1) | Pass |
| TC118 | impossible dates and day counts are refused (FR-BOOK-1) | Pass |
| TC119 | who may not book: own ad, unverified user, sale ad, hidden ad, visitor (FR-BOOK-1) | Pass |
| TC120 | the same person cannot send overlapping requests, and has a limit of waiting requests (BR-R3) | Pass |
| TC121 | a request does not block the days; owner confirms and the days become public "booked" days (FR-BOOK-2, FR-RENT-4) | Pass |
| TC122 | the vehicle list and ad page carry the booked days for everyone (FR-RENT-4) | Pass |
| TC123 | new requests on booked days are refused, the day after is fine (BR-R1) | Pass |
| TC124 | handover needs payment first, and not before the start date (FR-BOOK-3) | Pass |
| TC125 | on the day: hand over, then the vehicle shows as booked now until it is returned (FR-BOOK-4) | Pass |
| TC126 | returning early frees the remaining days at once (FR-BOOK-4) | Pass |
| TC127 | confirming one request declines the others for those days and tells them (FR-BOOK-2) | Pass |
| TC128 | owner can decline with a reason; the renter is told (FR-BOOK-2) | Pass |
| TC129 | confirming needs an active ad and a valid pickup time (FR-BOOK-2) | Pass |
| TC130 | renter can cancel before paying; once payment is recorded only the owner can cancel and it is marked for refund (FR-BOOK-5) | Pass |
| TC131 | strangers cannot see or act on someone else\'s booking (FR-BOOK-5) | Pass |
| TC132 | a vehicle that is not returned on time stays booked (overdue) and cannot be double-booked (FR-BOOK-4) | Pass |
| TC133 | handover is refused while the previous renter still has the vehicle (FR-BOOK-4) | Pass |
| TC134 | a request nobody answered expires when its start date passes (FR-BOOK-6) | Pass |
| TC135 | a confirmed booking never picked up expires; a paid one is marked for refund and the owner is told (FR-BOOK-6) | Pass |
| TC136 | the owner cannot hide or delete an ad with confirmed bookings; waiting requests are closed politely (FR-BOOK-7) | Pass |
| TC137 | an admin can always take an ad down: confirmed bookings are cancelled, paid ones marked for refund, everyone told (FR-BOOK-7) | Pass |
| TC138 | a completed rental does not stop the owner from hiding the ad (FR-BOOK-7) | Pass |
| TC139 | availableFrom / availableTo keeps only rentals that are free on every one of those days (FR-RENT-3) | Pass |
| TC140 | bad date filters are refused (FR-RENT-3) | Pass |
| TC141 | save a vehicle with a note, read it back, edit and clear the note (FR-WISH-1) | Pass |
| TC142 | saving again is harmless: it keeps the note unless a new one is given (FR-WISH-1) | Pass |
| TC143 | the note is private: the seller never sees it anywhere, and other buyers have their own list (FR-WISH-2) | Pass |
| TC144 | the list shows newest first, with rent / sale details and availability (FR-WISH-1) | Pass |
| TC145 | who may not save: visitor, admin, the seller of the ad, hidden / unknown ads (FR-WISH-1) | Pass |
| TC146 | notes are limited to 500 characters and stay plain text (FR-WISH-1) | Pass |
| TC147 | removing is idempotent (FR-WISH-1) | Pass |
| TC148 | a full wishlist says so clearly, but saved ones can still be edited (FR-WISH-1) | Pass |
| TC149 | when an ad is sold or hidden the entry stays with its note, marked unavailable; deleting the ad removes the entry (FR-WISH-3) | Pass |
| TC150 | the renter goal needs a daily budget; bad values and bad dates are refused (FR-REC-8) | Pass |
| TC151 | saving keeps the other budget: buy and rent settings do not overwrite each other (FR-REC-8) | Pass |
| TC152 | a renter with no purchase budget cannot switch the assistant to buying without one (FR-REC-8) | Pass |
| TC153 | renting: only live rentals within the daily budget, asked of the AI in rent mode, no personal data (FR-REC-7) | Pass |
| TC154 | with days given, only rentals that are free and allow that many days are suggested, with a price quote (FR-REC-7) | Pass |
| TC155 | filters: bike only, and a rental that is hidden or taken is never suggested (FR-REC-7) | Pass |
| TC156 | your own rental is never suggested to you (FR-REC-7) | Pass |
| TC157 | an invented id is dropped; AI failure or a useless reply falls back to rule-based scoring (FR-REC-7, BR-12, BR-13) | Pass |
| TC158 | the rules ranking prefers a rental inside the budget that is free over one that is booked right now (FR-REC-7) | Pass |
| TC159 | a rental booked after the answer was cached disappears from the next answer (FR-REC-7, BR-12) | Pass |
| TC160 | saved days that are already in the past are ignored (FR-REC-8) | Pass |
| TC161 | buying still works as before and never shows rentals (FR-REC-3) | Pass |
| TC162 | the public ad shows no phone number to anyone, not even verified users or the owner\'s own page (FR-PRIV-1) | Pass |
| TC163 | you cannot ask before you have a live offer or booking; the reason is explained (FR-PRIV-2) | Pass |
| TC164 | who may not ask: visitor, unverified user, the owner, admin, unknown vehicle (FR-PRIV-2) | Pass |
| TC165 | with an open offer the buyer may ask; the owner is told (without any number) and sees the request (FR-PRIV-2, FR-PRIV-3) | Pass |
| TC166 | nobody else can answer, and a stranger sees nothing of it (FR-PRIV-3) | Pass |
| TC167 | allowing shows the owner\'s number to that buyer only (thread and ad page) and the buyer\'s number to the owner (FR-PRIV-3, FR-PRIV-4) | Pass |
| TC168 | the owner can stop sharing; the buyer then sees no number and cannot ask again (FR-PRIV-3) | Pass |
| TC169 | a buyer who did not offer their own number stays private to the owner (FR-PRIV-4) | Pass |
| TC170 | an allowed number stays available after the deal is accepted, but a new ask needs a live offer again (FR-PRIV-3) | Pass |
| TC171 | a booking request lets the renter ask; both sides only see numbers after the owner allows (FR-PRIV-1, FR-PRIV-3) | Pass |
| TC172 | a different renter is not affected by someone else\'s approval (FR-PRIV-3) | Pass |
| TC173 | both people can write while the booking is live, and each sees "mine" correctly (FR-CHAT-1) | Pass |
| TC174 | the other person is notified, and the notification does not contain the message text (FR-CHAT-1, FR-PRIV-5) | Pass |
| TC175 | messages are validated: empty, blank and too long are refused (FR-CHAT-1) | Pass |
| TC176 | strangers, admins and visitors cannot read or write (FR-CHAT-1) | Pass |
| TC177 | it keeps working through confirmed and running; messages are stored as plain text (FR-CHAT-1) | Pass |
| TC178 | once the booking is over the chat is read-only for both (FR-CHAT-1) | Pass |
| TC179 | deleting the ad removes its chats with it (FR-CHAT-1) | Pass |
| TC180 | date helpers: real dates only, last day of a rental, overlap, and "today" in the marketplace time zone (BR-R4) | Pass |
| TC181 | availability: back-to-back bookings chain, an overdue vehicle stays booked, only dates are public (FR-RENT-4) | Pass |
| TC182 | a rental Vehicle needs a rent, not a price, and is never scored as a purchase (and a sale ad never as a rental) (FR-RENT-1, FR-REC-7) | Pass |
| TC183 | phone visibility rule: the buyer sees the owner number only when allowed; the owner sees the buyer number only if it was offered (FR-PRIV-3, FR-PRIV-4) | Pass |
| TC184 | only fixed columns can be changed by a booking transition, so a request can never choose a column (BR-R2) | Pass |
| TC185 | a date search when no rental exists at all returns an empty list, not an error (FR-RENT-3) | Pass |
| TC186 | brand (any letter case), from-year and to-year filters narrow the public list and combine with AND; a non-numeric year is refused with 400 (FR-SRCH-6) | Pass |

## Final project traceability note

Use the SRS canonical ID mapping in CHANGES_FROM_PROPOSAL.md. Existing test names are historical and have not been renamed. The recorded 187/187 result is not a new execution; rerun and update actual results before submission.
