#!/bin/sh
# Starts MongoDB in Docker, then the backend and the frontend. Ctrl+C stops the last two.
cd "$(dirname "$0")" || exit 1
(cd backend && uv sync -q)
[ -d frontend/node_modules ] || (cd frontend && npm install)
docker compose up -d --wait mongo || exit 1
trap 'kill 0' EXIT INT TERM
(cd backend && uv run uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload) &
(cd frontend && npm run dev) &
wait
