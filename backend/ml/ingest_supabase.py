"""Local check/ingest for archived `raw_flight_prices` CSV exports.

Strict safety policy: never connects to live Supabase or Render from training scripts.
If a manual local CSV export exists at `backend/data/raw/raw_flight_prices.csv`, it is
normalized to `backend/data/raw_flight_prices_clean.csv`; otherwise cleanly skipped.
"""
from __future__ import annotations

from pathlib import Path
import pandas as pd

BACKEND_DIR = Path(__file__).resolve().parents[1]
DATA_DIR = BACKEND_DIR / "data"
RAW_PATH = DATA_DIR / "raw" / "raw_flight_prices.csv"
OUT_PATH = DATA_DIR / "raw_flight_prices_clean.csv"


def ingest_supabase_export() -> dict:
    """Normalize a pre-exported local `raw_flight_prices.csv` if present."""
    if not RAW_PATH.exists():
        return {
            "source": "raw_flight_prices",
            "status": "SKIPPED_NO_LOCAL_EXPORT",
            "reason": "Live Supabase access disabled by local-only rule and no local CSV found at backend/data/raw/raw_flight_prices.csv.",
            "rows": 0,
        }

    df = pd.read_csv(RAW_PATH)
    required = {"origin", "destination", "lead_time_days", "price", "departure_date"}
    missing = required - set(df.columns)
    if missing:
        return {
            "source": "raw_flight_prices",
            "status": "ERROR_MISSING_COLUMNS",
            "missing": sorted(missing),
            "rows": 0,
        }

    clean = pd.DataFrame(
        {
            "source_dataset": "napier_raw_flight_prices",
            "departure_date": pd.to_datetime(df["departure_date"], errors="coerce").dt.strftime("%Y-%m-%d"),
            "origin": df["origin"].astype(str).str.strip().str.upper(),
            "destination": df["destination"].astype(str).str.strip().str.upper(),
            "airline": "Mixed/GoogleFlights",
            "stops": 0,
            "days_to_departure": pd.to_numeric(df["lead_time_days"], errors="coerce"),
            "price_inr": pd.to_numeric(df["price"], errors="coerce"),
        }
    )
    clean = clean.dropna(subset=["departure_date", "origin", "destination", "days_to_departure", "price_inr"]).copy()
    clean = clean[(clean["price_inr"] > 0) & (clean["days_to_departure"] >= 0)].copy()
    clean["days_to_departure"] = clean["days_to_departure"].astype(int)
    clean["route_code"] = clean["origin"] + "-" + clean["destination"]
    clean.to_csv(OUT_PATH, index=False)

    return {
        "source": "raw_flight_prices",
        "status": "OK",
        "output": str(OUT_PATH),
        "rows": int(len(clean)),
    }


if __name__ == "__main__":
    print(ingest_supabase_export())
