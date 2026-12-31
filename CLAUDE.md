# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Dashboard for an APsystems home solar system: React frontend, FastAPI backend, SQLite. `README.md` covers setup, backups and how the sync behaves for the user.

## Commands

```sh
docker compose up -d --build        # run the app on :8000 (rebuild after any code change)
./dev.sh                            # live reload on :5173; first run `docker compose stop app`, both use :8000 and the same database file

cd backend
uv run pytest                       # all tests; no network or database needed
uv run pytest -k panels             # tests matching a name
uv run pytest tests/test_api.py::test_two_meters_are_added_together

cd frontend
npm run build                       # type check and bundle
npm run lint                        # oxlint
```

There are no frontend tests. Check UI changes in a browser, preferably with demo data:

```sh
DEMO=1 PORT=8137 docker compose -p solar-demo up -d --build   # beside the real app
docker compose -p solar-demo down                             # remove it
```

## The request quota shapes the design

The free APsystems plan reportedly allows 1,000 requests a month, and the running app uses real ones. Prefer `DEMO=1` or the fakes in the tests, and don't add polling or extra calls per page view. `MONTHLY_BUDGET` (default 900) limits only the background sync. Requests made by page views are counted but never blocked.

## Backend

A request flows through `main.py` (routes) → `service.py` (`SolarService`) → `cache.py` → `apsystems.py`, and `store.py` holds the results.

- **`Cache.fetch` is the only way to reach APsystems.** It counts calls, shares simultaneous requests for one key, and returns older data with the error when APsystems fails. The service exposes that error as `warning`.
- **What is stored is the raw APsystems response**, keyed by path and parameters. `SolarService` converts it on every read, so a change in parsing needs no migration.
- **`end` decides whether data is final.** Pass the last day the data covers. It is final only if it was *saved* at least 3 days after `end` (30 for empty answers), because devices upload late. Judging by the period's age alone would freeze a day that was saved halfway through. Refresh never reloads final data.
- **`sync.py`** runs inside the app process. It updates current data, then fills history with what the budget leaves after reserving `CALLS_PER_DAY`. It calls the same `SolarService` methods as the routes, so a new kind of data must be added there too if it should load in the background.
- **`System.kind`** is `storage`, `meter` or `ecu`, and picks the endpoints. Only the first two report consumption and grid use. `ecu` systems have production only.
- **`sun.py`** estimates sunrise and sunset from the city of the system's time zone, because APsystems gives no location. It costs no request. The main page needs it because the last reading can be hours old, so it can't tell whether it is night.
- **`store.py`** has `SQLiteStore` and `MemoryStore`. Demo mode and most tests use memory, so made-up numbers never reach the database. The file is `data/solar.sqlite3` (`DATABASE` overrides the path), which Docker mounts from the project folder. Only one app may use it at a time, and WAL mode must stay off because the folder is shared with a container. After a disk error it reopens the file and repeats the query, but never creates the file then, so a missing drive can't start an empty database. Docker's health check reads the database through `/api/health`.
- **`demo.py`** fakes the APsystems client, not the service, so demo data goes through the real parsing. Its system is a metered one.
- `.env` is read on every request in development. Docker Compose passes it as environment variables, so there the container must be recreated.

### APsystems API quirks

- Only the last path segment is signed, not the full path.
- Responses are HTTP 200 even for errors. The `code` field tells: 1001 is no data, 2004 is no access to that SID, 4000 can mean a bad signature.
- Values are strings, and lists can contain `null` for days without data. Panel rows are `"inverter-channel-energy"` and can end in `null`.
- The 5-minute power feed's total lags during the current day, so today's total comes from the summary.
- Systems with one device have no hourly request: `hourly()` in `service.py` derives the hours from the 5-minute power, scaled to the day's total except for today.
- Panel output is only available for the last 3 to 4 months. Power curves go back to installation.
- ECU ids can be `main-virtual`. Data endpoints want the virtual part.

## Frontend

`App.tsx` holds all state: selected view (home, days, months, years; kept in the address as `#days` etc.), day, details tab, metric and refresh counter. `useApi` in `api.ts` loads a path, or nothing when it is null, and keeps the previous data while loading. Raising `refresh` adds `refresh=true` to one request only.

- `/api/days` (every day since installation) feeds the bars, month totals, headline and "usually" comparison. Only the selected day's power and panels are loaded separately, after a short delay so that skimming through days doesn't cost requests. Panels load only when their tab is open.
- `Home.tsx` is the main page. It always shows production. The sun in `Sky.tsx` follows the last reading as a share of the capacity, and moves along an arc from sunrise to sunset (the registered `--t` property in `index.css`, which the browser can animate). It loads today's energy, which the views share, so it adds no requests.
- `Comparisons.tsx` has the two views that compare years. The table of months is a heat map on one scale for all years. Selecting a month there opens its days (`MonthDays.tsx`), and a day there opens its hours and power curve (`DayHours.tsx`). Opening a day selects it in `App.tsx`, which loads its energy as usual. The rest only uses `/api/days`, so it costs no requests.
- `Year.tsx` is one row per year, and the bars are also the day picker (a `slider` with keyboard and touch support). All years share one scale and calendar so they can be compared.
- `useSteadyYear` corrects the scroll position when the details move to another year, so the clicked row stays in place.
- Dates are ISO strings handled in UTC through `dates.ts`. "Today" comes from the backend, in the system's time zone.
- Styling is Tailwind CSS v4. `index.css` holds the theme and the few rules utilities can't express. The dark blue glass areas (`glass` in `styles.ts`) look the same in light and dark mode, only the page around them changes. Inside them `--ink`, `--ink-2` and `--line` switch to the glass colors, so the same classes work on both. Each metric has one fixed color (`bg-produced`, `bg-consumed`, `bg-exported`, `bg-imported`; `var(--color-produced)` etc. in charts).
- `styles.ts` has shared class strings, `hooks.ts` the shared hooks, `ui.tsx` the shared components. Table defaults (`data-table`) are in the components layer, so any utility on a cell overrides them.
- Motion follows `prefers-reduced-motion`: CSS through `motion-safe:`, charts through `useChartMotion`. Changing page uses a view transition (`useView` in `App.tsx`).

## Network access

The app has no login and is deliberately open to the home network over IPv4 (`0.0.0.0` in `compose.yaml`).
