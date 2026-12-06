# EV Tracker

A personal app for tracking public EV charging: cost, energy, distance and efficiency, with a dashboard of trends.

- **Live app:** https://neilg-cld.github.io/ev-tracker/
- **Data:** not in this repo. It lives in a secret Gist on your GitHub account (file `ev-tracker-data.json`) and in each browser's local storage. Every save is a Gist revision you can restore.
- **No build step.** Plain HTML, CSS and JavaScript. Chart.js 4 and the Saira Semi Condensed font (SIL Open Font License, `vendor/fonts/OFL-Saira.txt`) are vendored in `vendor/`.

## Files

| File | Purpose |
|---|---|
| `index.html` | Page shell |
| `css/app.css` | Cockpit theme and instrument cluster styles |
| `js/metrics.js` | All calculations (pure, no DOM): derived values per charge, 12-month windows, monthly and yearly series, gap finder, sync merge |
| `js/store.js` | Local storage and Gist sync |
| `js/reader.js` | Reads charging-app screenshots with Claude, using the user's own Anthropic API key |
| `js/app.js` | Screens: Dashboard, Add, Sessions, Gaps, Settings |
| `sw.js`, `manifest.webmanifest` | Installable app, opens offline |

## How the numbers are worked out

- **Cost per 100 km** = spend in the period ÷ km driven in the period (odometer interpolated to the period ends) × 100. Free charges count as €0.
- **€/kWh paid** = spend ÷ kWh, paid charges only.
- **km/kWh** = km between two charges ÷ battery used between them (end % of the last charge minus start % of this one, times usable capacity). Gaps under 5% are ignored.
- **Petrol comparison** = km × litres per 100 km ÷ 100 × petrol price (set in Settings).
- **Gap estimates**: kWh from the battery % gained at your typical grid kWh per 1%; cost at the median price for that supplier within 120 days. Estimates are marked and replaced when a real value is entered.

## Sync

Sync merges by record: each charge carries an `updatedAt`, the newer copy wins, and deletions are kept as markers so they reach every device.

## Versions

The version number shows in the header and Settings. Every release bumps `APP_VERSION` in `js/app.js` and adds a `CHANGELOG` entry (newest first), which the app shows under Settings, What's new. Your data's own history is kept as Gist revisions, and Settings has a one-tap backup download.
