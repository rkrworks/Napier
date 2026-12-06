# NAPIER Repository State (`STATE.md`)

**Source Evaluated:** `c:\Users\kaush\OneDrive\Desktop\Napier-1` (Windows workspace; see Surprises below regarding `/mnt/user-data/uploads/Napier-main__1__1.zip`).
**Git HEAD:** `df6e86f` (`fix(deploy): resolve Vercel routes-manifest missing error with dual .next and out manifest generation`)
**Working Tree Status:** Uncommitted Phase A backend, Supabase migration, and typed Supabase client changes are currently present on disk (from the prior Phase A execution turn), while `frontend/` UI, build config, `docs/`, `index.html`, and `vercel.json` remain at `HEAD`.

---

## 1. Environment & Structural Checks

| Check | Result | Details |
|---|---|---|
| `backend/` test results | **32 passed, 0 failed** (working tree); baseline at `HEAD` was **22 passed, 2 failed** | Run via `C:\Users\kaush\AppData\Local\Programs\Python\Python313\python.exe -m pytest -q`. Baseline failures were in `test_serpapi.py` due to hardcoded `"2026-11-20"` vs current date `2026-12-07`. |
| `supabase/` directory | **Present (untracked)** | Added in working tree: `supabase/migrations/001`–`004` and `supabase/schema.sql`. Not present at `HEAD` (`df6e86f`). |
| `legacy/` directory | **Absent (`False`)** | Not yet created. |
| `frontend/src/styles/` | **Present (`True`)** | 6 legacy `tasteskill` CSS files (`backgrounds.css`, `base.css`, `cards.css`, `layout.css`, `motion.css`, `system.css`). |
| `docs/` | **Present (`True`)** | Committed Next.js static export (`_next/`, `index.html`, `404.html`, `404/`, `_not-found/`, `*.txt`) plus a 1,594-file copy of `assets/`. |
| Root `index.html` | **Present (`True`)** | Redirects to `docs/` (`https://rkrworks.github.io/Napier/docs/`). |
| `vercel.json` count | **2 files** | `vercel.json` (root) and `frontend/vercel.json`. |
| `.github/workflows/` | **1 file** | `.github/workflows/deploy-pages.yml`. |
| Local DB tools (`psql`, `supabase`, `docker`) | **Not installed** | `where.exe` returned none for all three; migrations cannot be executed against a local Postgres instance on this machine. |

---

## 2. Git History (`git log -n 20 --oneline`)

```text
df6e86f fix(deploy): resolve Vercel routes-manifest missing error with dual .next and out manifest generation
b94d772 feat(ui,scrapers): rebuild UI with taste skill and fix Google Flights exact price scraper
a98cc3c Merge pull request #4 from rkrworks/main
2b00eac feat(ui): complete taste-skill system integration with design tokens and responsive layout
f54c90e feat(deploy): add dual Vercel and GitHub Pages compatibility with static export and workflows
1625995 feat(ui): rebuild Spatial Glass frontend with taste-skill telemetry architecture
09b35dc feat(backend): harden CORS origins and update env defaults
29100ed Merge pull request #1 from rkrworks/fix/napier-prime
0be9d9b docs: add price accuracy notes, schema details and build commands
1b70731 style(ui): polish Spatial Glass layout, mobile responsiveness and accessibility
6f92a7 fix(forecaster): dynamic festival lookup covering future years
207f3f5 fix(napier_engine): paginate raw_flight_prices and document index metrics
11b77ea fix(parse): label connecting itineraries and support exact booking tokens
d644737 fix(serpapi): pin region to India with SERPAPI_GL and update cache key
4dc8012 Merge pull request #3 from sriharichincholi/Napier-v2.01
5e53ad4 NAPIER v2.0
b7fa734 Merge pull request #2 from sriharichincholi/main
ee8bc2e Add files via upload
dc16df4 Merge pull request #1 from sriharichincholi/jules-napier-v2-rebuild-14126039181506466679
b3a85bb Integrate SerpApi Google Flights engine with 30-minute async caching for ultra-fast response times
```

---

## 3. Complete File Inventory

### Root & CI/CD
- `.gitignore` — Ignores `node_modules/`, `.next/`, `out/`, Python caches, `.env*`, and `.taste-skill/`.
- `.nojekyll` — Disables GitHub Pages Jekyll processing at repo root.
- `AGENTS.md` — Next.js breaking-changes rule pointing to `node_modules/next/dist/docs/`.
- `CLAUDE.md` — Imports `@AGENTS.md`.
- `index.html` — Legacy client-side redirect from repo root to `docs/`.
- `README.md` — Project overview, quickstart, DB DDL snippets, price integrity rules, and env var table.
- `render.yaml` — Render Web Service deployment config for `backend/` (`uvicorn app.main:app`).
- `vercel.json` — Root Vercel config building `frontend/` into `frontend/.next`.
- `.github/workflows/deploy-pages.yml` — GitHub Actions workflow building `frontend` with `GITHUB_PAGES=true` and deploying `frontend/out`.

### Backend (`backend/`)
- `backend/.env.example` — Backend environment variable template (`SERPAPI_KEY`, `SUPABASE_URL`, `SUPABASE_KEY`, `ALLOWED_ORIGINS`, etc.).
- `backend/requirements.txt` — Python dependencies (`fastapi`, `uvicorn`, `pydantic`, `pandas`, `numpy`, `holidays`, `httpx`, `supabase`, `redis`, `pytest`).
- `backend/pytest.ini` — Configures `pythonpath = .` and `testpaths = tests`.
- `backend/main.py` — Re-exports `app.main.app` so `uvicorn main:app` works.
- `backend/napier_scraper.py` — Async batch scraper pulling live quotes for 6 routes across 5 lead times into `raw_flight_prices`.
- `backend/napier_engine.py` — Daily batch job filtering `raw_flight_prices` by `scraped_at` UTC day, removing IQR outliers, and upserting Jevons metrics into `airfare_index_metrics`.
- `backend/app/__init__.py`, `app/api/__init__.py`, `app/api/v1/__init__.py`, `app/core/__init__.py`, `app/data/__init__.py`, `app/ml/__init__.py`, `app/scrapers/__init__.py` — Package markers.
- `backend/app/main.py` — FastAPI app setup, strict CORS middleware, `LiveDataUnavailable` 503 handler, and `/api/v1` router registration.
- `backend/app/schemas.py` — Pydantic request/response schemas (`CarrierQuote`, `ChatRequest` with IATA/date validation, `ChatResponse`).
- `backend/app/core/config.py` — `Settings` loader clamping `CACHE_TTL_SECONDS` (1800–3600s) and strictly parsing `ALLOWED_ORIGINS`.
- `backend/app/core/db.py` — Optional global `supabase_client` initializer from `SUPABASE_URL` and `SUPABASE_KEY`.
- `backend/app/core/cache.py` — Two-tier `FareCache` (in-memory L1 + Redis or Supabase `fare_cache` L2).
- `backend/app/data/airports.py` — Static IATA/city directory (`AIRPORTS`, `ALIASES`), `resolve_route`, `city_of`, and `search_airports`.
- `backend/app/ml/forecaster.py` — `HolidayFeatureTransformer` (Indian holidays across years) and heuristic `PriceForecaster`.
- `backend/app/scrapers/parse.py` — Price/insight extractors, Google Flights URL builder, strict hostname validator, and SerpApi itinerary parser.
- `backend/app/scrapers/serpapi.py` — Async SerpApi Google Flights client (`gl=in`, `currency=INR`, `type=2` one-way) with cache integration.
- `backend/app/api/v1/routes.py` — `/resolve`, `/airports`, and `/index-trends` endpoints.
- `backend/app/api/v1/predict.py` — `/predict/{origin}/{destination}` live quote + forecast endpoint.
- `backend/app/api/v1/assistant.py` — `/assistant/chat` rule-based route advisor endpoint.
- `backend/tests/test_airports.py` — Unit tests for route resolution, aliases, and airport search.
- `backend/tests/test_api.py` — FastAPI `TestClient` tests for `/predict`, `/resolve`, `/airports`, `/index-trends`, `/assistant/chat`, and CORS settings.
- `backend/tests/test_cache.py` — Unit test for L1 memory cache hit and expiry.
- `backend/tests/test_engine.py` — Unit test verifying `napier_engine.py` day filtering and idempotent upsert.
- `backend/tests/test_forecaster.py` — Unit tests for 2027 Indian holiday lookup and `departure_date` forecasting.
- `backend/tests/test_parse.py` — Unit tests for price parsing, connecting legs, booking tokens, and strict hostname validation.
- `backend/tests/test_serpapi.py` — Async tests for SerpApi `gl` parameter, regional cache key, and `fetched_at` timestamp.

### Supabase (`supabase/`, currently untracked in working tree)
- `supabase/migrations/001_preserve_existing_tables.sql` — Idempotent preservation of `fare_cache`, `raw_flight_prices`, `airfare_index_metrics`, unique index, and RLS policies.
- `supabase/migrations/002_watched_routes.sql` — Creates `watched_routes` table, `updated_at` trigger, and owner-only CRUD RLS policies.
- `supabase/migrations/003_activity_logs_and_trigger.sql` — Creates `activity_logs`, revokes client writes, enables owner `SELECT`, and adds trigger reading `auth.uid()`.
- `supabase/migrations/004_realtime_publication.sql` — Enables `REPLICA IDENTITY FULL` and adds `watched_routes` and `activity_logs` to `supabase_realtime`.
- `supabase/schema.sql` — Consolidated idempotent schema file with RLS access matrix.

### Frontend (`frontend/`)
- `frontend/.env.example` — Frontend env template (`NEXT_PUBLIC_API_URL` only; missing Supabase & base-path vars).
- `frontend/package.json` & `frontend/package-lock.json` — Next.js `16.3.4`, React `19.2.8`, Tailwind v4, `recharts`, `lucide-react`, `@supabase/supabase-js`.
- `frontend/eslint.config.mjs` — ESLint 9 Next.js core-web-vitals + TypeScript config.
- `frontend/next.config.ts` — Next.js config with hardcoded `basePath: "/Napier"` when `GITHUB_PAGES === "true"`.
- `frontend/postcss.config.mjs` — Tailwind v4 PostCSS plugin.
- `frontend/tsconfig.json` — Strict TypeScript config with `@/*` alias.
- `frontend/vercel.json` — Duplicate Vercel config inside `frontend/`.
- `frontend/scripts/postbuild.js` — Copies `.next/*-manifest.json` files to `out/`.
- `frontend/src/app/layout.tsx` — Root HTML shell forcing dark-default inline script and `tasteskill` attributes.
- `frontend/src/app/globals.css` — Imports Tailwind v4 plus legacy `tasteskill` CSS and defines palette tokens.
- `frontend/src/app/page.tsx` — Monolithic single-page dashboard containing hardcoded fallback prices and legacy sections.
- `frontend/src/components/Header.tsx` — Sticky header with broken `#trends` anchor and multi-hue gradients.
- `frontend/src/components/RouteSearch.tsx` — Airport search inputs, swap button, date picker, and corridor pills.
- `frontend/src/components/CarrierCards.tsx` — Airline quote cards with sort selector and Google Flights links.
- `frontend/src/components/FareChart.tsx` — Recharts carrier fare bar chart.
- `frontend/src/components/ForecastPanel.tsx` — Forecast banner, 3 horizon cards, and broken 30-day chart curve.
- `frontend/src/components/HistoricTrends.tsx` — Recharts line chart querying `/api/v1/index-trends`.
- `frontend/src/components/AssistantDrawer.tsx` — Slide-over copilot drawer rendering raw Markdown text.
- `frontend/src/lib/api.ts` — Backend API client with hardcoded Render fallback and `r.iata` mapping.
- `frontend/src/lib/format.ts` — INR, duration, stops, and date/time formatters.
- `frontend/src/lib/theme.ts` — Theme store defaulting to dark mode.
- `frontend/src/lib/supabase/database.types.ts` — Typed `Database` TypeScript definitions (untracked).
- `frontend/src/lib/supabase/client.ts` — Typed Supabase browser client + `ensureAnonymousSession()` (untracked).
- `frontend/src/lib/supabase/queries.ts` — Typed CRUD/query helpers for `watched_routes`, `activity_logs`, and `airfare_index_metrics` (untracked).
- `frontend/src/styles/system.css`, `cards.css`, `motion.css`, `layout.css`, `base.css`, `backgrounds.css` — Legacy `tasteskill` CSS framework causing `100svh` section locks.
- `frontend/public/assets/` — 1,594 vendored `tasteskill` asset/script/demo files (`backgrounds`, `components`, `diagrams`, `effects`, `icons`, `layout`, `moments`, `motion`, `objects`, `photos`, `scenes`, `ui`).

### Legacy Static Build (`docs/`)
- `docs/.nojekyll`, `docs/index.html`, `docs/404.html`, `docs/404/index.html`, `docs/_not-found/*`, `docs/_next/*`, `docs/*.txt`, `docs/assets/` (1,594 files) — Committed old static export built with `basePath: "/Napier"`.

---

## 4. Audit Status Table (Working Tree vs. `HEAD` `df6e86f`)

| Audit Item | Working Tree Status | `HEAD` (`df6e86f`) Status | File & Line Evidence |
|---|---|---|---|
| Airport `iata` vs `code` mismatch | **FIXED** (uncommitted) | STILL PRESENT | [backend/app/data/airports.py:103](file:///c:/Users/kaush/OneDrive/Desktop/Napier-1/backend/app/data/airports.py#L103) now emits `{"iata": code, "code": code, "city": city, "country": country}` matching [frontend/src/lib/api.ts:175-186](file:///c:/Users/kaush/OneDrive/Desktop/Napier-1/frontend/src/lib/api.ts#L175-L186). |
| `holiday_impact_factor` `"HIGH"`/`"MEDIUM"` check | **STILL PRESENT** | STILL PRESENT | [frontend/src/components/ForecastPanel.tsx:57-73](file:///c:/Users/kaush/OneDrive/Desktop/Napier-1/frontend/src/components/ForecastPanel.tsx#L57-L73) checks `=== "HIGH"` / `"MEDIUM"`, while [backend/app/ml/forecaster.py:114](file:///c:/Users/kaush/OneDrive/Desktop/Napier-1/backend/app/ml/forecaster.py#L114) returns `f"+{impact}%"`. |
| Hardcoded `basePath: "/Napier"` | **STILL PRESENT** | STILL PRESENT | [frontend/next.config.ts:13-14](file:///c:/Users/kaush/OneDrive/Desktop/Napier-1/frontend/next.config.ts#L13-L14) hardcodes `basePath: isGithubPages ? "/Napier" : ""` and `assetPrefix: isGithubPages ? "/Napier/" : undefined`. |
| `departure_date` not forwarded in `predict.py` & `assistant.py` | **FIXED** (uncommitted) | STILL PRESENT | [backend/app/api/v1/predict.py:44-49](file:///c:/Users/kaush/OneDrive/Desktop/Napier-1/backend/app/api/v1/predict.py#L44-L49), [assistant.py:29-34](file:///c:/Users/kaush/OneDrive/Desktop/Napier-1/backend/app/api/v1/assistant.py#L29-L34), and [forecaster.py:63-119](file:///c:/Users/kaush/OneDrive/Desktop/Napier-1/backend/app/ml/forecaster.py#L63-L119) now accept and propagate `departure_date`. |
| Wildcard / hardcoded CORS | **FIXED** (uncommitted) | STILL PRESENT | [backend/app/core/config.py:16-31](file:///c:/Users/kaush/OneDrive/Desktop/Napier-1/backend/app/core/config.py#L16-L31) strips `"*"` and removed the hardcoded `base_defaults` append loop; `origins` strictly parses `ALLOWED_ORIGINS`. |
| Substring URL check in `parse.py` | **FIXED** (uncommitted) | STILL PRESENT | [backend/app/scrapers/parse.py:7-31,116](file:///c:/Users/kaush/OneDrive/Desktop/Napier-1/backend/app/scrapers/parse.py#L7-L31) now uses `urlparse` (`is_trusted_google_flights_url`) requiring `https`, `google.com`/`*.google.com` host, and `/travel/flights` path. |
| `napier_engine.py` duplicate inserts | **FIXED** (uncommitted) | STILL PRESENT | [backend/napier_engine.py:29-89](file:///c:/Users/kaush/OneDrive/Desktop/Napier-1/backend/napier_engine.py#L29-L89) filters `raw_flight_prices` by UTC `scraped_at` day and uses `.upsert(..., on_conflict="calculation_date,route_code,lead_time_days")`. |
| Raw DB error leakage in `routes.py` | **FIXED** (uncommitted) | STILL PRESENT | [backend/app/api/v1/routes.py:42-44](file:///c:/Users/kaush/OneDrive/Desktop/Napier-1/backend/app/api/v1/routes.py#L42-L44) logs exception details server-side and returns generic `"Database query failed. Please try again later."`. |

---

## 5. Surprises & Environment Notes

1. **Missing Zip Path:** `/mnt/user-data/uploads/Napier-main__1__1.zip` does not exist on this Windows host; `c:\Users\kaush\OneDrive\Desktop\Napier-1` is the active extracted workspace.
2. **Uncommitted Phase A Work on Disk:** The prior Phase A turn already applied backend fixes, `supabase/` SQL migrations/schema, and `frontend/src/lib/supabase/` + `@supabase/supabase-js` in the working tree without committing them.
3. **No Local Postgres / Supabase CLI / Docker:** Neither `psql`, `supabase`, nor `docker` is installed locally, so live database execution of `supabase/migrations/` and `supabase/schema.sql` cannot run on this machine without one of those tools or an approved test Postgres connection.
4. **Duplicate `vercel.json` & POSIX Build Script:** Both root [vercel.json](file:///c:/Users/kaush/OneDrive/Desktop/Napier-1/vercel.json) and [frontend/vercel.json](file:///c:/Users/kaush/OneDrive/Desktop/Napier-1/frontend/vercel.json) exist, and [frontend/package.json](file:///c:/Users/kaush/OneDrive/Desktop/Napier-1/frontend/package.json#L8) uses POSIX-only `GITHUB_PAGES=true ...` syntax that fails on Windows PowerShell/CMD.
