# Manual and front-end test cases

These cases are run by hand in the browser. The automated Jest tests (see `TEST_CASES.md`) check the server rules; these check what a person sees and clicks.

**Before you start:** run the database scripts, copy `.env.example` to `.env`, then `cd backend` and `npm start`. Open the site in a browser (`http://localhost:<PORT>`). Demo logins use the password `Demo1234`: `armaghan@autotrade.pk` and `roman@autotrade.pk` (verified), `newuser@autotrade.pk` (not verified). The admin login is the `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `.env`.

**How to fill the table:** write Pass or Fail in the Result column, with the date and your name. If a case fails, note it in `BUG_LOG.md`. No result is filled in yet because these cases have not been run.

| ID | Screen | Steps | Expected result | Result |
|---|---|---|---|---|
| MT01 | Home `#/` | Open the site without logging in | Home page shows the hero, search and recommendation form; no error in the browser console | |
| MT02 | Register `#/register` | Fill name, a new email and a valid password, submit | "Account created. Verify your CNIC to post ads and send offers." and the user is logged in | |
| MT03 | Register | Submit with an empty field, or an email already in use | Field error under the field, or a clear message; no account is created | |
| MT04 | Login `#/login` | Log in as `armaghan@autotrade.pk` / `Demo1234` | "Welcome back, Armaghan." and the menu shows My ads and My offers | |
| MT05 | Login | Log in with a wrong password | Error message; the user stays logged out; the message does not say whether the email exists | |
| MT06 | Login | Press the button more than 10 times in a minute with a wrong password | After about 10 tries the server refuses with a "too many requests" message | |
| MT07 | Browse `#/browse` | Filter by category Car, a city and a price range starting at 0 | Only matching active ads are listed; sold, rejected and inactive ads are not shown | |
| MT08 | Browse | Sort by distance after choosing a place | Nearest ads first; each card shows a distance | |
| MT09 | Browse | Type a place name in the place box | Place suggestions appear; picking one sets the search point | |
| MT10 | Vehicle `#/vehicle/<id>` | Open an ad while logged out | Details and photo show; the seller's phone number is hidden; offer box asks to log in | |
| MT11 | Verify `#/verify` | Log in as `newuser@autotrade.pk`, enter an invalid CNIC (for example 12345) | Error: the CNIC must have 13 digits | |
| MT12 | Verify | Upload a text file renamed to `.png` with a valid CNIC | Error: the file is not a real JPG, PNG or WebP image | |
| MT13 | Verify | Enter a valid 13-digit CNIC and a real card photo | "Sent. An admin will review it soon." and the status shows Pending | |
| MT14 | Verify | Enter a CNIC already linked to another account | Refused with a message that the value is already in use | |
| MT15 | Sell `#/sell` | Open Sell as the unverified `newuser` | Page says "Verify your CNIC to post ads" and no form is shown | |
| MT16 | Sell | As `roman@autotrade.pk`, post a Car with all fields and a photo | "Sent for approval..." and the ad appears in My ads as Pending, not in Browse | |
| MT17 | Sell | Enter a price of 0 or a model year of 1970 | Field errors; nothing is saved | |
| MT18 | Sell | Set a lowest price below 85% of the asking price | Refused with a field error that names the 85% rule | |
| MT19 | Sell | Post ads until the user has 10 pending or active ads, then try an eleventh | Refused: the limit of 10 is reached | |
| MT20 | Admin `#/admin` | Log in as admin, open the pending ads, approve one | The ad becomes Active, appears in Browse, and the seller gets a notification | |
| MT21 | Admin | Reject an ad with a reason | The ad becomes Rejected; the seller is notified with the reason; it cannot receive offers | |
| MT22 | Admin | Approve a CNIC request | The user gets the Verified badge and a notification; the card photo is deleted | |
| MT23 | Admin | Reject a CNIC request with a reason | The user stays unverified and sees the reason | |
| MT24 | Admin | Open the admin pages as a normal user (change the URL to `#/admin`) | The admin page is not shown; the server refuses admin data | |
| MT25 | Offers | As `armaghan`, open an ad owned by `roman` and send an offer of 2,500,000 (above the lowest price) | "Offer of ... sent to ..." and the offer appears in My offers | |
| MT26 | Offers | Send an offer below the seller's lowest price | The message "Price is too low, not acceptable." and no offer is created | |
| MT27 | Offers | Open your own ad as its owner | The offer box is not available (BR-6) | |
| MT28 | Offers | Send a second offer on the same ad | The first open offer is replaced; only one open offer per ad (BR-7) | |
| MT29 | Offers | As the seller, counter the offer, then as the buyer accept the counter | The ad becomes Sold; other open offers on it are declined; both users are notified | |
| MT30 | Chat | Send a short message inside an open offer | The other person sees it; a third user cannot open the offer | |
| MT31 | My ads `#/my-ads` | Edit an active ad, then mark it sold | Changes saved; once Sold the ad cannot be edited and cannot receive offers | |
| MT32 | My ads | Deactivate an ad, then reactivate it | "Ad deactivated." then "Ad reactivated and live again."; it disappears from Browse while inactive | |
| MT33 | My ads | As admin deactivate an ad; as the seller send a reactivation request | "Reactivation request sent to admin."; the ad stays hidden until the admin approves | |
| MT34 | My ads | Delete an ad you own | "Ad deleted." and it is removed from the list; another user cannot delete it | |
| MT35 | Notifications | Log in as the seller in one window and send an offer from the buyer in another | Within a few seconds the bell icon shows a new unread notification without refreshing the page | |
| MT36 | For you `#/for-you` | Save a budget of 0 | Refused: the budget must be greater than 0 | |
| MT37 | For you | Save a budget, a type and a minimum fuel average, then press Find my vehicles | Up to 5 active ads with a short reason each; none are sold or over budget | |
| MT38 | For you | Stop the Gemini key (blank `GEMINI_API_KEY` in `.env`) and restart, then repeat MT37 | Recommendations still appear, using the rule-based fallback | |
| MT39 | Layout | Narrow the browser window to about phone width | Menu, cards and forms stay readable; no sideways scrolling of the page | |
| MT40 | Security | Register a user named `<b>x</b>` and post an ad with `<script>` in the title | The text is shown as plain text everywhere; nothing is executed | |

## Notes for the tester

- Run MT01 to MT10 first (no login needed), then MT11 to MT19, then the admin cases, then offers and notifications.
- For MT35 use two browsers or one normal and one private window.
- After a full run, copy the Pass and Fail counts into `PROGRESS_LOG.md`.
