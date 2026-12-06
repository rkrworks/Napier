import napier_engine


def test_engine_filters_scraped_at_day_and_upserts(monkeypatch):
    captured = {"gte": None, "lt": None, "upsert_records": None, "on_conflict": None}

    class FakeExec:
        def __init__(self, data):
            self.data = data

    class FakeTable:
        def __init__(self, name):
            self.name = name

        def select(self, *_args, **_kwargs):
            return self

        def gte(self, col, val):
            captured["gte"] = (col, val)
            return self

        def lt(self, col, val):
            captured["lt"] = (col, val)
            return self

        def range(self, *_args, **_kwargs):
            return self

        def upsert(self, records, on_conflict=None):
            captured["upsert_records"] = records
            captured["on_conflict"] = on_conflict
            return self

        def execute(self):
            if self.name == "raw_flight_prices":
                return FakeExec(
                    [
                        {"route_code": "DEL-BOM", "lead_time_days": 15, "price": 4500},
                        {"route_code": "DEL-BOM", "lead_time_days": 15, "price": 5000},
                    ]
                )
            return FakeExec([])

    class FakeClient:
        def table(self, name):
            return FakeTable(name)

    monkeypatch.setattr(napier_engine, "supabase_client", FakeClient())
    napier_engine.run_napier_engine(target_date="2026-12-07")

    assert captured["gte"] == ("scraped_at", "2026-12-07T00:00:00+00:00")
    assert captured["lt"] == ("scraped_at", "2026-12-08T00:00:00+00:00")
    assert captured["on_conflict"] == "calculation_date,route_code,lead_time_days"
    assert len(captured["upsert_records"]) == 1
    assert captured["upsert_records"][0]["calculation_date"] == "2026-12-07"
    assert captured["upsert_records"][0]["sample_count"] == 2
