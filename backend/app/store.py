"""Where APsystems responses are kept: SQLite, or memory for demo mode and tests."""

import json
import logging
import sqlite3
from contextlib import suppress
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Protocol

log = logging.getLogger("uvicorn.error")

# The drive or the Docker mount went away. A connection doesn't recover from this by itself.
LOST_FILE = (sqlite3.SQLITE_IOERR, sqlite3.SQLITE_CANTOPEN)


@dataclass(frozen=True)
class Saved:
    data: Any
    at: datetime


class Store(Protocol):
    async def load(self, key: str) -> Saved | None: ...
    async def save(self, key: str, path: str, params: dict[str, str], saved: Saved) -> None: ...
    async def count_call(self) -> None: ...
    async def calls_this_month(self) -> int: ...
    async def check(self) -> None: ...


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

    async def check(self) -> None:
        pass


class SQLiteStore:
    """`responses` holds one row per request, `calls` the request count per month.

    Queries run directly on the event loop: they take about a millisecond.
    """

    def __init__(self, path: Path) -> None:
        self._path = path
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

    def _run(self, sql: str, params: tuple[str, ...] = ()) -> list[Any]:
        """Run one statement, and once more on a new connection if the file was lost."""
        try:
            return self._db.execute(sql, params).fetchall()
        except sqlite3.Error as error:
            # The low byte is the general code, the rest tells which operation failed.
            if getattr(error, "sqlite_errorcode", 0) & 0xFF not in LOST_FILE:
                raise
            self._reopen()
            log.warning("Reopened the database after an error: %s", error)
            return self._db.execute(sql, params).fetchall()

    def _reopen(self) -> None:
        # "rw" never creates the file: if the drive is missing, this must fail and not start an
        # empty database. The old connection stays until then, so the next query tries again.
        db = sqlite3.connect(f"{self._path.absolute().as_uri()}?mode=rw", uri=True, isolation_level=None)
        with suppress(sqlite3.Error):
            self._db.close()
        self._db = db

    async def load(self, key: str) -> Saved | None:
        rows = self._run("SELECT data, saved FROM responses WHERE key = ?", (key,))
        return Saved(json.loads(rows[0][0]), datetime.fromisoformat(rows[0][1])) if rows else None

    async def save(self, key: str, path: str, params: dict[str, str], saved: Saved) -> None:
        self._run(
            "INSERT OR REPLACE INTO responses VALUES (?, ?, ?, ?, ?)",
            (key, path, json.dumps(params), json.dumps(saved.data), saved.at.isoformat()),
        )

    async def count_call(self) -> None:
        self._run(
            "INSERT INTO calls VALUES (?, 1) ON CONFLICT (month) DO UPDATE SET count = count + 1",
            (this_month(),),
        )

    async def calls_this_month(self) -> int:
        rows = self._run("SELECT count FROM calls WHERE month = ?", (this_month(),))
        return rows[0][0] if rows else 0

    async def check(self) -> None:
        """Raise an error if the database can't be read."""
        self._run("SELECT count(*) FROM calls")

    def close(self) -> None:
        self._db.close()
