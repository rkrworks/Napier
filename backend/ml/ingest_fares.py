"""Idempotent ingestion for public Indian domestic airfare datasets (Economy cabin).

Sources (zero synthetic rows):
1. shubhambathwal/flight-price-prediction (EaseMyTrip, 2022-02-11..2022-03-31)
2. yashdharme36/airfare-ml-predicting-flight-fares (2023-01-16..2023-03-06)

Both datasets are filtered strictly to Economy class one-way itineraries so prices
align with Napier's Google Flights India (gl=in, Economy) contract.
"""
from __future__ import annotations

import io
import logging
from pathlib import Path
import zipfile

import httpx
import pandas as pd

logger = logging.getLogger(__name__)

BACKEND_DIR = Path(__file__).resolve().parents[1]
DATA_DIR = BACKEND_DIR / "data"
RAW_DIR = DATA_DIR / "raw"

KAGGLE_DATASETS = {
    "emt_2022": "https://www.kaggle.com/api/v1/datasets/download/shubhambathwal/flight-price-prediction",
    "airfare_2023": "https://www.kaggle.com/api/v1/datasets/download/yashdharme36/airfare-ml-predicting-flight-fares",
}

CITY_TO_IATA = {
    "delhi": "DEL",
    "new delhi": "DEL",
    "mumbai": "BOM",
    "bangalore": "BLR",
    "bengaluru": "BLR",
    "kolkata": "CCU",
    "hyderabad": "HYD",
    "chennai": "MAA",
    "ahmedabad": "AMD",
}

STOPS_MAP = {
    "non-stop": 0,
    "zero": 0,
    "1-stop": 1,
    "1 stop": 1,
    "one": 1,
    "2+-stop": 2,
    "two_or_more": 2,
}


def _download_zip(key: str, url: str, timeout_seconds: float) -> Path | None:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    zip_path = RAW_DIR / f"kaggle_{key}.zip"
    try:
        resp = httpx.get(
            url,
            timeout=timeout_seconds,
            follow_redirects=True,
            headers={"User-Agent": "Napier-ML-Ingest/1.0"},
        )
        resp.raise_for_status()
        zip_path.write_bytes(resp.content)
        return zip_path
    except Exception as exc:
        if zip_path.exists():
            logger.warning("Download %s failed (%s); using cached %s", key, exc, zip_path)
            return zip_path
        logger.error("Download %s failed and no local cache exists: %s", key, exc)
        return None


def _parse_stops(val: object) -> int:
    if isinstance(val, (int, float)) and not pd.isna(val):
        return max(0, int(val))
    s = str(val or "").strip().lower()
    if s in STOPS_MAP:
        return STOPS_MAP[s]
    if s.startswith("1"):
        return 1
    if s.startswith("2"):
        return 2
    return 0


def _load_2022_economy(zip_path: Path) -> pd.DataFrame:
    with zipfile.ZipFile(zip_path, "r") as zf:
        with zf.open("economy.csv") as f:
            df = pd.read_csv(f)

    scrape_anchor = pd.Timestamp("2022-02-10")
    dep_dt = pd.to_datetime(df["date"], format="%d-%m-%Y", errors="coerce")
    days_left = (dep_dt - scrape_anchor).dt.days
    origin = df["from"].astype(str).str.strip().str.lower().map(CITY_TO_IATA)
    dest = df["to"].astype(str).str.strip().str.lower().map(CITY_TO_IATA)
    price = pd.to_numeric(df["price"].astype(str).str.replace(",", "", regex=False), errors="coerce")

    out = pd.DataFrame(
        {
            "source_dataset": "kaggle_shubhambathwal_2022",
            "departure_date": dep_dt.dt.strftime("%Y-%m-%d"),
            "origin": origin,
            "destination": dest,
            "airline": df["airline"].astype(str).str.strip(),
            "stops": df["stop"].map(_parse_stops),
            "days_to_departure": days_left,
            "price_inr": price,
        }
    )
    out = out.dropna(subset=["departure_date", "origin", "destination", "days_to_departure", "price_inr"]).copy()
    out = out[(out["origin"] != out["destination"]) & (out["price_inr"] > 0) & (out["days_to_departure"] >= 0)].copy()
    out["days_to_departure"] = out["days_to_departure"].astype(int)
    out["route_code"] = out["origin"] + "-" + out["destination"]
    return out


def _load_2023_economy(zip_path: Path) -> pd.DataFrame:
    with zipfile.ZipFile(zip_path, "r") as zf:
        with zf.open("Cleaned_dataset.csv") as f:
            df = pd.read_csv(f)

    df = df[df["Class"].astype(str).str.strip().str.lower() == "economy"].copy()
    dep_dt = pd.to_datetime(df["Date_of_journey"], format="%Y-%m-%d", errors="coerce")
    origin = df["Source"].astype(str).str.strip().str.lower().map(CITY_TO_IATA)
    dest = df["Destination"].astype(str).str.strip().str.lower().map(CITY_TO_IATA)
    price = pd.to_numeric(df["Fare"], errors="coerce")
    days_left = pd.to_numeric(df["Days_left"], errors="coerce")

    out = pd.DataFrame(
        {
            "source_dataset": "kaggle_yashdharme36_2023",
            "departure_date": dep_dt.dt.strftime("%Y-%m-%d"),
            "origin": origin,
            "destination": dest,
            "airline": df["Airline"].astype(str).str.strip(),
            "stops": df["Total_stops"].map(_parse_stops),
            "days_to_departure": days_left,
            "price_inr": price,
        }
    )
    out = out.dropna(subset=["departure_date", "origin", "destination", "days_to_departure", "price_inr"]).copy()
    out = out[(out["origin"] != out["destination"]) & (out["price_inr"] > 0) & (out["days_to_departure"] >= 0)].copy()
    out["days_to_departure"] = out["days_to_departure"].astype(int)
    out["route_code"] = out["origin"] + "-" + out["destination"]
    return out


def ingest_fares(timeout_seconds: float = 60.0) -> dict:
    """Download public Indian domestic Economy airfare datasets into clean CSV."""
    frames: list[pd.DataFrame] = []
    source_counts: dict[str, int] = {}

    z22 = _download_zip("emt_2022", KAGGLE_DATASETS["emt_2022"], timeout_seconds)
    if z22 is not None:
        df22 = _load_2022_economy(z22)
        frames.append(df22)
        source_counts["kaggle_shubhambathwal_2022"] = int(len(df22))

    z23 = _download_zip("airfare_2023", KAGGLE_DATASETS["airfare_2023"], timeout_seconds)
    if z23 is not None:
        df23 = _load_2023_economy(z23)
        frames.append(df23)
        source_counts["kaggle_yashdharme36_2023"] = int(len(df23))

    if not frames:
        return {
            "source": "fares_india",
            "status": "NOT_VERIFIED",
            "rows": 0,
        }

    combined = pd.concat(frames, ignore_index=True)
    combined = combined.sort_values(["departure_date", "route_code", "days_to_departure", "price_inr"]).reset_index(
        drop=True
    )

    out_path = DATA_DIR / "fares_india.csv"
    combined.to_csv(out_path, index=False)

    return {
        "source": "fares_india",
        "status": "OK",
        "output": str(out_path),
        "rows": int(len(combined)),
        "source_counts": source_counts,
        "min_date": str(combined["departure_date"].min()),
        "max_date": str(combined["departure_date"].max()),
        "routes": int(combined["route_code"].nunique()),
    }


if __name__ == "__main__":
    print(ingest_fares())
