import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import dotenv_values

ROOT = Path(__file__).resolve().parents[2]


@dataclass(frozen=True)
class Settings:
    app_id: str
    app_secret: str
    system_id: str
    demo: bool
    database: Path
    monthly_budget: int

    @property
    def missing(self) -> list[str]:
        if self.demo:
            return []
        values = {
            "APP_ID": self.app_id,
            "APP_SECRET": self.app_secret,
            "SID": self.system_id,
        }
        return [name for name, value in values.items() if not value]


def load_settings() -> Settings:
    """Read on every request, so edits to .env apply without a restart."""
    env = {**dotenv_values(ROOT / ".env"), **os.environ}

    def get(name: str) -> str:
        return (env.get(name) or "").strip()

    return Settings(
        app_id=get("APP_ID"),
        app_secret=get("APP_SECRET"),
        system_id=get("SID"),
        demo=get("DEMO") == "1",
        database=Path(get("DATABASE") or ROOT / "data" / "solar.sqlite3"),
        monthly_budget=int(get("MONTHLY_BUDGET") or 900),
    )
