# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

One person, the owner of a home APsystems solar system. They check it on their phone for quick looks during the day, and on a laptop or desktop when they sit down to go through history. Not shared with other household members as a primary audience.

## Product Purpose

A private dashboard for one home solar installation. The most frequent job is the glance: is the system producing right now, and how much has it made today. Behind that sits the history since installation: every day, the same month across years, whole years, plus the power curve, hourly energy and per-panel output of any day. Systems with a meter or storage also show consumption and grid use. Success is that a glance answers "is it producing" in a second, and history is easy to read rather than dense.

## Positioning

It reads the owner's own system through the APsystems API, stores every response locally, and works within a small monthly request quota, so it shows years of the owner's own data without depending on the vendor app. The main page tells day from night by estimated sunrise and sunset, not by the last reading.

## Operating Context

Opened from a phone browser on the home network, or from a desktop browser. No login. Data updates every 4 hours during the day or on Refresh. Readings can be hours old.

## Capabilities and Constraints

- Views: Now (home), Day by day, Months by year, Year by year; kept in the address hash.
- Every page view counts against a quota of about 1,000 requests a month: no polling, no extra requests per page view. Only the selected day's power and panels load, after a short delay.
- System kinds: `storage`, `meter`, `ecu`. Only the first two have consumption and grid data.
- Panel output exists only for the last 3 to 4 months.
- Metric colours are fixed per metric: produced, consumed, exported, imported.
- React, Tailwind CSS v4, Recharts. No frontend tests; check in a browser with `DEMO=1`.
- Must respect `prefers-reduced-motion` and both light and dark colour schemes.

## Brand Commitments

- Name: "Solar panels".
- The sun and moon moving along an arc from sunrise to sunset on the main page stays as the core idea (restyling is fine).
- Copy is plain, sentence-case English that speaks to the owner ("your panels").

## Evidence on Hand

- Demo mode (`DEMO=1`) produces synthetic data through the real parsing.
- README screenshots in `docs/screenshots/` show the current app with demo data.

## Product Principles

1. The glance comes first: current power and today's energy readable in one second on a phone.
2. Calm over dense: fewer things on screen at a time, more space, plain sentences instead of crowded stats.
3. Never spend requests for looks: design within the quota.
4. Honest about staleness: say when data is old or saved data is shown.

## Accessibility & Inclusion

Keyboard operable charts and day picker, reduced-motion support, readable contrast in light and dark mode.
