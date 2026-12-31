# Solar panels

A dashboard for an APsystems solar system. The main page shows the power right now, as a sun that shines brighter the more your panels produce and a moon in its current phase at night, with today's energy and the capacity of the panels. The sun moves along an arc between the estimated sunrise and sunset. The top of every page is a sky that follows the time of day at the panels, and turns grey when they produce much less than a clear sky would give. A bar at the top of the page (at the bottom on screens narrower than 1024 px, such as phones) switches between Now, Day by day, Months by year, Year by year and Sun hours.

In the first, every day since installation is a bar, with one row per year on the same calendar. Select a day to see its power curve, the energy of each hour and the output of each panel. Two more tabs compare the same month across years, and whole years. Select a month there to see it day by day, and a day to see its hours and power curve. If the system has a meter or storage unit, it also shows consumption and grid use.

Sun hours is a heat map of one year, with the days 1 to 31 as rows, the months as columns and a list to choose the year. Each cell is the time from the first to the last reading with output that day, and below are the total hours of each month and the average per day. Select a day to open it in Day by day. Today is left out.

React frontend, FastAPI backend, SQLite database. The backend signs the requests, so the app secret never reaches the browser.

## Screenshots

These show the demo mode, so the numbers are made up.

**Main page:** the power right now, with a sun that follows the time of day along an arc, today's energy and the capacity of the panels.

![Main page at midday in June: a blue sky with the sun on its arc, 2.42 kW, 19.5 kWh today, 4.92 kW capacity and links to the three views](docs/screenshots/main.png)

At night:

![Main page at night: a dark sky with stars, a new moon and 0 W](docs/screenshots/main-night.png)

On a phone, the bar that switches pages moves to the bottom:

<img src="docs/screenshots/main-mobile.png" width="390" alt="Main page on a phone at midday in June: the sun on its arc above 2.42 kW, 19.5 kWh today, and the tab bar with Now, Days, Months and Years at the bottom">

**Day by day:** every day since installation, with the details of the selected day.

![Daily production in one row per year, with the power curve of 14 June 2026 and where the energy went](docs/screenshots/day.png)

**Months by year:** the same month in each year, as bars and as a heat map.

![Bar chart and heat map of monthly production in 2024, 2025 and 2026](docs/screenshots/months.png)

Select a month to see its days:

![Bar chart of the production of each day in June 2026](docs/screenshots/month-days.png)

Select a day to see its hours:

![Bar chart of the production of each hour on 14 June 2026](docs/screenshots/day-hours.png)

**Year by year:** whole years, with the best month of each.

![Total production of 2024, 2025 and 2026 with the best month and the days with data](docs/screenshots/years.png)

## Setup

Copy `.env.example` to `.env` and fill it in. `SID` is on the account information page of the EMA app.

## Run with Docker

```sh
docker compose up -d --build
```

Open http://localhost:8000. To use another port: `PORT=9000 docker compose up -d`. After changing `.env`, run `docker compose up -d` again.

## Saved data

Everything the app gets from APsystems is stored in a SQLite database. Pages load from there.

A background sync fills it while the app runs:

- Current data is updated every 4 hours between 7:00 and 23:00, or when you press Refresh.
- History since installation is loaded step by step: yearly and monthly totals, then the output of each panel (APsystems only has the last 3 to 4 months), then the power curve of every day. A period that ended more than 3 days ago is loaded once and never again.
- The sync stops at 900 requests per month, because the free APsystems plan is reported to allow 1,000. Set `MONTHLY_BUDGET` in `.env` to change that. History only uses what the regular updates leave over, so it can take a few months to complete.
- If APsystems fails, the app shows the saved data and says so.
- Sun hours reads only what is saved, so opening it costs no requests. Days that aren't saved yet are empty cells until the sync adds them. Demo mode makes them up right away.

The database is one file, `data/solar.sqlite3`. Any SQLite viewer can open it. `responses` has one row per request, `calls` the number of requests per month.

If the drive with the database disconnects, the app opens the file again on the next query. While that fails, pages show the error and `docker compose ps` reports the app as unhealthy. If it stays that way once the drive is back, run `docker compose restart app`.

To back it up, stop the app and copy the file. To restore it, put the copy back the same way.

```sh
docker compose stop app
cp data/solar.sqlite3 solar-backup.sqlite3
docker compose start app
```

## Run for development

Needs [uv](https://docs.astral.sh/uv/) and Node 22. It uses the same database file as the Docker app, so stop that first.

```sh
docker compose stop app
./dev.sh
```

Open http://localhost:5173. Run the tests with `cd backend && uv run pytest`.

To see the app with made-up data, including consumption: `DEMO=1 ./dev.sh`.

## Good to know

- The power on the main page is the last saved reading, with its time below it. It can be up to 4 hours old during the day. Press Refresh for the newest one.
- Day and night on the main page are estimated from the system's time zone, so they can be some minutes off.
- Sun hours are measured to 5 minutes on systems with one device. With several devices they come from hourly energy, so every hour with any output counts whole.
- The app has no login. Any device on the same network can open it, at `http://<this computer's address>:8000`, so don't forward the port on your router. To limit it to this computer, change `0.0.0.0` to `127.0.0.1` in `compose.yaml`.
- If some ECUs have a meter or storage unit and others don't, only those with one are counted.

API reference: [APsystems OpenAPI User Manual](https://file.apsystemsema.com:8083/apsystems/resource/openapi/Apsystems_OpenAPI_User_Manual_End_User_EN.pdf).

## License

Copyright © 2026 Flavio Francisco. All rights reserved.

**Commercial use is reserved to the copyright holder.** Nobody else may use this project commercially without a written commercial license, which requires paying royalties or fees on agreed terms. To request one, contact Flavio Francisco.

Non-commercial use is allowed under [Creative Commons Attribution-NonCommercial 4.0 International](LICENSE) (CC BY-NC 4.0): you may use, share and change it for non-commercial purposes, as long as you give credit, link to the license and say what you changed.

The Figtree font has its own license, the [SIL Open Font License](frontend/public/OFL.txt).
