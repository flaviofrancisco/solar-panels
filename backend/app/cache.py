"""Answers from the store, and asks APsystems only when the saved data isn't good enough."""

import asyncio
import json
from collections import defaultdict
from datetime import UTC, date, datetime, time, timedelta

from .apsystems import APsystemsError, Client
from .store import Saved, Store

# Devices can upload late, so a period is complete only some days after it ends.
SETTLE = timedelta(days=3)
# An empty answer may still be filled in later, so it takes longer to become final.
SETTLE_EMPTY = timedelta(days=30)
EMPTY_MAX_AGE = timedelta(days=1)
REFRESH_GUARD = timedelta(seconds=10)


def is_final(saved: Saved, end: date | None) -> bool:
    """Whether the data was saved late enough after `end` that it can't change anymore."""
    if end is None:
        return False
    settle = SETTLE_EMPTY if saved.data in (None, [], {}) else SETTLE
    return saved.at >= datetime.combine(end, time(), UTC) + settle


def cache_key(path: str, params: dict[str, str]) -> str:
    return f"{path}?{json.dumps(params, sort_keys=True)}"


class Cache:
    def __init__(self, store: Store):
        self.store = store
        self._locks: defaultdict[str, asyncio.Lock] = defaultdict(asyncio.Lock)

    async def fetch(
        self,
        client: Client,
        path: str,
        params: dict[str, str],
        max_age: timedelta,
        end: date | None = None,
        refresh: bool = False,
    ) -> tuple[Saved, APsystemsError | None]:
        """Return the data, plus the error if APsystems failed and older data was used.

        `end` is the last day the data covers. `refresh` ignores saved data unless it is final.
        """
        key = cache_key(path, params)
        # The lock makes simultaneous requests for one key cost a single call.
        async with self._locks[key]:
            saved = await self.store.load(key)
            if saved:
                if end and saved.data in (None, [], {}):
                    max_age = max(max_age, EMPTY_MAX_AGE) if end < saved.at.date() else max_age
                age = datetime.now(UTC) - saved.at
                if is_final(saved, end) or age < (REFRESH_GUARD if refresh else max_age):
                    return saved, None

            await self.store.count_call()
            try:
                data = await client.get(path, params)
            except APsystemsError as error:
                if saved:
                    return saved, error
                raise
            saved = Saved(data, datetime.now(UTC))
            await self.store.save(key, path, params, saved)
            return saved, None

    async def saved(self, path: str, params: dict[str, str]) -> Saved | None:
        """What is stored for this request, without ever asking APsystems."""
        return await self.store.load(cache_key(path, params))
