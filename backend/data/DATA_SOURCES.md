# Napier ML Pipeline — Data Sources & Provenance

This document records every candidate data source attempted for Napier's local machine-learning fare pipeline, exact coverage, terms, and whether programmatic download succeeded. **Zero synthetic or fabricated fare rows are ever created.**

---

## 1. Real Airfare Observations (Target `price` in INR)

| Source | URL | Coverage | Date Range | License / Terms | Download Status |
|---|---|---|---|---|---|
| Kaggle: EaseMyTrip India Flight Prices (`shubhambathwal/flight-price-prediction`) | `https://www.kaggle.com/api/v1/datasets/download/shubhambathwal/flight-price-prediction` (`economy.csv`, `business.csv`) | One-way domestic Indian flights across 6 metro cities (`DEL`, `BOM`, `BLR`, `CCU`, `HYD`, `MAA`), scraped `2022-02-10` across `1–49` `days_left` (`206,774` Economy rows). | `2022-02-11` to `2022-03-31` (48 days) | Kaggle Public Dataset (CC0 / Public Research) | **VERIFIED** (`HTTP 200`, ZIP/CSV) |
| Kaggle: Airfare ML Predicting Flight Fares (`yashdharme36/airfare-ml-predicting-flight-fares`) | `https://www.kaggle.com/api/v1/datasets/download/yashdharme36/airfare-ml-predicting-flight-fares` (`Cleaned_dataset.csv`) | One-way domestic Indian flights across 7 cities (`DEL`, `BOM`, `BLR`, `CCU`, `HYD`, `MAA`, `AMD`), scraped `2023-01-15` across `1–50` `Days_left` (`252,033` Economy rows). | `2023-01-16` to `2023-03-06` (49 days) | Kaggle Public Dataset (Public Research) | **VERIFIED** (`HTTP 200`, ZIP/CSV) |
| Kaggle: Flight Fare Prediction MH (`nikhilmittal/flight-fare-prediction-mh`) | `https://www.kaggle.com/api/v1/datasets/download/nikhilmittal/flight-fare-prediction-mh` (`Data_Train.xlsx`) | `10,683` domestic Indian itineraries (`Source`, `Destination`, `Date_of_Journey`, `Price`). **Excluded from training/baselines** because it has no `Date_of_Booking` or `days_left` column. | `2019-03-01` to `2019-06-27` (118 days) | Kaggle Public Dataset | **VERIFIED (inspected; excluded due to missing lead-time)** |
| Napier Scraper Archive (`raw_flight_prices` in Supabase) | Supabase `raw_flight_prices` table (`napier_scraper.py`) | Live/archived Google Flights India fares if a local export or local Postgres CSV is supplied at `backend/data/raw/raw_flight_prices.csv`. | Unknown (live DB not accessed) | Internal Napier Schema | **SKIPPED / NOT VERIFIED** (live Supabase/Render access disabled by policy; no local CSV present) |

---

## 2. Domestic Aviation Traffic Features

| Source | URL | Coverage | Date Range | License / Terms | Download Status |
|---|---|---|---|---|---|
| DGCA Official Digigov Portal | `https://www.dgca.gov.in/digigov-portal/?page=jsp/dgca/InventoryList/dataReports/aviationDataReports/domesticTraffic/domesticTraffic.jsp` | Official DGCA Monthly Domestic Traffic Statistics (HTML portal + monthly PDF/XLSX files). | Multi-year | Govt. of India Open Data / DGCA | **NOT VERIFIED** for direct automated CSV bulk ingestion (JS portal + heterogeneous spreadsheets) |
| `Vonter/india-aviation-traffic` (DGCA & MoCA Mirror) | `https://raw.githubusercontent.com/Vonter/india-aviation-traffic/main/aggregated/domestic/city.csv` & `carrier.csv` | Monthly city-pair passenger, freight, and mail volumes (`68,394` rows) + carrier load factors compiled from DGCA spreadsheets. | `2015-04` to `2026-10` (137 distinct months) | Open Database License (**ODbL**), attributing DGCA & Ministry of Civil Aviation | **VERIFIED** (`HTTP 200`, CSV) |

---

## 3. Macro Economic Series (CPI & Aviation Fuel Proxy)

| Source | URL | Coverage | Date Range | License / Terms | Download Status |
|---|---|---|---|---|---|
| RBI DBIE / Handbook CPI (`rbi.org.in`, `dbie.rbi.org.in`) | `https://rbi.org.in/Scripts/PublicationsView.aspx?id=23773` & `https://dbie.rbi.org.in` | Official Reserve Bank of India Consumer Price Index (Combined/IW). Portal requires interactive JS/DBIE queries; linked Appendix XLSX points to capital expenditure rather than monthly CPI CSV. | Multi-year | Reserve Bank of India | **NOT VERIFIED** for direct automated CSV download |
| FRED India CPI (`INDCPIALLMINMEI`, OECD MEI) | `https://fred.stlouisfed.org/graph/fredgraph.csv?id=INDCPIALLMINMEI` | Monthly India Consumer Price Index (All Items, `2015=100`, `819` monthly observations). | `1957-01` to `2025-03` | OECD / FRED Public Terms | **VERIFIED** (`HTTP 200`, CSV) |
| PPAC Domestic ATF Price History (`ppac.gov.in`) | `https://ppac.gov.in/prices/price-build-up-and-atf` | Petroleum Planning & Analysis Cell domestic retail ATF prices; published on site as PDF Ready Reckoners / Flash Reports rather than CSVs. | Multi-year | PPAC / MoPNG Govt. of India | **NOT VERIFIED** for direct automated CSV download |
| FRED Jet Fuel Spot & USD/INR (`WJFUELUSGULF`, `DEXINUS`) | `https://fred.stlouisfed.org/graph/fredgraph.csv?id=WJFUELUSGULF` & `id=DEXINUS` | U.S. EIA Gulf Coast Kerosene-Type Jet Fuel Spot Price (`USD/gal`) + Federal Reserve H.10 `USD/INR`, aggregated monthly to compute a jet-fuel proxy in `INR/litre` (not domestic PPAC excise-inclusive ATF). | `1990-04` to `2026-09` (Fuel); `1973-01` to `2026-11` (FX) | Public Domain (EIA / Federal Reserve) | **VERIFIED** (`HTTP 200`, CSV) |

---

## Critical Data Limits (Read Before Modeling)

1. **Discontinuous Time Span & Temporal Gap**: Publicly accessible Indian domestic fare scrapes span **only two ~7-week windows**: `2022-02-11` to `2022-03-31` (`206,774` rows) and `2023-01-16` to `2023-03-06` (`252,033` rows). There are **0 fare observations** between `2022-04-01` and `2023-01-15` (~9.5-month gap), and **0 fare observations** after `2023-03-06` (`2023-04` through `2026`).
2. **Stale Pre-Merger Scrapes**: The 2022–2023 EaseMyTrip snapshots precede fleet shifts (Go First grounding, Vistara/Air India consolidation, Akasa Air expansion) and do not reflect live Google Flights India (`raw_flight_prices`) fares.
3. **Single Booking-Date Snapshots**: Each Kaggle scrape originated from a single scraping window (`2022-02-10` and `2023-01-15`) swept across `1–50` future departure days, meaning `days_to_departure` and calendar `departure_date` are **collinear** within each year.
4. **Holdout Boundary Implication**: Using the required **last 6 months of data** (`>= 2022-09-06` through `2023-03-06`) assigns all `2022-02..2022-03` rows (`206,774`) to training and all `2023-01..2023-03` rows (`252,033`) to the time-based holdout. Additionally, `AMD` (Ahmedabad) appears in 2023 holdout routes (`~36,281` rows) with zero 2022 history, so baselines are reported both **overall** and on **matched 2022–2023 corridors**.
