"""Made-up responses in the APsystems format, used only when DEMO=1."""

import calendar
import math
import random
from datetime import date, datetime, timedelta
from typing import Any

SID = "DEMO"
ECU = "203000001234"
INVERTERS = ["902000001234", "902000001235", "902000001236"]
START = date(date.today().year - 2, 3, 14)


def day_energy(day: date) -> dict[str, float]:
    if day < START or day > date.today():
        return dict.fromkeys(("produced", "consumed", "imported", "exported"), 0.0)
    rng = random.Random(day.toordinal())
    season = 0.6 - 0.4 * math.cos(2 * math.pi * (day.timetuple().tm_yday + 10) / 365)
    produced = 26 * season * rng.uniform(0.45, 1)
    consumed = rng.uniform(9, 17)
    exported = max(0.0, produced - consumed * rng.uniform(0.4, 0.6))
    return {
        "produced": produced,
        "consumed": consumed,
        "exported": exported,
        "imported": consumed - produced + exported,
    }


def total(days: list[date]) -> dict[str, float]:
    rows = [day_energy(day) for day in days]
    return {key: sum(row[key] for row in rows) for key in day_energy(START)}


def span(first: date, last: date) -> list[date]:
    return [first + timedelta(days=i) for i in range((last - first).days + 1)]


def text(values: dict[str, float]) -> dict[str, str]:
    return {key: f"{value:.4f}" for key, value in values.items()}


def columns(labels: list[str], rows: list[dict[str, float]]) -> dict[str, Any]:
    return {"time": labels, **{key: [f"{row[key]:.4f}" for row in rows] for key in rows[0]}}


class DemoClient:
    async def get(self, path: str, params: dict[str, str]) -> Any:
        today = date.today()
        level, when = params.get("energy_level"), params.get("date_range", "")
        if "/details/" in path:
            return {
                "sid": SID, "create_date": START.isoformat(), "capacity": "4.92",
                "type": 1, "timezone": "", "ecu": [ECU], "light": 1,
            }
        if "/systems/inverters/" in path:
            return [{"eid": ECU, "type": 1, "inverter": [{"uid": u, "type": "QT2"} for u in INVERTERS]}]
        if "/meter/summary/" in path:
            return {
                "today": text(day_energy(today)),
                "month": text(total(span(today.replace(day=1), today))),
                "year": text(total(span(date(today.year, 1, 1), today))),
                "lifetime": text(total(span(START, today))),
            }
        if "/batch/energy/" in path:
            day = date.fromisoformat(when)
            rng, produced, rows = random.Random(day.toordinal()), day_energy(day)["produced"], []
            for uid in INVERTERS:
                for channel in range(1, 5):
                    shade = 0.55 if (uid, channel) == (INVERTERS[1], 3) else rng.uniform(0.92, 1.05)
                    rows.append(f"{uid}-{channel}-{produced / 12 * shade:.3f}")
            return {"energy": rows}
        if level == "minutely":
            return self._minutes(date.fromisoformat(when))
        if level == "daily":
            year, month = map(int, when.split("-"))
            days = span(date(year, month, 1), date(year, month, calendar.monthrange(year, month)[1]))
            return columns([f"{d.day:02d}" for d in days], [day_energy(d) for d in days])
        if level == "monthly":
            year = int(when)
            return columns(
                [f"{m:02d}" for m in range(1, 13)],
                [
                    total(span(date(year, m, 1), date(year, m, calendar.monthrange(year, m)[1])))
                    for m in range(1, 13)
                ],
            )
        years = range(START.year, today.year + 1)
        return columns([str(y) for y in years], [total(span(date(y, 1, 1), date(y, 12, 31))) for y in years])

    @staticmethod
    def _minutes(day: date) -> dict[str, Any]:
        energy, rng = day_energy(day), random.Random(day.toordinal())
        now = datetime.now()
        last = now.hour * 60 + now.minute if day == now.date() else 24 * 60
        # Long summer days and short winter ones, with a little haze at either end.
        length = 12 + 3.5 * math.cos(2 * math.pi * (day.timetuple().tm_yday - 172) / 365)
        rise = 12.5 - length / 2 + rng.uniform(0, 0.5)
        length -= rng.uniform(0, 1)
        times, produced, consumed = [], [], []
        for minute in range(0, last, 5):
            hour = minute / 60
            sun = max(0.0, math.sin(math.pi * (hour - rise) / length)) if rise < hour < rise + length else 0.0
            scale = 131 * 12 / length
            produced.append(f"{energy['produced'] * scale * sun**1.6 * rng.uniform(0.85, 1.05):.1f}")
            peaks = math.exp(-((hour - 7.5) ** 2)) + 1.8 * math.exp(-((hour - 19.5) ** 2) / 3)
            consumed.append(f"{(250 + 900 * peaks) * rng.uniform(0.85, 1.2):.1f}")
            times.append(f"{minute // 60:02d}:{minute % 60:02d}")
        return {"today": text(energy), "time": times, "power": {"produced": produced, "consumed": consumed}}
