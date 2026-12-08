# Progress Log

One row per piece of work, with the real date, the person who did it, and a link to the commit. Dates and commit ids come from `git log`. Rows for work that is not committed yet are marked, and must be completed with the real commit id when it is pushed.

Commit links use `https://github.com/armaghanworks/AutoTrade-SC/commit/<id>`.

| Week | Date | What was done | Who did it | Problems met | Next step | Commit link |
|---|---|---|---|---|---|---|
| 1 | 29 Nov 2026 | Repository created with the initial commit | Muhammad Armaghan Khan | The repository was created after the 18 Nov proposal date | Project skeleton and wireframes | [18d9a9c](https://github.com/armaghanworks/AutoTrade-SC/commit/18d9a9c) |
| 1 | 30 Nov 2026 | Project skeleton, .gitignore and environment template | Muhammad Armaghan Khan | None | Low-fidelity wireframes | [0d27df4](https://github.com/armaghanworks/AutoTrade-SC/commit/0d27df4) |
| 1 | 30 Nov 2026 | Low-fidelity wireframes for the main screens | Muhammad Armaghan Khan | None | Start this log, then SRS and SDS | [2f8b8c6](https://github.com/armaghanworks/AutoTrade-SC/commit/2f8b8c6) |
| 1 | 30 Nov 2026 | Progress log started and the Week 1 entry revised | Muhammad Armaghan Khan | The log file was deleted and re-added several times | Keep one version of the file | [b8d78bc](https://github.com/armaghanworks/AutoTrade-SC/commit/b8d78bc) |
| 2 | 3 Dec 2026 | Software Requirements Specification added | Muhammad Roman | None | SDS with diagrams | [2983f87](https://github.com/armaghanworks/AutoTrade-SC/commit/2983f87) |
| 2 | 3 Dec 2026 | Software Design Specification with diagrams added | Muhammad Roman | None | Add the approved proposal | [6979ef5](https://github.com/armaghanworks/AutoTrade-SC/commit/6979ef5) |
| 2 | 3 Dec 2026 | Approved project proposal added to the repository | Muhammad Roman | None | Add the database scripts and the code | [8d2454f](https://github.com/armaghanworks/AutoTrade-SC/commit/8d2454f) |
| 3 | 7 Dec 2026 | Front-end files added | Muhammad Armaghan Khan | None | Backend and database | [aa8a21b](https://github.com/armaghanworks/AutoTrade-SC/commit/aa8a21b) |
| 3 | 7 Dec 2026 | Minimum floor percentage for offers and price calculation updated in sell.js | Muhammad Armaghan Khan | The percentage had to match the backend rule | Check the number in the docs | [a96d24a](https://github.com/armaghanworks/AutoTrade-SC/commit/a96d24a) |
| 3 | 7 Dec 2026 | Database scripts added | Muhammad Roman | The database folder had been deleted by mistake in an earlier commit | Run the scripts on Oracle | [46807bc](https://github.com/armaghanworks/AutoTrade-SC/commit/46807bc) |
| 3 | 7 Dec 2026 | Merged the docs/srs-sds branch | Muhammad Roman | Merge conflicts around the progress log | Remove the nested repository | [f5c8787](https://github.com/armaghanworks/AutoTrade-SC/commit/f5c8787) |
| 3 | 7 Dec 2026 | Removed an accidental nested repository and restored the progress log | Muhammad Armaghan Khan | A second .git folder was inside the project | Admin features | [a740249](https://github.com/armaghanworks/AutoTrade-SC/commit/a740249) |
| 3 | 7 Dec 2026 | Admin features: ad management and reactivation requests | Muhammad Armaghan Khan | None | Budget input | [b375cd6](https://github.com/armaghanworks/AutoTrade-SC/commit/b375cd6) |
| 3 | 7 Dec 2026 | Budget input unified on the For you and home pages, with session storage | Muhammad Armaghan Khan | The budget was entered in two different ways | Environment file | [d420248](https://github.com/armaghanworks/AutoTrade-SC/commit/d420248) |
| 3 | 7 Dec 2026 | Environment template and .gitignore improved | Muhammad Armaghan Khan | Variables were missing from .env.example | Code review and test run | [242c91f](https://github.com/armaghanworks/AutoTrade-SC/commit/242c91f) |
| 4 | 8 Dec 2026 | Code review and full test run: 11 tests failed, then all 108 passed after the fixes in `docs/BUG_LOG.md` | (name of the member who commits it) | Failing tests, missing login limit, upload type check, cached sold ads | Commit each fix on its own branch with a pull request | (add commit id after you commit) |
| 4 | (date) | Documentation brought up to date (README, test cases, change notes, bug log) | (name) | Docs still said 5 ads and 15% | Update SRS and SDS PDFs | (add commit id) |
| 4 | (date) | SRS and SDS updated to 10 tables, 10-ad limit, 85% lowest price | (name) | None yet | Final report and high-fidelity prototype | (add commit id) |
| 4 | (date) | Final report, high-fidelity prototype link, tag v1.0 | (name) | None yet | Viva preparation | (add commit id) |

## Commit count so far (from `git shortlog`)

| Member | Commits | Different days |
|---|---|---|
| Muhammad Armaghan Khan (also appears as "Armaghan") | 20 | 3 (29 Nov, 30 Nov, 7 Dec) |
| Muhammad Roman (appears as "Mohammad Roman") | 5 | 2 (3 Dec, 7 Dec) |

The proposal asks for at least 15 meaningful commits per member on at least 5 different days. The rows marked "Week 4" are planned work that is not committed yet. Add each row's commit id only after the work is really committed on that day.
