"""Idempotent ingestion for DGCA domestic monthly city-pair air traffic statistics.

Sourced from the open ODbL mirror (Vonter/india-aviation-traffic) of DGCA monthly
domestic air transport city-pair reports (https://www.dgca.gov.in/).
"""
from __future__ import annotations

import logging
from pathlib import Path
import sys

import httpx
import pandas as pd

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.data.airports import AIRPORTS, ALIASES  # noqa: E402

logger = logging.getLogger(__name__)

DGCA_CITY_CSV_URL = (
    "https://raw.githubusercontent.com/Vonter/india-aviation-traffic/main/"
    "aggregated/domestic/city.csv"
)
DATA_DIR = BACKEND_DIR / "data"
RAW_DIR = DATA_DIR / "raw"

CITY_TO_IATA: dict[str, str] = {
    city.upper(): code for code, (city, country) in AIRPORTS.items() if country == "IN"
}
for alias, code in ALIASES.items():
    if code in AIRPORTS and AIRPORTS[code][1] == "IN":
        CITY_TO_IATA[alias.upper()] = code


def _map_city_to_iata(name: object) -> str | None:
    if not isinstance(name, str):
        return None
    return CITY_TO_IATA.get(name.strip().upper())


def ingest_dgca(timeout_seconds: float = 45.0) -> dict:
    """Download DGCA monthly city-pair traffic and write cleaned monthly corridor CSV."""
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    raw_path = RAW_DIR / "dgca_domestic_city_raw.csv"
    out_path = DATA_DIR / "dgca_monthly_traffic.csv"

    try:
        resp = httpx.get(
            DGCA_CITY_CSV_URL,
            timeout=timeout_seconds,
            follow_redirects=True,
            headers={"User-Agent": "Napier-ML-Ingest/1.0"},
        )
        resp.raise_for_status()
        raw_path.write_bytes(resp.content)
    except Exception as exc:
        if raw_path.exists():
            logger.warning("DGCA download failed (%s); reusing cached %s", exc, raw_path)
        else:
            return {
                "source": "dgca_monthly_traffic",
                "status": "NOT_VERIFIED",
                "error": str(exc),
                "rows": 0,
            }

    df = pd.read_csv(raw_path)
    df["origin"] = df["City1"].map(_map_city_to_iata)
    df["destination"] = df["City2"].map(_map_city_to_iata)

    # Expand bidirectional City1 <-> City2 records into directed route_month traffic rows
    fwd = pd.DataFrame(
        {
            "year": pd.to_numeric(df["Year"], errors="coerce"),
            "month": pd.to_numeric(df["Month"], errors="coerce"),
            "origin": df["origin"],
            "destination": df["destination"],
            "pax": pd.to_numeric(df["PaxToCity2"], errors="coerce").fillna(0.0),
            "freight_tonnes": pd.to_numeric(df["FreightToCity2"], errors="coerce").fillna(0.0),
        }
    )
    rev = pd.DataFrame(
        {
            "year": pd.to_numeric(df["Year"], errors="coerce"),
            "month": pd.to_numeric(df["Month"], errors="coerce"),
            "origin": df["destination"],
            "destination": df["origin"],
            "pax": pd.to_numeric(df["PaxFromCity2"], errors="coerce").fillna(0.0),
            "freight_tonnes": pd.to_numeric(df["FreightFromCity2"], errors="coerce").fillna(0.0),
        }
    )

    combined = pd.concat([fwd, rev], ignore_index=True)
    combined = combined.dropna(subset=["year", "month", "origin", "destination"])
    combined = combined[combined["origin"] != combined["destination"]].copy()
    combined["year"] = combined["year"].astype(int)
    combined["month"] = combined["month"].astype(int)
    combined["route_code"] = combined["origin"] + "-" + combined["destination"]
    combined["year_month"] = (
        combined["year"].astype(str) + "-" + combined["month"].astype(str).str.zfill(2)
    )

    grouped = (
        combined.groupby(["year_month", "year", "month", "route_code", "origin", "destination"], as_index=False)[
            ["pax", "freight_tonnes"]
        ]
        .sum()
        .sort_values(["year_month", "route_code"])
        .reset_index(drop=True)
    )

    # Also compute national monthly domestic passenger totals across mapped trunk corridors
    monthly_totals = (
        grouped.groupby("year_month", as_index=False)["pax"]
        .sum()
        .rename(columns={"pax": "national_route_pax"})
    )
    grouped = grouped.merge(monthly_totals, on="year_month", how="left")
    grouped.to_csv(out_path, index=False)

    return {
        "source": "dgca_monthly_traffic",
        "status": "OK",
        "output": str(out_path),
        "raw_rows": int(len(df)),
        "rows": int(len(grouped)),
        "min_month": str(grouped["year_month"].min()) if len(grouped) else None,
        "max_month": str(grouped["year_month"].max()) if len(grouped) else None,
        "routes": int(grouped["route_code"].nunique()),
    }


if __name__ == "__main__":
    print(ingest_dgca())
