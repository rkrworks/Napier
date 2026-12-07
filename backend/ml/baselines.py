"""Time-based holdout evaluation for Naive and Heuristic (forecaster.py) baselines.

Strict evaluation rules:
- Time-based split ONLY (last 6 months of available fare dates = holdout). No shuffling.
- Baseline 1 (Naive): previous year's median fare for the same (route_code, lead_time_bucket),
  falling back strictly within the training split to (route_code) then global training median.
- Baseline 2 (Heuristic): PriceForecaster.predict_route_fare() in app/ml/forecaster.py anchored
  on the same zero-leakage prior-year base and target departure_date demand factor.
"""
from __future__ import annotations

import json
from pathlib import Path
import sys

import numpy as np
import pandas as pd

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.ml.forecaster import PriceForecaster  # noqa: E402

DATA_PATH = BACKEND_DIR / "data" / "fares_india.csv"


def lead_time_bucket(days: int) -> str:
    if days <= 3:
        return "0-3d"
    if days <= 7:
        return "4-7d"
    if days <= 14:
        return "8-14d"
    if days <= 30:
        return "15-30d"
    return "31+d"


def compute_mae_mape(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, float]:
    abs_err = np.abs(y_true - y_pred)
    mae = float(np.mean(abs_err))
    mape = float(np.mean(abs_err / np.maximum(y_true, 1e-9)) * 100.0)
    return {"mae_inr": round(mae, 2), "mape_pct": round(mape, 2)}


def time_based_split(df: pd.DataFrame, holdout_months: int = 6) -> tuple[pd.DataFrame, pd.DataFrame, pd.Timestamp]:
    work = df.copy()
    work["dep_dt"] = pd.to_datetime(work["departure_date"], format="%Y-%m-%d")
    work = work.sort_values("dep_dt").reset_index(drop=True)
    max_dt = work["dep_dt"].max()
    cutoff = max_dt - pd.DateOffset(months=holdout_months)
    train = work[work["dep_dt"] < cutoff].copy()
    holdout = work[work["dep_dt"] >= cutoff].copy()
    return train, holdout, cutoff


def evaluate_baselines(fares_path: Path = DATA_PATH) -> dict:
    if not fares_path.exists():
        raise FileNotFoundError(f"Missing {fares_path}. Run `python -m ml.ingest_all` first.")

    df = pd.read_csv(fares_path)
    df["lead_bucket"] = df["days_to_departure"].astype(int).map(lead_time_bucket)

    train_df, holdout_df, cutoff = time_based_split(df, holdout_months=6)
    if train_df.empty or holdout_df.empty:
        raise RuntimeError("Insufficient date span to create both train and 6-month holdout splits.")

    train_df["year"] = train_df["dep_dt"].dt.year
    holdout_df["year"] = holdout_df["dep_dt"].dt.year

    # Build lookup tables strictly from training data
    yr_route_bucket_med = (
        train_df.groupby(["year", "route_code", "lead_bucket"])["price_inr"].median().to_dict()
    )
    yr_route_med = train_df.groupby(["year", "route_code"])["price_inr"].median().to_dict()
    bucket_med = train_df.groupby("lead_bucket")["price_inr"].median().to_dict()
    global_med = float(train_df["price_inr"].median())

    def naive_lookup(row_year: int, route_code: str, bucket: str) -> float:
        prev_y = row_year - 1
        val = yr_route_bucket_med.get((prev_y, route_code, bucket))
        if val is not None:
            return float(val)
        val = yr_route_med.get((prev_y, route_code))
        if val is not None:
            return float(val)
        val = bucket_med.get(bucket)
        if val is not None:
            return float(val)
        return global_med

    # Map unique holdout (year, departure_date, origin, destination, route_code, lead_bucket)
    unique_keys = holdout_df[
        ["year", "departure_date", "origin", "destination", "route_code", "lead_bucket"]
    ].drop_duplicates()

    forecaster = PriceForecaster()
    naive_map: dict[tuple, float] = {}
    heuristic_map: dict[tuple, float] = {}

    for rec in unique_keys.itertuples(index=False):
        k = (rec.year, rec.departure_date, rec.origin, rec.destination, rec.route_code, rec.lead_bucket)
        base_pred = naive_lookup(rec.year, rec.route_code, rec.lead_bucket)
        naive_map[k] = base_pred
        # forecaster.py target horizon uses departure_date holiday/weekend/season factor
        f_out = forecaster.predict_route_fare(
            rec.origin,
            rec.destination,
            current_live_base=base_pred,
            departure_date=rec.departure_date,
        )
        heuristic_map[k] = float(f_out["predicted_price_7d"])

    key_series = list(
        zip(
            holdout_df["year"],
            holdout_df["departure_date"],
            holdout_df["origin"],
            holdout_df["destination"],
            holdout_df["route_code"],
            holdout_df["lead_bucket"],
        )
    )
    y_true = holdout_df["price_inr"].to_numpy(dtype=float)
    y_naive = np.array([naive_map[k] for k in key_series], dtype=float)
    y_heur = np.array([heuristic_map[k] for k in key_series], dtype=float)

    train_routes = set(train_df["route_code"].unique())
    matched_mask = holdout_df["route_code"].isin(train_routes).to_numpy()

    # Corridor-day median aggregation (daily route + days_to_departure median price)
    daily_holdout = (
        holdout_df.assign(y_naive=y_naive, y_heur=y_heur)
        .groupby(["departure_date", "route_code", "days_to_departure"], as_index=False)
        .agg(
            actual_median=("price_inr", "median"),
            y_naive=("y_naive", "first"),
            y_heur=("y_heur", "first"),
        )
    )
    daily_matched = daily_holdout[daily_holdout["route_code"].isin(train_routes)]

    train_max_dt = train_df["dep_dt"].max()
    holdout_min_dt = holdout_df["dep_dt"].min()

    return {
        "split": {
            "method": "time_based_last_6_months",
            "holdout_cutoff_date": cutoff.strftime("%Y-%m-%d"),
            "train_rows": int(len(train_df)),
            "train_date_range": [
                train_df["dep_dt"].min().strftime("%Y-%m-%d"),
                train_max_dt.strftime("%Y-%m-%d"),
            ],
            "holdout_rows": int(len(holdout_df)),
            "holdout_matched_route_rows": int(matched_mask.sum()),
            "holdout_cold_start_route_rows": int((~matched_mask).sum()),
            "holdout_date_range": [
                holdout_min_dt.strftime("%Y-%m-%d"),
                holdout_df["dep_dt"].max().strftime("%Y-%m-%d"),
            ],
            "gap_days_between_train_and_holdout": int((holdout_min_dt - train_max_dt).days),
        },
        "row_level_all_holdout": {
            "n_rows": int(len(y_true)),
            "naive_prev_year_median": compute_mae_mape(y_true, y_naive),
            "forecaster_py_heuristic": compute_mae_mape(y_true, y_heur),
        },
        "row_level_matched_routes_only": {
            "n_rows": int(matched_mask.sum()),
            "naive_prev_year_median": compute_mae_mape(y_true[matched_mask], y_naive[matched_mask]),
            "forecaster_py_heuristic": compute_mae_mape(y_true[matched_mask], y_heur[matched_mask]),
        },
        "corridor_day_median_all": {
            "n_groups": int(len(daily_holdout)),
            "naive_prev_year_median": compute_mae_mape(
                daily_holdout["actual_median"].to_numpy(),
                daily_holdout["y_naive"].to_numpy(),
            ),
            "forecaster_py_heuristic": compute_mae_mape(
                daily_holdout["actual_median"].to_numpy(),
                daily_holdout["y_heur"].to_numpy(),
            ),
        },
        "corridor_day_median_matched_routes": {
            "n_groups": int(len(daily_matched)),
            "naive_prev_year_median": compute_mae_mape(
                daily_matched["actual_median"].to_numpy(),
                daily_matched["y_naive"].to_numpy(),
            ),
            "forecaster_py_heuristic": compute_mae_mape(
                daily_matched["actual_median"].to_numpy(),
                daily_matched["y_heur"].to_numpy(),
            ),
        },
    }


if __name__ == "__main__":
    report = evaluate_baselines()
    print(json.dumps(report, indent=2))
