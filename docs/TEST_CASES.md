# Automated test cases

Run with `cd backend && npm test`. **All 108 cases passed on the last full run (9 suites, 108 of 108, 8 Dec 2026)**; re-run on your own machine before you submit and change a row if it fails. IDs match the requirement numbers in the SRS where one is named. TC54 to TC62 check the Oracle driver with a fake `oracledb`; the rest use an in-memory test database and a fake AI client. The real Oracle database and the real Gemini service are tested by hand (see the README).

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

Note: in `backend/tests/ads-offers.test.js` the test `TC33 admin can list and remove any user ad` shares its ID with the preferences test. Rename it to `TC107` so every ID is unique.
