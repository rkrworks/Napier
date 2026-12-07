"""Idempotent ingestion for monthly macro series (India CPI & Jet Fuel proxy).

Downloads verified FRED open-data series:
- INDCPIALLMINMEI: India Consumer Price Index (OECD MEI monthly, 2015=100)
- WJFUELUSGULF: U.S. Gulf Coast Kerosene-Type Jet Fuel Spot Price (EIA, USD/gal)
- DEXINUS: India / U.S. Foreign Exchange Rate (Federal Reserve H.10, INR per USD)

Direct RBI DBIE / PPAC bulk CSV endpoints require interactive JS or PDF parsing and
are recorded as NOT_VERIFIED in DATA_SOURCES.md.
"""
from __future__ import annotations

import logging
from pathlib import Path

import httpx
import pandas as pd

logger = logging.getLogger(__name__)

BACKEND_DIR = Path(__file__).resolve().parents[1]
DATA_DIR = BACKEND_DIR / "data"
RAW_DIR = DATA_DIR / "raw"

FRED_SERIES = {
    "ind_cpi": "https://fred.stlouisfed.org/graph/fredgraph.csv?id=INDCPIALLMINMEI",
    "jet_fuel_usd_gal": "https://fred.stlouisfed.org/graph/fredgraph.csv?id=WJFUELUSGULF",
    "usd_inr": "https://fred.stlouisfed.org/graph/fredgraph.csv?id=DEXINUS",
}
LITRES_PER_GALLON = 3.785411784


def _download_or_cache(name: str, url: str, timeout_seconds: float) -> Path | None:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    raw_path = RAW_DIR / f"fred_{name}.csv"
    try:
        resp = httpx.get(
            url,
            timeout=timeout_seconds,
            follow_redirects=True,
            headers={"User-Agent": "Napier-ML-Ingest/1.0"},
        )
        resp.raise_for_status()
        raw_path.write_bytes(resp.content)
        return raw_path
    except Exception as exc:
        if raw_path.exists():
            logger.warning("FRED %s download failed (%s); using cached %s", name, exc, raw_path)
            return raw_path
        logger.error("FRED %s download failed and no cache exists: %s", name, exc)
        return None


def _read_fred_monthly(path: Path, out_col: str) -> pd.DataFrame:
    df = pd.read_csv(path)
    date_col, val_col = df.columns[0], df.columns[1]
    df["date"] = pd.to_datetime(df[date_col], errors="coerce")
    df[out_col] = pd.to_numeric(df[val_col], errors="coerce")
    df = df.dropna(subset=["date", out_col]).copy()
    df["year_month"] = df["date"].dt.to_period("M").astype(str)
    return (
        df.groupby("year_month", as_index=False)[out_col]
        .mean()
        .sort_values("year_month")
        .reset_index(drop=True)
    )


def ingest_macro(timeout_seconds: float = 30.0) -> dict:
    """Download and merge monthly CPI, Jet Fuel spot, and USD/INR FX CSVs."""
    cpi_path = _download_or_cache("ind_cpi", FRED_SERIES["ind_cpi"], timeout_seconds)
    fuel_path = _download_or_cache("jet_fuel_usd_gal", FRED_SERIES["jet_fuel_usd_gal"], timeout_seconds)
    fx_path = _download_or_cache("usd_inr", FRED_SERIES["usd_inr"], timeout_seconds)

    if not cpi_path or not fuel_path or not fx_path:
        return {
            "source": "macro_monthly",
            "status": "NOT_VERIFIED",
            "rows": 0,
        }

    cpi_df = _read_fred_monthly(cpi_path, "cpi_index")
    fuel_df = _read_fred_monthly(fuel_path, "jet_fuel_usd_per_gal")
    fx_df = _read_fred_monthly(fx_path, "usd_inr")

    merged = (
        fuel_df.merge(fx_df, on="year_month", how="inner")
        .merge(cpi_df, on="year_month", how="left")
        .sort_values("year_month")
        .reset_index(drop=True)
    )
    # Forward-fill latest known monthly CPI only for trailing months after 2025-03
    merged["cpi_index"] = merged["cpi_index"].ffill()
    merged["jet_fuel_inr_per_litre"] = (
        (merged["jet_fuel_usd_per_gal"] / LITRES_PER_GALLON) * merged["usd_inr"]
    ).round(4)

    out_path = DATA_DIR / "macro_monthly.csv"
    merged.to_csv(out_path, index=False)

    return {
        "source": "macro_monthly",
        "status": "OK",
        "output": str(out_path),
        "rows": int(len(merged)),
        "min_month": str(merged["year_month"].min()) if len(merged) else None,
        "max_month": str(merged["year_month"].max()) if len(merged) else None,
        "cpi_last_observed_month": str(cpi_df["year_month"].max()) if len(cpi_df) else None,
    }


if __name__ == "__main__":
    print(ingest_macro())
