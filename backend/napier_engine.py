"""Computes the Jevons airfare index from archived `raw_flight_prices` and writes `airfare_index_metrics`."""
from datetime import date as date_cls, datetime, timedelta, timezone

import numpy as np
import pandas as pd

from app.core.db import supabase_client

BENCHMARK_BASE_FARE = 4000.0  # base-period benchmark fare (INR)


def remove_outliers_iqr(df: pd.DataFrame, column: str) -> pd.DataFrame:
    if len(df) < 4:
        return df
    q1, q3 = df[column].quantile(0.25), df[column].quantile(0.75)
    iqr = q3 - q1
    return df[(df[column] >= q1 - 1.5 * iqr) & (df[column] <= q3 + 1.5 * iqr)]


def calculate_jevons_index(current_prices: np.ndarray, base_prices: np.ndarray) -> float:
    """Jevons geometric-mean index: exp(mean(ln(Pt / P0))) * 100."""
    return round(float(np.exp(np.mean(np.log(current_prices / base_prices))) * 100.0), 4)


def run_napier_engine(target_date: str | None = None) -> None:
    if supabase_client is None:
        raise RuntimeError("SUPABASE_URL / SUPABASE_KEY must be set.")

    calc_date = date_cls.fromisoformat(target_date) if target_date else datetime.now(timezone.utc).date()
    day_start = datetime(calc_date.year, calc_date.month, calc_date.day, tzinfo=timezone.utc)
    day_end = day_start + timedelta(days=1)

    # Page through raw_flight_prices for the target UTC scraped_at day
    page_size = 1000
    all_rows = []
    start = 0
    while True:
        res = (
            supabase_client.table("raw_flight_prices")
            .select("*")
            .gte("scraped_at", day_start.isoformat())
            .lt("scraped_at", day_end.isoformat())
            .range(start, start + page_size - 1)
            .execute()
        )
        rows = res.data or []
        all_rows.extend(rows)
        if len(rows) < page_size:
            break
        start += page_size

    data = all_rows
    if not data:
        print(f"No raw records found for {calc_date.isoformat()}.")
        return

    df = pd.DataFrame(data)
    df = df[pd.to_numeric(df["price"], errors="coerce") > 0]
    if df.empty:
        print(f"No positive price records found for {calc_date.isoformat()}.")
        return

    records = []
    calc_date_str = calc_date.isoformat()
    for (route_code, lead), group in df.groupby(["route_code", "lead_time_days"]):
        clean = remove_outliers_iqr(group, "price")
        if clean.empty:
            continue
        prices = clean["price"].to_numpy(dtype=float)
        jevons = calculate_jevons_index(prices, np.full_like(prices, BENCHMARK_BASE_FARE))
        avg = round(float(np.mean(prices)), 2)
        # Note: 'mom_change_pct' records (jevons - 100.0), measuring the percentage change
        # relative to the benchmark base fare (4000 INR), rather than a calendar month-over-month delta.
        # 'avg_total_fare' is preserved in the schema for parity with raw price aggregation.
        records.append({
            "calculation_date": calc_date_str,
            "route_code": route_code,
            "lead_time_days": int(lead),
            "sample_count": len(clean),
            "avg_base_fare": avg,
            "avg_total_fare": avg,
            "jevons_index_value": jevons,
            "mom_change_pct": round((jevons - 100.0), 2),
        })

    if records:
        supabase_client.table("airfare_index_metrics").upsert(
            records,
            on_conflict="calculation_date,route_code,lead_time_days",
        ).execute()
        print(f"Upserted {len(records)} index rows for {calc_date_str}.")


if __name__ == "__main__":
    run_napier_engine()
