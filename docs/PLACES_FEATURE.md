# Place search and distance (added after Assignment 3)

Use this page to update the SRS, the SDS and the final report.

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
