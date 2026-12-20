"""Estimates sunrise and sunset. APsystems gives no location, only a time zone."""

import math
import re
from datetime import UTC, date, datetime, time, timedelta
from functools import cache
from pathlib import Path
from zoneinfo import TZPATH, ZoneInfo

# The sun's upper edge touches the horizon, with the bending of light by the air.
HORIZON = math.radians(-0.833)


def degrees(text: str) -> float:
    """Reads "+5222" (degrees, minutes) or "-0334106" (degrees, minutes, seconds)."""
    sign, digits = -1 if text[0] == "-" else 1, text[1:]
    seconds = int(digits[-2:]) if len(digits) > 5 else 0
    digits = digits[:-2] if len(digits) > 5 else digits
    return sign * (int(digits[:-2]) + int(digits[-2:]) / 60 + seconds / 3600)


@cache
def coordinates(timezone: str) -> tuple[float, float] | None:
    """Latitude and longitude of the city that the time zone is named after."""
    for folder in TZPATH:
        try:
            lines = (Path(folder) / "zone.tab").read_text(encoding="utf-8").splitlines()
        except OSError:
            continue
        for line in lines:
            columns = line.split("\t")
            if not line.startswith("#") and len(columns) > 2 and columns[2] == timezone:
                latitude, longitude = re.findall(r"[+-]\d+", columns[1])
                return degrees(latitude), degrees(longitude)
    return None


def sun_times(timezone: str, day: date) -> dict[str, datetime] | None:
    """Sunrise and sunset, a few minutes off for homes far from the time zone's city.

    None for an unknown place, and for days when the sun doesn't rise or set.
    """
    place = coordinates(timezone)
    if place is None:
        return None
    latitude, longitude = math.radians(place[0]), place[1]
    angle = 2 * math.pi * (day.timetuple().tm_yday - 1) / 365
    # Spencer's formulas for the sun's declination and the equation of time in minutes.
    declination = (
        0.006918 - 0.399912 * math.cos(angle) + 0.070257 * math.sin(angle)
        - 0.006758 * math.cos(2 * angle) + 0.000907 * math.sin(2 * angle)
        - 0.002697 * math.cos(3 * angle) + 0.00148 * math.sin(3 * angle)
    )
    equation = 229.18 * (
        0.000075 + 0.001868 * math.cos(angle) - 0.032077 * math.sin(angle)
        - 0.014615 * math.cos(2 * angle) - 0.040849 * math.sin(2 * angle)
    )
    cosine = (math.sin(HORIZON) - math.sin(latitude) * math.sin(declination)) / (
        math.cos(latitude) * math.cos(declination)
    )
    if not -1 < cosine < 1:
        return None
    noon = 720 - 4 * longitude - equation
    half = 4 * math.degrees(math.acos(cosine))
    midnight, zone = datetime.combine(day, time(), UTC), ZoneInfo(timezone)
    return {
        "rise": (midnight + timedelta(minutes=noon - half)).astimezone(zone),
        "set": (midnight + timedelta(minutes=noon + half)).astimezone(zone),
    }
