"""Keeps the database filled in the background, within the APsystems request quota."""

import asyncio
import calendar
import logging
from collections.abc import AsyncIterator
from datetime import date, datetime, timedelta

from pymongo.errors import PyMongoError

from .apsystems import APsystemsError
from .cache import SETTLE, Cache
from .config import load_settings
from .service import SolarService, System, build_service, month_ends

log = logging.getLogger("uvicorn.error")

CHECK_EVERY = 10 * 60
RETRY_AFTER_ERROR = 60 * 60
PAUSE = 2
DAYLIGHT = range(7, 23)
# What the regular updates use in a day. History only gets what is left after this.
CALLS_PER_DAY = 20
# Older days come back without numbers (seen in December 2026: nothing before September 1).
PANEL_HISTORY = timedelta(days=110)


async def update_current(service: SolarService, system: System) -> None:
    today = system.today()
    await service.summary(system)
    await service.battery(system)
    for period in ("day", "month", "year", "lifetime"):
        await service.energy(system, period, today)
    await service.panels(system, today)


async def fill_history(service: SolarService, system: System) -> AsyncIterator[None]:
    """Load everything that is complete, most urgent first. Saved data costs no call."""
    settled = system.today() - SETTLE
    start = system.created or settled
    days = [start + timedelta(days=i) for i in range((settled - start).days + 1)]

    for year in range(start.year, settled.year):
        yield await service.energy(system, "year", date(year, 12, 31))
    for month in reversed(month_ends(start, settled)):
        yield await service.energy(system, "month", month)
    # Oldest first, because APsystems deletes these.
    for day in days:
        if day >= system.today() - PANEL_HISTORY:
            yield await service.panels(system, day)
    for day in reversed(days):
        yield await service.energy(system, "day", day)


def history_allowance(budget: int, used: int, today: date) -> int:
    days_left = calendar.monthrange(today.year, today.month)[1] - today.day + 1
    return max(0, budget - used - CALLS_PER_DAY * days_left)


async def sync_once(service: SolarService, cache: Cache, budget: int) -> None:
    store = cache.store
    if await store.calls_this_month() >= budget:
        return
    system = await service.system()
    if datetime.now(system.zone()).hour in DAYLIGHT:
        await update_current(service, system)
    if service.warning:
        raise APsystemsError(service.warning)

    before = used = await store.calls_this_month()
    limit = used + history_allowance(budget, used, system.today())
    if used >= limit:
        return
    async for _ in fill_history(service, system):
        now_used = await store.calls_this_month()
        if service.warning:
            raise APsystemsError(service.warning)
        if now_used >= limit:
            break
        if now_used > used:
            used = now_used
            await asyncio.sleep(PAUSE)
    total = await store.calls_this_month() - before
    if total:
        log.info("Saved history from APsystems with %d requests", total)


async def run_sync(cache: Cache) -> None:
    while True:
        wait = CHECK_EVERY
        try:
            settings = load_settings()
            if not settings.missing and not settings.demo:
                service = build_service(settings, cache)
                await sync_once(service, cache, settings.monthly_budget)
        except (APsystemsError, PyMongoError) as error:
            log.warning("Sync stopped, trying again in an hour: %s", error)
            wait = RETRY_AFTER_ERROR
        except Exception:
            log.exception("Sync failed, trying again in an hour")
            wait = RETRY_AFTER_ERROR
        await asyncio.sleep(wait)
