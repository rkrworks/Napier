from fastapi.testclient import TestClient

from app.main import app
from app.scrapers.serpapi import LiveDataUnavailable

client = TestClient(app)

QUOTES = [
    {"name": "IndiGo", "code": "6E", "price": 5100, "stops": 0, "duration_min": 135,
     "departure_time": None, "arrival_time": None, "booking_url": "https://www.google.com/travel/flights?q=x&tt=o"},
    {"name": "Air India", "code": "AI", "price": 5600, "stops": 0, "duration_min": 140,
     "departure_time": None, "arrival_time": None, "booking_url": "https://www.google.com/travel/flights?q=y&tt=o"},
]


def _patch(monkeypatch, result):
    async def fake(origin, destination, date=None):
        if isinstance(result, Exception):
            raise result
        return result, "2026-11-20"

    # patched at the call sites (they import the name directly)
    for module in ("app.api.v1.predict", "app.api.v1.assistant"):
        monkeypatch.setattr(f"{module}.fetch_live_quotes", fake)


def test_predict_uses_cheapest_live_fare(monkeypatch):
    _patch(monkeypatch, QUOTES)
    body = client.get("/api/v1/predict/DEL/BOM").json()
    assert body["base_fare"] == 5100
    assert [q["name"] for q in body["live_carrier_quotes"]] == ["IndiGo", "Air India"]
    assert "tt=o" in body["google_flights_url"]
    assert "fetched_at" in body
    assert body["fetched_at"] is not None


def test_predict_503_without_live_data_never_synthesises(monkeypatch):
    _patch(monkeypatch, LiveDataUnavailable("no key"))
    r = client.get("/api/v1/predict/DEL/BOM")
    assert r.status_code == 503
    assert r.json()["detail"]["code"] == "LIVE_DATA_UNAVAILABLE"


def test_predict_validates_input():
    assert client.get("/api/v1/predict/DEL/DEL").status_code == 422
    assert client.get("/api/v1/predict/DELHI/BOM").status_code == 422


def test_resolve_endpoint():
    assert client.get("/api/v1/resolve", params={"q": "Delhi to Mumbai"}).json()["origin"] == "DEL"
    assert client.get("/api/v1/resolve", params={"q": "zzz to qqq"}).status_code == 404


def test_index_trends_requires_explicit_route():
    assert client.get("/api/v1/index-trends").status_code == 422


def test_chat_cheapest(monkeypatch):
    _patch(monkeypatch, QUOTES)
    body = client.post("/api/v1/assistant/chat", json={"message": "cheapest airline?", "origin": "DEL", "destination": "BOM"}).json()
    assert body["status_badge"] == "CHEAPEST_CARRIER_FOUND" and "IndiGo" in body["markdown_advice"]


def test_chat_validates_iata_and_date():
    assert client.post("/api/v1/assistant/chat", json={"message": "hi", "origin": "DELHI", "destination": "BOM"}).status_code == 422
    assert client.post("/api/v1/assistant/chat", json={"message": "hi", "origin": "DEL", "destination": "DEL"}).status_code == 422
    assert client.post("/api/v1/assistant/chat", json={"message": "hi", "origin": "DEL", "destination": "BOM", "date": "20-12-2026"}).status_code == 422


def test_airports_endpoint_returns_iata():
    res = client.get("/api/v1/airports", params={"q": "hyd"})
    assert res.status_code == 200
    assert any(item["iata"] == "HYD" for item in res.json()["results"])


def test_predict_forwards_departure_date(monkeypatch):
    async def fake(origin, destination, date=None):
        return QUOTES, "2027-10-29"

    monkeypatch.setattr("app.api.v1.predict.fetch_live_quotes", fake)
    body = client.get("/api/v1/predict/DEL/BOM", params={"date": "2027-10-29"}).json()
    assert "Diwali" in (body["festival_name"] or "")


def test_index_trends_hides_raw_db_error(monkeypatch):
    class BrokenTable:
        def select(self, *args, **kwargs):
            raise RuntimeError("secret-postgres-internal-host:5432")

    class BrokenClient:
        def table(self, name):
            return BrokenTable()

    monkeypatch.setattr("app.api.v1.routes.supabase_client", BrokenClient())
    res = client.get("/api/v1/index-trends", params={"route": "DEL-BOM", "lead_time": 15})
    assert res.status_code == 502
    assert "secret-postgres-internal-host" not in res.json()["detail"]


def test_cors_settings_rejects_wildcard_and_hardcoded():
    from app.core.config import Settings

    s = Settings(ALLOWED_ORIGINS="*, https://napier.example.com/")
    assert s.origins == ["https://napier.example.com"]
    assert "*" not in s.origins


def test_health_endpoint():
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["engine"] == "NAPIER v2.0"
    assert body["cache_backend"] in {"memory", "redis", "supabase"}


def test_rate_limit_on_predict_and_assistant(monkeypatch):
    from app.core.rate_limit import rate_limiter

    _patch(monkeypatch, QUOTES)
    rate_limiter.reset()
    monkeypatch.setattr(rate_limiter, "max_requests", 2)

    try:
        headers = {"x-forwarded-for": "203.0.113.10"}
        assert client.get("/api/v1/predict/DEL/BOM", headers=headers).status_code == 200
        assert client.get("/api/v1/predict/DEL/BOM", headers=headers).status_code == 200
        blocked = client.get("/api/v1/predict/DEL/BOM", headers=headers)
        assert blocked.status_code == 429
        assert blocked.json()["detail"]["code"] == "RATE_LIMITED"
        assert "Retry-After" in blocked.headers

        # Different client IP still allowed
        other = client.get("/api/v1/predict/DEL/BOM", headers={"x-forwarded-for": "203.0.113.11"})
        assert other.status_code == 200
    finally:
        rate_limiter.reset()


def test_json_formatter_outputs_valid_json():
    import json
    import logging
    from app.core.logging import JsonFormatter

    formatter = JsonFormatter()
    record = logging.LogRecord(
        name="napier.test",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="request_ok",
        args=(),
        exc_info=None,
    )
    record.method = "GET"
    record.status_code = 200
    parsed = json.loads(formatter.format(record))
    assert parsed["level"] == "INFO"
    assert parsed["message"] == "request_ok"
    assert parsed["method"] == "GET"
    assert parsed["status_code"] == 200
