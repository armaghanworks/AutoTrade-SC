# AutoTrade

A verified vehicle marketplace with offers and AI-assisted recommendations.
Software Construction (SEL-311) Lab Group Project, Bahria University Islamabad, Fall 2026.

Repository: https://github.com/armaghanworks/AutoTrade-SC

## Problem

Online vehicle classifieds are open notice boards: ads are often fake, duplicated or already sold,
buyers do not know who they are dealing with, and sellers have no organised way to receive offers.

AutoTrade adds rules that the server enforces:

- CNIC check reviewed by an admin, with a **Verified** badge (only verified users can post ads or make offers)
- Admin approval for every ad and a fixed ad lifecycle (Pending, Active, Sold, Rejected)
- Formal offers that the seller accepts or rejects
- AI recommendations (Google Gemini) chosen only from ads that exist on the site, with a rule-based fallback
- Notifications when an offer, ad or verification status changes

Fingerprint or NADRA verification is out of scope.

## Technology

| Layer | Technology |
|---|---|
| Front end | HTML, CSS, JavaScript |
| Back end | Node.js, Express, ES6 classes |
| Database | Oracle |
| Security | bcrypt, JSON Web Tokens |
| AI | Google Gemini API (free tier), called from the server only |
| Testing | Jest, Supertest |

## Architecture

Routes and middleware, controllers, services (business rules), repositories (all SQL), models, and an error-handling layer.
See `docs/AutoTrade_SDS.pdf` for the diagrams.

## Project structure

```
docs/          SRS, SDS, low-fidelity prototype
database/      SQL scripts (create tables, seed data, queries)
backend/       Node.js server (src/ and tests/)
frontend/      Web pages
```

## How to run

1. Install Node.js (LTS) and Oracle.
2. Create the database user and tables: run the scripts in `database/` in order (`01_create_tables.sql`, then `02_seed_data.sql`).
3. Copy `.env.example` to `.env` and fill in your own values. **Never commit `.env`.**
4. Install and start the server:
   ```
   cd backend
   npm install
   npm start
   ```
5. Open the front end in a browser at the address shown in the terminal.
6. Run the tests with `npm test`.

## Database setup

Create a dedicated application user (do not use SYSTEM), grant it the rights needed to create tables, then run the scripts.
The seed script creates the categories, locations and one admin account; change the admin password after the first login.

## Members

| Name | Enrollment | GitHub |
|---|---|---|
| Muhammad Roman | 09-131242-046 | [romio7619](https://github.com/romio7619) |
| Muhammad Armaghan Khan | 09-131242-052 | [armaghanworks](https://github.com/armaghanworks) |

Instructor: Engr. Saad Mazhar Khan

## Screenshots

(screenshots of the running website here for the final submission.)

## Git workflow

- `main` always works.
- Each feature is built on its own branch and merged by a pull request reviewed by the other member.
- Commit messages describe what changed.
- `PROGRESS_LOG.md` is updated every week.
