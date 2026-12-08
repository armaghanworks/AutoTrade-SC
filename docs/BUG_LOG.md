# Bug log

Each entry has the cause, how it was found, the fix and the fixing commit. The "Fixing commit" column must be filled with the real commit id after the fix is committed.

| ID | Problem | Cause | How it was found | Fix | Fixing commit |
|---|---|---|---|---|---|
| BUG-01 | A buyer could save a budget of 0 in the recommendation preferences, so the For you page found nothing (TC33 failed). | `savePreferences` validated the budget with `min: 0`, which allows 0. | Running `npm test`: TC33 returned 200 instead of 400, and TC34 failed after it because preferences had been saved. | Changed the check to `gt: 0` in `RecommendationService.savePreferences`. The price slider still starts at 0. | (add commit id) |
| BUG-02 | TC28 and TC29 failed after the hidden lowest price was added. | The tests offered Rs 2,400,000 on a Rs 2,850,000 ad, below the 85% floor (Rs 2,422,500), so the server correctly refused with 400. | `npm test` showed 400 instead of 201. Checking `MIN_FLOOR_PERCENT = 85` explained it. | Test offer raised to Rs 2,500,000 in `ads-offers.test.js`. | (add commit id) |
| BUG-03 | Seven negotiation tests and three inactive-ad tests failed with 409. | One seller account posted more than 10 ads in a test file, which is refused by BR-9 (limit of 10). | Reading the 409 message in the Jest output, then counting the ads posted per file. | Added an `afterEach` that deletes the seller's ads in `negotiation.test.js` and `inactive.test.js`. | (add commit id) |
| BUG-04 | A text file renamed to `.png` was accepted as a CNIC or vehicle photo. | The upload filter trusted the browser's MIME type, which a client can fake. | Code review of `middleware/uploads.js`. | Added `checkRealImage`: the first bytes of the saved file must match JPG, PNG or WebP, otherwise the file is deleted and a 400 is returned. New test TC10b. | (add commit id) |
| BUG-05 | Passwords could be guessed by repeating login requests without limit. | `/auth/login` and `/auth/register` had no rate limit. | Code review of `routes/index.js`. | Added `authLimit` (10 per minute), switched off when `NODE_ENV` is `test`. | (add commit id) |
| BUG-06 | A recommendation list could still show an ad that was sold or hidden in the last minute. | The 60 second cache in `RecommendationService` was only cleared when preferences changed. | Code review against BR-12 ("only active ads"). | Cached items are re-checked with `findActiveByIds`; if any is no longer active the cache entry is dropped and a new list is built. | (add commit id) |
| BUG-07 | City names were written into the page without escaping in one place. | `cityOptions` in `frontend/js/store.js` used `${l.city}` directly. | Code review of the front end. | Added an `esc()` function and used `${esc(l.city)}`. | (add commit id) |
| BUG-08 | TC104 failed after an admin deactivated an ad. | The server now returns `deactivatedBy: 'ADMIN'`, but the test expected only `id` and `status`. | `npm test`: object comparison failed. | Updated the expected object in `inactive.test.js`. | (add commit id) |
| BUG-09 | Two tests had the same ID (TC33 and TC104), so the test table was ambiguous. | New tests were added without checking the existing numbers. | Listing all test names with `grep`. | The second TC104 was renamed TC106 and the admin ad-removal test becomes TC107. | (add commit id) |
| BUG-10 | The docs said BR-9 was 5 ads and the lowest price was at least 15%, but the code uses 10 ads and 85%. | The numbers were changed in code and not in the documents. | Comparing the proposal and the docs with `ListingService` and `utils/negotiation.js`. | Docs corrected: `CHANGES_AFTER_A3.md`, `TEST_CASES.md`, `CHANGES_FROM_DBMS_PROJECT.md`, `README.md`. | (add commit id) |

## Known limitations (not bugs, to be explained in the report)

- The hidden lowest price is always between 85% and 100% of the asking price, so a determined buyer with several accounts could estimate it. The attempt limit is kept in memory and resets when the server restarts.
- Rate limits and the recommendation cache are in memory, so they reset on restart and are not shared between servers.
- Two requests that arrive at exactly the same moment could pass the 10-ad check together. A database constraint or a transaction would be needed to prevent this.
- A CNIC number is stored as soon as a request is pending, so someone could submit another person's number first. The admin review rejects it and frees the number.
- Login tokens last 2 hours and cannot be cancelled before then.
