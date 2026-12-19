import asyncio
import os
import uuid
from datetime import UTC, date, datetime, timedelta

import httpx
import pytest

from app.apsystems import APsystemsClient, APsystemsError, sign
from app.cache import Cache, is_final
from app.demo import DemoClient
from app.service import SolarService
from app.store import MemoryStore, MongoStore, Saved
from app.sync import history_allowance, sync_once


class FakeClient:
    def __init__(self, responses):
        self.responses = responses
        self.calls = []

    async def get(self, path, params):
        self.calls.append((path, params))
        return next((v for k, v in self.responses.items() if k in path), None)


def make(client, refresh=False, store=None):
    return SolarService(client, Cache(store or MemoryStore()), "S1", refresh)


def details(kind, eid="E1"):
    return {
        "/details/": {"capacity": "5", "create_date": "2024-01-01", "ecu": [eid], "light": 1},
        "/systems/inverters/": [{"eid": eid, "type": kind}],
    }


def test_signature_uses_last_path_segment():
    # Expected value computed with: openssl dgst -sha256 -hmac secret -binary | base64
    assert sign("secret", "1", "n", "app", "/user/api/v2/systems/details/S1", "GET") == (
        "cQX0Y9Z/IVIzPsGqWOHPrFLw9KIZe0yg7AX4oug+bCo="
    )


def respond(payload, status=200):
    return APsystemsClient("a", "b", httpx.MockTransport(lambda _: httpx.Response(status, json=payload)))


def test_client_error_codes():
    assert asyncio.run(respond({"code": 0, "data": [1]}).get("/x", {})) == [1]
    assert asyncio.run(respond({"code": 1001}).get("/x", {})) is None
    for client in (respond({"code": 2004}), respond({}, 500), respond(["bad"])):
        with pytest.raises(APsystemsError):
            asyncio.run(client.get("/x", {}))


HOUR = timedelta(hours=1)


class CountingClient:
    def __init__(self, data="data"):
        self.data = data
        self.calls = 0

    async def get(self, path, params):
        self.calls += 1
        await asyncio.sleep(0.01)
        if isinstance(self.data, Exception):
            raise self.data
        return self.data


def test_simultaneous_requests_share_one_call():
    cache, client = Cache(MemoryStore()), CountingClient()

    async def run():
        await asyncio.gather(*(cache.fetch(client, "/x", {}, HOUR) for _ in range(3)))
        return await cache.store.calls_this_month()

    assert asyncio.run(run()) == client.calls == 1


def test_final_only_when_saved_after_the_period_settled():
    end = date(2026, 5, 10)
    noon = Saved(["1"], datetime(2026, 5, 10, 12, tzinfo=UTC))
    later = Saved(["1"], datetime(2026, 5, 14, tzinfo=UTC))
    assert not is_final(noon, end)
    assert is_final(later, end)
    assert not is_final(Saved([], later.at), end)
    assert is_final(Saved([], datetime(2026, 7, 1, tzinfo=UTC)), end)


def test_partial_day_is_loaded_again_but_final_day_is_not():
    store, client = MemoryStore(), CountingClient("new")
    cache, end = Cache(store), date(2026, 5, 10)

    async def run(saved_at):
        await store.save("/x?{}", "/x", {}, Saved("old", saved_at))
        saved, _ = await cache.fetch(client, "/x", {}, HOUR, end, refresh=True)
        return saved.data

    assert asyncio.run(run(datetime(2026, 5, 10, 12, tzinfo=UTC))) == "new"
    assert asyncio.run(run(datetime(2026, 5, 20, tzinfo=UTC))) == "old"


def test_saved_data_is_used_when_apsystems_fails():
    store, error = MemoryStore(), APsystemsError("down")
    old = Saved("old", datetime(2026, 1, 1, tzinfo=UTC))

    async def run():
        await store.save("/x?{}", "/x", {}, old)
        return await Cache(store).fetch(CountingClient(error), "/x", {}, HOUR)

    assert asyncio.run(run()) == (old, error)


def test_history_keeps_quota_for_daily_updates():
    assert history_allowance(900, 100, date(2026, 12, 31)) == 780
    assert history_allowance(900, 100, date(2026, 12, 1)) == 180
    assert history_allowance(600, 100, date(2026, 12, 1)) == 0


def test_sync_fills_history_once(monkeypatch):
    monkeypatch.setattr("app.sync.PAUSE", 0)
    monkeypatch.setattr("app.demo.START", date.today() - timedelta(days=20))
    store = MemoryStore()
    cache, client = Cache(store), DemoClient()

    async def run():
        for _ in range(2):
            await sync_once(SolarService(client, cache, "DEMO"), cache, 10**6)
            counts.append(await store.calls_this_month())

    counts = []
    asyncio.run(run())
    assert counts[0] > 30
    assert counts[0] == counts[1]


@pytest.mark.skipif(not os.environ.get("TEST_MONGO_URL"), reason="needs TEST_MONGO_URL")
def test_mongo_store():
    async def run():
        name = f"solar_test_{uuid.uuid4().hex[:8]}"
        store = MongoStore(os.environ["TEST_MONGO_URL"], name)
        try:
            assert await store.load("k") is None
            saved = Saved({"power": ["1"]}, datetime(2026, 5, 10, tzinfo=UTC))
            await store.save("k", "/x", {"a": "b"}, saved)
            await store.save("k", "/x", {"a": "b"}, saved)
            assert await store.load("k") == saved
            assert await store.calls_this_month() == 0
            await store.count_call()
            await store.count_call()
            assert await store.calls_this_month() == 2
        finally:
            await store._client.drop_database(name)
            await store.close()

    asyncio.run(run())


def test_system_without_meter_reports_production_only():
    client = FakeClient({**details(0, "MAIN-VIRT"), "/ecu/energy/VIRT": {
        "time": ["10:00"], "power": ["500"], "today": "1.5"}})
    service = make(client)

    async def run():
        system = await service.system()
        return system, await service.energy(system, "day", date(2024, 5, 1))

    system, energy = asyncio.run(run())
    assert system.kind == "ecu" and system.device_ids == ["VIRT"]
    assert energy == {
        "unit": "W", "labels": ["10:00"], "series": {"produced": [500]}, "totals": {"produced": 1.5}}


def test_storage_system_reports_battery():
    row = {"produced": "2", "consumed": "1", "charge": "1", "discharge": "0"}
    client = FakeClient({**details(2), "/storage/summary/": {"today": row}, "/storage/latest/": {
        "soc": "97", "time": "23:57"}})
    service = make(client)

    async def run():
        system = await service.system()
        return await service.summary(system), await service.battery(system)

    summary, battery = asyncio.run(run())
    assert summary["today"] == {"produced": 2, "consumed": 1, "charge": 1, "discharge": 0}
    assert summary["month"] == {}
    assert battery == {"soc": 97, "time": "23:57"}


def test_two_meters_are_added_together():
    client = FakeClient({
        "/details/": {"ecu": ["A", "B"]},
        "/systems/inverters/": [{"eid": "A", "type": 1}, {"eid": "B", "type": 1}],
        "/period/": {"time": ["01", "02"], "produced": ["1", "2"], "consumed": ["3", "4"]},
    })
    service = make(client)

    async def run():
        return await service.energy(await service.system(), "month", date(2024, 2, 1))

    energy = asyncio.run(run())
    assert energy["series"]["produced"] == [2, 4]
    assert energy["totals"]["consumed"] == 14


@pytest.mark.parametrize("period", ["day", "month", "year", "lifetime"])
def test_demo_periods(period):
    service = make(DemoClient())

    async def run():
        return await service.energy(await service.system(), period, date.today() - timedelta(days=1))

    energy = asyncio.run(run())
    assert energy["labels"]
    assert all(len(values) == len(energy["labels"]) for values in energy["series"].values())


def test_panels_parse_rows():
    client = FakeClient({**details(1), "/batch/energy/": {"energy": ["701-2-1.24", "701-1-1.5", "bad"]}})
    service = make(client)

    async def run():
        return await service.panels(await service.system(), date(2024, 5, 1))

    assert asyncio.run(run()) == [
        {"inverter": "701", "channel": "1", "energy": 1.5},
        {"inverter": "701", "channel": "2", "energy": 1.24},
    ]


def test_today_uses_the_summary_total():
    client = FakeClient({**details(0), "/ecu/energy/": {"time": ["10:00"], "power": ["5"], "today": "0.16"},
                         "/systems/summary/": {"today": "0.27"}})
    service = make(client)

    async def run():
        system = await service.system()
        return await service.energy(system, "day", system.today())

    assert asyncio.run(run())["totals"] == {"produced": 0.27}


def test_days_cover_installation_until_today(monkeypatch):
    start = date.today() - timedelta(days=70)
    monkeypatch.setattr("app.demo.START", start)
    service = make(DemoClient())

    async def run():
        return await service.days(await service.system())

    days = asyncio.run(run())
    assert [row["date"] for row in days] == [start + timedelta(days=i) for i in range(71)]
    assert {"produced", "consumed"} <= days[0].keys()
