"""Where APsystems responses are kept: MongoDB, or memory for demo mode and tests."""

from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, Protocol

from pymongo import AsyncMongoClient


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


class MongoStore:
    """`responses` holds one document per request, `calls` the request count per month."""

    def __init__(self, url: str, database: str = "solar") -> None:
        self._client = AsyncMongoClient(url, tz_aware=True, serverSelectionTimeoutMS=5000)
        self._db = self._client[database]

    async def load(self, key: str) -> Saved | None:
        row = await self._db.responses.find_one({"_id": key})
        return Saved(row["data"], row["saved"]) if row else None

    async def save(self, key: str, path: str, params: dict[str, str], saved: Saved) -> None:
        document = {"path": path, "params": params, "data": saved.data, "saved": saved.at}
        await self._db.responses.replace_one({"_id": key}, document, upsert=True)

    async def count_call(self) -> None:
        await self._db.calls.update_one({"_id": this_month()}, {"$inc": {"count": 1}}, upsert=True)

    async def calls_this_month(self) -> int:
        row = await self._db.calls.find_one({"_id": this_month()})
        return row["count"] if row else 0

    async def close(self) -> None:
        await self._client.close()
