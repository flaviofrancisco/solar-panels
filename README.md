# Solar panels

A dashboard for an APsystems solar system. Every day since installation is a bar, with one row per year on the same calendar. Select a day to see its power curve and the output of each panel. Two more tabs compare the same month across years, and whole years. If the system has a meter or storage unit, it also shows consumption and grid use.

React frontend, FastAPI backend, MongoDB database. The backend signs the requests, so the app secret never reaches the browser.

## Setup

Copy `.env.example` to `.env` and fill it in. `SID` is on the account information page of the EMA app.

## Run with Docker

```sh
docker compose up -d --build
```

Open http://localhost:8000. To use another port: `PORT=9000 docker compose up -d`. After changing `.env`, run `docker compose up -d` again.

## Saved data

Everything the app gets from APsystems is stored in MongoDB, in the `solar` database. Pages load from there.

A background sync fills it while the app runs:

- Current data is updated every 4 hours between 7:00 and 23:00, or when you press Refresh.
- History since installation is loaded step by step: yearly and monthly totals, then the output of each panel (APsystems only has the last 3 to 4 months), then the power curve of every day. A period that ended more than 3 days ago is loaded once and never again.
- The sync stops at 900 requests per month, because the free APsystems plan is reported to allow 1,000. Set `MONTHLY_BUDGET` in `.env` to change that. History only uses what the regular updates leave over, so it can take a few months to complete.
- If APsystems fails, the app shows the saved data and says so.

To look at the data, connect MongoDB Compass to `mongodb://127.0.0.1:27017`. `responses` has one document per request, `calls` the number of requests per month.

To back it up or restore it:

```sh
docker compose exec -T mongo mongodump --db solar --archive --gzip > solar.archive.gz
docker compose exec -T mongo mongorestore --archive --gzip --drop < solar.archive.gz
```

The data lives in a Docker volume. `docker compose down` keeps it, `docker compose down -v` deletes it.

## Run for development

Needs [uv](https://docs.astral.sh/uv/), Node 22 and Docker for MongoDB. Port 8000 must be free, so stop the app container first.

```sh
docker compose stop app
./dev.sh
```

Open http://localhost:5173. Run the tests with `cd backend && uv run pytest`. Set `TEST_MONGO_URL=mongodb://127.0.0.1:27017` to include the database test.

To see the app with made-up data, including consumption: `DEMO=1 ./dev.sh`.

## Good to know

- The app has no login. Any device on the same network can open it, at `http://<this computer's address>:8000`, so don't forward the port on your router. To limit it to this computer, change `0.0.0.0` to `127.0.0.1` in `compose.yaml`. The database only accepts connections from this computer.
- If some ECUs have a meter or storage unit and others don't, only those with one are counted.

API reference: [APsystems OpenAPI User Manual](https://file.apsystemsema.com:8083/apsystems/resource/openapi/Apsystems_OpenAPI_User_Manual_End_User_EN.pdf).
