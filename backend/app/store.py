"""Where APsystems responses are kept: SQLite, or memory for demo mode and tests."""

import json
import sqlite3
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Protocol


@dataclass(frozen=True)
class Saved:
    data: Any
    at: datetime


class Store(Protocol):
    async def load(self, key: str) -> Saved | None: ...
    async def save(self, key: str, path: str, params: dict[str, str], saved: Saved) -> None: ...
    async def count_call(self) -> None: ...
    async def calls_this_month(self) -> int: ...


def this_month() -> str:
    return datetime.now(UTC).strftime("%Y-%m")


class MemoryStore:
    def __init__(self) -> None:
        self._rows: dict[str, Saved] = {}
        self._calls = 0

    async def load(self, key: str) -> Saved | None:
        return self._rows.get(key)

    async def save(self, key: str, path: str, params: dict[str, str], saved: Saved) -> None:
        self._rows[key] = saved

    async def count_call(self) -> None:
        self._calls += 1

    async def calls_this_month(self) -> int:
        return self._calls


class SQLiteStore:
    """`responses` holds one row per request, `calls` the request count per month.

    Queries run directly on the event loop: they take about a millisecond.
    """

    def __init__(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        # No WAL mode: it doesn't work reliably on a folder shared with a Docker container.
        self._db = sqlite3.connect(path, isolation_level=None)
        self._db.executescript("""
            CREATE TABLE IF NOT EXISTS responses (
                key TEXT PRIMARY KEY,
                path TEXT NOT NULL,
                params TEXT NOT NULL,
                data TEXT NOT NULL,
                saved TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS calls (month TEXT PRIMARY KEY, count INTEGER NOT NULL);
        """)

    async def load(self, key: str) -> Saved | None:
        row = self._db.execute("SELECT data, saved FROM responses WHERE key = ?", (key,)).fetchone()
        return Saved(json.loads(row[0]), datetime.fromisoformat(row[1])) if row else None

    async def save(self, key: str, path: str, params: dict[str, str], saved: Saved) -> None:
        self._db.execute(
            "INSERT OR REPLACE INTO responses VALUES (?, ?, ?, ?, ?)",
            (key, path, json.dumps(params), json.dumps(saved.data), saved.at.isoformat()),
        )

    async def count_call(self) -> None:
        self._db.execute(
            "INSERT INTO calls VALUES (?, 1) ON CONFLICT (month) DO UPDATE SET count = count + 1",
            (this_month(),),
        )

    async def calls_this_month(self) -> int:
        row = self._db.execute("SELECT count FROM calls WHERE month = ?", (this_month(),)).fetchone()
        return row[0] if row else 0

    def close(self) -> None:
        self._db.close()
