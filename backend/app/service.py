"""Turns APsystems responses into one shape, whatever hardware the system has."""

import asyncio
import calendar
from dataclasses import dataclass
from datetime import date, datetime, timedelta, tzinfo
from itertools import pairwise
from typing import Any, Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from .apsystems import APsystemsClient, APsystemsError, Client
from .cache import Cache
from .config import Settings
from .demo import SID as DEMO_SID
from .demo import DemoClient

Period = Literal["day", "month", "year", "lifetime"]
Kind = Literal["storage", "meter", "ecu"]

API = "/user/api/v2/systems"
METRICS = ("produced", "consumed", "imported", "exported", "charge", "discharge")
LIVE_MAX_AGE = timedelta(hours=4)
SLOW_MAX_AGE = timedelta(days=1)


class InvalidDate(ValueError):
    pass


@dataclass(frozen=True)
class System:
    sid: str
    capacity_kw: float | None
    created: date | None
    timezone: str
    light: int | None
    kind: Kind
    device_ids: list[str]
    ecu_ids: list[str]

    def zone(self) -> tzinfo | None:
        try:
            return ZoneInfo(self.timezone)
        except (ZoneInfoNotFoundError, ValueError):
            return None

    def today(self) -> date:
        return datetime.now(self.zone()).date()


def month_ends(first: date, last: date) -> list[date]:
    months = []
    day = first.replace(day=1)
    while day <= last:
        day = day.replace(day=calendar.monthrange(day.year, day.month)[1])
        months.append(day)
        day += timedelta(days=1)
    return [day for day in months if day <= last]


def number(value: Any) -> float | None:
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def hourly(times: list[str], power: list[float | None], total: float | None = None) -> list[float | None]:
    """Energy in each hour of a day in kWh, from power readings in W.

    The readings give a slightly different sum than the device's own total, so the hours are
    scaled to add up to `total` when it is given. Hours without readings are None.
    """
    readings = [
        (int(time[:2]) * 60 + int(time[3:5]), value)
        for time, value in zip(times, power, strict=False)
        if value is not None
    ]
    if not readings:
        return [None] * 24
    # The last reading counts for the usual 5 minutes. Between others, power changes evenly.
    readings.append((min(readings[-1][0] + 5, 24 * 60), readings[-1][1]))
    hours: list[float | None] = [None] * 24
    for (start, before), (end, after) in pairwise(readings):
        for minute in range(start, end):
            watts = before + (after - before) * (minute + 0.5 - start) / (end - start)
            hours[minute // 60] = (hours[minute // 60] or 0) + watts / 60_000
    measured = sum(value or 0 for value in hours)
    scale = total / measured if total is not None and measured > 0 else 1
    return [None if value is None else round(value * scale, 3) for value in hours]


def minutes(time: str) -> int:
    return int(time[:2]) * 60 + int(time[3:5])


def generation_span(times: list[str], values: list[float | None], step: int) -> dict[str, Any]:
    """First and last reading with output, and the hours between them.

    `step` is the length of one reading in minutes: 60 for hourly energy, where an hour with
    output counts whole, or 0 for power readings, which are moments.
    """
    lit = [time for time, value in zip(times, values, strict=False) if value]
    if not lit:
        return {"first": None, "last": None, "hours": 0.0}
    end = minutes(lit[-1]) + step
    return {
        "first": lit[0][:5],
        "last": f"{end // 60:02d}:{end % 60:02d}",
        "hours": round((end - minutes(lit[0])) / 60, 2),
    }


def virtual_id(ecu_id: str) -> str:
    """Shared systems use "main-virtual" ids; data endpoints want the virtual part."""
    return ecu_id.rsplit("-", 1)[-1]


def add(values: list[float | None]) -> float | None:
    known = [value for value in values if value is not None]
    return round(sum(known), 3) if known else None


def add_lists(lists: list[list[float | None]]) -> list[float | None]:
    length = max((len(item) for item in lists), default=0)
    return [add([item[i] if i < len(item) else None for item in lists]) for i in range(length)]


class SolarService:
    def __init__(self, client: Client, cache: Cache, sid: str, refresh: bool = False):
        self._client = client
        self._cache = cache
        self._sid = sid
        self._refresh = refresh
        self.oldest: datetime | None = None
        self.warning: str | None = None

    async def _get(
        self,
        path: str,
        max_age: timedelta = LIVE_MAX_AGE,
        end: date | None = None,
        refreshable: bool = True,
        **params: str,
    ) -> Any:
        saved, error = await self._cache.fetch(
            self._client, path, params, max_age, end, self._refresh and refreshable
        )
        if error:
            self.warning = error.message
        if max_age == LIVE_MAX_AGE:
            self.oldest = saved.at if self.oldest is None else min(self.oldest, saved.at)
        return saved.data

    async def system(self) -> System:
        details = await self._get(f"{API}/details/{self._sid}", SLOW_MAX_AGE)
        devices = (
            await self._get(f"{API}/inverters/{self._sid}", SLOW_MAX_AGE, refreshable=False) or []
        )
        if not details:
            raise APsystemsError("APsystems has no details for this system. Check SID in .env.")

        by_type: dict[int, list[str]] = {}
        for device in devices:
            by_type.setdefault(int(device.get("type") or 0), []).append(virtual_id(device["eid"]))
        ecu_ids = [virtual_id(device["eid"]) for device in devices]
        ecu_ids = ecu_ids or [virtual_id(eid) for eid in details.get("ecu") or []]

        # Only storage and metered ECUs know about consumption and the grid.
        if by_type.get(2):
            kind, device_ids = "storage", by_type[2]
        elif by_type.get(1):
            kind, device_ids = "meter", by_type[1]
        else:
            kind, device_ids = "ecu", ecu_ids

        try:
            created = date.fromisoformat((details.get("create_date") or "")[:10])
        except ValueError:
            created = None
        return System(
            sid=self._sid,
            capacity_kw=number(details.get("capacity")),
            created=created,
            timezone=details.get("timezone") or "",
            light=details.get("light"),
            kind=kind,
            device_ids=device_ids,
            ecu_ids=ecu_ids,
        )

    async def summary(self, system: System) -> dict[str, dict[str, float | None]]:
        periods = ("today", "month", "year", "lifetime")
        if system.kind == "ecu":
            data = await self._get(f"{API}/summary/{system.sid}") or {}
            return {period: {"produced": number(data.get(period))} for period in periods}

        results = await asyncio.gather(
            *(
                self._get(f"{API}/{system.sid}/devices/{system.kind}/summary/{eid}")
                for eid in system.device_ids
            )
        )
        return {
            period: self._metrics(
                lambda metric: add(
                    [number(((result or {}).get(period) or {}).get(metric)) for result in results]
                )
            )
            for period in periods
        }

    @staticmethod
    def _metrics(read: Any) -> dict[str, Any]:
        found = {metric: read(metric) for metric in METRICS}
        return {metric: value for metric, value in found.items() if value not in (None, [])}

    async def battery(self, system: System) -> dict[str, Any] | None:
        if system.kind != "storage":
            return None
        results = await asyncio.gather(
            *(
                self._get(f"{API}/{system.sid}/devices/storage/latest/{eid}")
                for eid in system.device_ids
            )
        )
        levels = [level for r in results if r and (level := number(r.get("soc"))) is not None]
        if not levels:
            return None
        return {
            "soc": round(sum(levels) / len(levels)),
            "time": next(r.get("time") for r in results if r),
        }

    async def energy(self, system: System, period: Period, day: date) -> dict[str, Any]:
        today = system.today()
        if day > today:
            raise InvalidDate("That date is in the future.")

        if period == "day" and len(system.device_ids) == 1:
            return await self._power(system, day, today)

        level, date_range, end = {
            "day": ("hourly", day.isoformat(), day),
            "month": (
                "daily",
                day.strftime("%Y-%m"),
                day.replace(day=calendar.monthrange(day.year, day.month)[1]),
            ),
            "year": ("monthly", str(day.year), date(day.year, 12, 31)),
            "lifetime": ("yearly", None, today),
        }[period]
        params = {"energy_level": level}
        if date_range:
            params["date_range"] = date_range
        # Only the last bar of these two changes, so a daily update is enough.
        max_age = SLOW_MAX_AGE if period in ("year", "lifetime") else LIVE_MAX_AGE
        # A lifetime never ends.
        final_end = None if period == "lifetime" else end

        if system.kind == "ecu":
            data = await self._get(f"{API}/energy/{system.sid}", max_age, final_end, **params) or []
            series = {"produced": [number(value) for value in data]} if data else {}
            times: list[str] = []
        else:
            results = await asyncio.gather(
                *(
                    self._get(
                        f"{API}/{system.sid}/devices/{system.kind}/period/{eid}",
                        max_age,
                        final_end,
                        **params,
                    )
                    for eid in system.device_ids
                )
            )
            results = [result for result in results if result]
            series = self._metrics(
                lambda metric: add_lists([[number(v) for v in r.get(metric) or []] for r in results])
            )
            times = max((r.get("time") or [] for r in results), key=len, default=[])

        length = max((len(values) for values in series.values()), default=0)
        result = {
            "unit": "kWh",
            "labels": self._labels(period, day, today, length, times),
            "series": series,
            "totals": {metric: add(values) for metric, values in series.items()},
        }
        return {**result, "hours": series} if period == "day" else result

    @staticmethod
    def _power_request(system: System, day: date) -> tuple[str, dict[str, str]]:
        """The 5-minute power of a system with one device."""
        action = "energy" if system.kind == "ecu" else "period"
        path = f"{API}/{system.sid}/devices/{system.kind}/{action}/{system.device_ids[0]}"
        return path, {"energy_level": "minutely", "date_range": day.isoformat()}

    @staticmethod
    def _hour_requests(system: System, day: date) -> list[tuple[str, dict[str, str]]]:
        """The hourly energy of a system with several devices, as `energy` asks for it."""
        params = {"energy_level": "hourly", "date_range": day.isoformat()}
        if system.kind == "ecu":
            return [(f"{API}/energy/{system.sid}", params)]
        return [
            (f"{API}/{system.sid}/devices/{system.kind}/period/{eid}", params)
            for eid in system.device_ids
        ]

    async def _power(self, system: System, day: date, today: date) -> dict[str, Any]:
        path, params = self._power_request(system, day)
        data = await self._get(path, end=day, **params)
        if not data:
            return {"unit": "W", "labels": [], "series": {}, "totals": {}, "hours": {}}

        if system.kind == "ecu":
            series = {"produced": [number(value) for value in data.get("power") or []]}
            totals = {"produced": number(data.get("today"))}
        else:
            power, energy = data.get("power") or {}, data.get("today") or {}
            series = self._metrics(lambda metric: [number(value) for value in power.get(metric) or []])
            totals = self._metrics(lambda metric: number(energy.get(metric)))
        times = data.get("time") or []
        # During the day the totals lag behind the readings, so they can't correct the hours yet.
        hours = {
            metric: hourly(times, values, None if day == today else totals.get(metric))
            for metric, values in series.items()
        }
        if day == today:
            # The power feed's own total lags behind the summary during the day.
            totals = {**totals, **(await self.summary(system))["today"]}
        return {"unit": "W", "labels": times, "series": series, "totals": totals, "hours": hours}

    @staticmethod
    def _labels(period: Period, day: date, today: date, length: int, times: list[str]) -> list[str]:
        if period == "day":
            return [f"{hour:02d}:00" for hour in range(length)]
        if period == "month":
            return [str(i + 1) for i in range(length)]
        if period == "year":
            return [calendar.month_abbr[i + 1] for i in range(min(length, 12))]
        if len(times) == length:
            return [str(value) for value in times]
        return [str(today.year - length + 1 + i) for i in range(length)]

    async def days(self, system: System) -> list[dict[str, Any]]:
        """Totals of every day since installation."""
        today = system.today()
        first = system.created or today.replace(month=1, day=1)
        ends = month_ends(first, today)
        if not ends or ends[-1] < today:
            ends.append(today)
        days = []
        # One by one, so that a first run doesn't hit APsystems with every month at once.
        for end in ends:
            month = await self.energy(system, "month", end)
            for i in range(len(month["labels"])):
                day = end.replace(day=i + 1)
                if first <= day <= today:
                    values = {metric: series[i] for metric, series in month["series"].items()}
                    days.append({"date": day, **values})
        return days

    async def sun_hours(self, system: System, load: bool = False) -> list[dict[str, Any]]:
        """When each past day's output started and ended, from saved data only.

        Days that aren't saved yet are left out: the background sync fills them in, so this costs
        no request. `load` asks for the missing ones instead, which only demo mode may do.
        Days whose saved answer is empty have no times and `hours` None.
        """
        today = system.today()
        first = system.created or today.replace(month=1, day=1)
        single = len(system.device_ids) == 1

        async def read(path: str, params: dict[str, str], day: date) -> tuple[bool, Any]:
            if load:
                return True, await self._get(path, end=day, **params)
            saved = await self._cache.saved(path, params)
            return saved is not None, saved.data if saved else None

        rows = []
        for offset in range((today - first).days):
            day = first + timedelta(days=offset)
            if single:
                found, data = await read(*self._power_request(system, day), day)
                if not found:
                    continue
                power = (data or {}).get("power") or ([] if system.kind == "ecu" else {})
                values = power if system.kind == "ecu" else power.get("produced") or []
                times = (data or {}).get("time") or []
                span = generation_span(times, [number(v) for v in values], 0) if data else None
            else:
                answers = [await read(path, params, day) for path, params in self._hour_requests(system, day)]
                if not all(found for found, _ in answers):
                    continue
                results = [data for _, data in answers if data]
                hours = add_lists(
                    [[number(v) for v in (r if system.kind == "ecu" else r.get("produced") or [])] for r in results]
                )
                times = [f"{hour:02d}:00" for hour in range(len(hours))]
                span = generation_span(times, hours, 60) if results else None
            rows.append({"date": day, **(span or {"first": None, "last": None, "hours": None})})
        return rows

    async def panels(self, system: System, day: date) -> list[dict[str, Any]]:
        today = system.today()
        if day > today:
            raise InvalidDate("That date is in the future.")
        results = await asyncio.gather(
            *(
                self._get(
                    f"{API}/{system.sid}/devices/inverter/batch/energy/{eid}",
                    end=day,
                    energy_level="energy",
                    date_range=day.isoformat(),
                )
                for eid in system.ecu_ids
            )
        )
        panels = []
        for result in results:
            rows = result.get("energy") if isinstance(result, dict) else result
            for row in rows or []:
                # Each row is "inverter-channel-energy".
                parts = str(row).split("-", 2)
                if len(parts) == 3 and (energy := number(parts[2])) is not None:
                    panels.append({"inverter": parts[0], "channel": parts[1], "energy": energy})
        return sorted(panels, key=lambda panel: (panel["inverter"], panel["channel"]))


def build_service(settings: Settings, cache: Cache, refresh: bool = False) -> SolarService:
    if settings.demo:
        return SolarService(DemoClient(), cache, DEMO_SID, refresh)
    client = APsystemsClient(settings.app_id, settings.app_secret)
    return SolarService(client, cache, settings.system_id, refresh)
