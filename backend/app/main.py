import asyncio
import sqlite3
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import date
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from .apsystems import APsystemsError
from .cache import Cache
from .config import ROOT, load_settings
from .service import InvalidDate, Period, SolarService, build_service
from .store import MemoryStore, SQLiteStore
from .sun import sun_times
from .sync import run_sync


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings = load_settings()
    if settings.demo:
        # Demo numbers stay in memory, so they never mix with real ones.
        app.state.cache = Cache(MemoryStore())
        yield
        return
    store = SQLiteStore(settings.database)
    app.state.cache = Cache(store)
    sync = asyncio.create_task(run_sync(app.state.cache))
    yield
    sync.cancel()
    await asyncio.gather(sync, return_exceptions=True)
    store.close()


app = FastAPI(title="Solar panels", lifespan=lifespan)


def get_service(request: Request, refresh: bool = False) -> SolarService:
    settings = load_settings()
    if settings.missing:
        raise HTTPException(409, f"Missing in .env: {', '.join(settings.missing)}")
    return build_service(settings, request.app.state.cache, refresh)


Service = Annotated[SolarService, Depends(get_service)]


@app.exception_handler(APsystemsError)
async def apsystems_error(_: Request, error: APsystemsError) -> JSONResponse:
    return JSONResponse({"detail": error.message, "code": error.code}, status_code=502)


@app.exception_handler(sqlite3.Error)
async def database_error(_: Request, error: sqlite3.Error) -> JSONResponse:
    message = f"Can't use the database: {error}."
    return JSONResponse({"detail": message}, status_code=503)


@app.exception_handler(InvalidDate)
async def invalid_date(_: Request, error: InvalidDate) -> JSONResponse:
    return JSONResponse({"detail": str(error)}, status_code=422)


@app.get("/api/status")
def status() -> dict:
    settings = load_settings()
    return {"missing": settings.missing, "demo": settings.demo}


@app.get("/api/health")
async def health(request: Request) -> dict:
    """For the Docker health check. Fails with 503 if the database can't be used."""
    await request.app.state.cache.store.check()
    return {"ok": True}


@app.get("/api/overview")
async def overview(request: Request, service: Service) -> dict:
    system = await service.system()
    summary = await service.summary(system)
    battery = await service.battery(system)
    return {
        "system": {
            "capacity_kw": system.capacity_kw,
            "created": system.created,
            "light": system.light,
            "kind": system.kind,
        },
        "today": system.today(),
        "sun": sun_times(system.timezone, system.today()),
        "summary": summary,
        "battery": battery,
        "updated": service.oldest.timestamp() if service.oldest else None,
        "warning": service.warning,
        "calls_this_month": await request.app.state.cache.store.calls_this_month(),
    }


@app.get("/api/energy")
async def energy(service: Service, period: Period, day: date) -> dict:
    return await service.energy(await service.system(), period, day)


@app.get("/api/days")
async def days(service: Service) -> list[dict]:
    return await service.days(await service.system())


@app.get("/api/sun-hours")
async def sun_hours(service: Service) -> list[dict]:
    # Only saved data, so the page costs no requests. Demo data is free to make up.
    return await service.sun_hours(await service.system(), load=load_settings().demo)


@app.get("/api/panels")
async def panels(service: Service, day: date) -> list[dict]:
    return await service.panels(await service.system(), day)


if (ROOT / "frontend" / "dist").is_dir():
    app.mount("/", StaticFiles(directory=ROOT / "frontend" / "dist", html=True))
