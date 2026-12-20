#!/bin/sh
# Starts the backend and the frontend. Ctrl+C stops both.
cd "$(dirname "$0")" || exit 1
# Also keeps two copies of the app from using the same database file.
if nc -z 127.0.0.1 8000 2>/dev/null; then
  echo "Port 8000 is in use. If that is the app in Docker, run: docker compose stop app"
  exit 1
fi
(cd backend && uv sync -q)
[ -d frontend/node_modules ] || (cd frontend && npm install)
trap 'kill 0' EXIT INT TERM
(cd backend && uv run uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload) &
(cd frontend && npm run dev) &
wait
