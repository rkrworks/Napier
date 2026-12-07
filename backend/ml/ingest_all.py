"""Run all idempotent data ingestion steps and print a JSON summary."""
from __future__ import annotations

import json
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from ml.ingest_dgca import ingest_dgca
from ml.ingest_fares import ingest_fares
from ml.ingest_macro import ingest_macro
from ml.ingest_supabase import ingest_supabase_export


def run_all_ingestion() -> list[dict]:
    results = [
        ingest_dgca(),
        ingest_macro(),
        ingest_fares(),
        ingest_supabase_export(),
    ]
    return results


if __name__ == "__main__":
    summary = run_all_ingestion()
    print(json.dumps(summary, indent=2))
