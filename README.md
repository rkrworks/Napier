# NAPIER v2.0

National Airfare Price Index & Route Telemetry: live one-way Indian airfare quotes sourced via SerpApi (Google Flights `gl=in`), rule-based holiday-demand horizons, archived Jevons price index curves, side-by-side corridor comparison, and Supabase-backed watchlists with offline draft queueing.

```
backend/   FastAPI API + scraper/index jobs (deployed on Render; holds all secrets)
frontend/  Next.js 16 + React 19 + Tailwind v4 static export (deployed on Vercel & GitHub Pages)
supabase/  Idempotent SQL migrations (001-004) + deterministic schema.sql generator
```

---

## Core Architecture & Security Guarantees

- **Zero Synthetic Pricing**: Live fares come strictly from Google Flights (`gl=in`) via SerpApi on the FastAPI backend. If `SERPAPI_KEY` or `NEXT_PUBLIC_API_URL` is missing or unavailable, the API responds with `503` and every UI card degrades cleanly with retry messaging.
- **Secret Isolation**: `SERPAPI_KEY`, `REDIS_URL`, and Supabase `SUPABASE_KEY` (`service_role`) stay exclusively on the Render FastAPI backend (`backend/`). Static builds on Vercel and GitHub Pages use only public `NEXT_PUBLIC_*` settings and the Supabase `anon` key protected by Row-Level Security (RLS).
- **Anonymous Auth Storage Caveat**: Watchlist persistence (`watched_routes`) and trigger-recorded history (`activity_logs`) use Supabase **Anonymous Sign-In** (`signInAnonymously()`). Each browser session receives an isolated `auth.uid()` automatically without signup. **Important:** clearing browser storage (`localStorage` / cookies / site data) removes the anonymous session token, making previously saved server rows inaccessible from the client unless you link an email/OAuth identity in Supabase before clearing storage.

---

## Local Development & Verification Commands

### Backend (FastAPI, Python 3.11+ / 3.13)
```powershell
cd backend
copy .env.example .env
# Set SERPAPI_KEY, SUPABASE_URL, SUPABASE_KEY (service_role), and ALLOWED_ORIGINS
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Run backend tests and bytecode verification:
```powershell
cd backend
python -m pytest -v
python -m compileall -q .
```

### Frontend (Next.js 16 Static Export)
```powershell
cd frontend
copy .env.example .env.local
# Set NEXT_PUBLIC_API_URL, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, NEXT_PUBLIC_BASE_PATH=""
npm ci
npm run dev
```

Run frontend checks and dual-target builds:
```powershell
cd frontend
npm test                  # Vitest + React Testing Library
npm run lint              # ESLint
npx tsc --noEmit          # TypeScript check
npm run build             # Static export at root (""), writes out/404.html & out/.nojekyll
npm run build:gh-pages    # Static export for GitHub Pages (NEXT_PUBLIC_BASE_PATH="/Napier")
```

### Supabase Schema Verification
Verify `supabase/schema.sql` matches the ordered migrations in `supabase/migrations/`:
```powershell
node supabase/build-schema.mjs --check
```
To regenerate `supabase/schema.sql` after adding a migration:
```powershell
node supabase/build-schema.mjs
```

---

## Environment Variables Reference

### Backend (`backend/.env.example` / Render)

| Variable | Default | Required | Description |
|---|---|---|---|
| `PROJECT_NAME` | `"NAPIER AI Engine"` | No | FastAPI service title |
| `PORT` | `8000` | No | Server bind port (Render injects `$PORT`) |
| `LOG_LEVEL` | `"INFO"` | No | Structured JSON log level |
| `SERPAPI_KEY` | `""` | Yes (live fares) | SerpApi API key (server-only) |
| `SERPAPI_GL` | `"in"` | No | Google Flights point-of-sale region (`gl`) |
| `SERPAPI_TIMEOUT_SECONDS` | `15` | No | Upstream SerpApi HTTP timeout (seconds) |
| `CACHE_TTL_SECONDS` | `2700` | No | Cache TTL clamped to `1800–3600` seconds |
| `REDIS_URL` | `""` | No | Optional Redis cache URL; falls back to Supabase `fare_cache` or memory |
| `RATE_LIMIT_REQUESTS` | `30` | No | Max requests per IP window on `/predict` & `/assistant/chat` |
| `RATE_LIMIT_WINDOW_SECONDS` | `60` | No | Sliding-window length (seconds) |
| `SUPABASE_URL` | `""` | Recommended | Supabase project URL (`https://<ref>.supabase.co`) |
| `SUPABASE_KEY` | `""` | Recommended | Supabase `service_role` key on Render/cron jobs |
| `ALLOWED_ORIGINS` | `"http://localhost:3000,..."` | Yes | Comma-separated explicit browser origins (no `*` wildcards) |

### Frontend (`frontend/.env.example` / Vercel / GitHub Pages)

| Variable | Example / Default | Required | Description |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | `"http://localhost:8000"` | Optional | Deployed Render FastAPI URL (empty -> graceful offline message) |
| `NEXT_PUBLIC_SUPABASE_URL` | `"https://<ref>.supabase.co"` | Optional | Public Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `"your-supabase-anon-key"` | Optional | Public Supabase `anon` key (RLS-protected browser access) |
| `NEXT_PUBLIC_BASE_PATH` | `""` (Vercel) / `"/Napier"` (Pages) | Target-dependent | Base path prefix baked into the static export |

---

## Database Setup (Supabase)

1. Open your Supabase project's **SQL Editor** (or apply `supabase/migrations/001_preserve_existing_tables.sql` through `004_realtime_publication.sql` in order).
2. Run the generated `supabase/schema.sql` file. All statements are idempotent (`IF NOT EXISTS`, `CREATE OR REPLACE`, `DROP POLICY IF EXISTS`).
3. In **Authentication -> Providers**, enable **Anonymous Sign-Ins** so visitors receive a scoped `auth.uid()` automatically.
4. Tables maintained:
   - Existing intact tables: `fare_cache`, `raw_flight_prices`, `airfare_index_metrics`.
   - New user-scoped tables: `watched_routes` (owner CRUD via `auth.uid()`) and `activity_logs` (owner `SELECT` only; populated strictly via a `SECURITY DEFINER` Postgres trigger with pinned `search_path`).

---

## Deployment Guides

### 1. Backend on Render
- Blueprint is defined in `render.yaml` (`rootDir: backend`, `healthCheckPath: /health`, start command `uvicorn app.main:app --host 0.0.0.0 --port $PORT`).
- Set secrets in Render Dashboard: `SERPAPI_KEY`, `SUPABASE_URL`, `SUPABASE_KEY` (`service_role`), and optional `REDIS_URL`.
- Include both your Vercel URL and GitHub Pages origin (e.g. `https://<user>.github.io`) in `ALLOWED_ORIGINS`.

### 2. Frontend on Vercel (Root Path `/`)
- Root `vercel.json` sets `"framework": null`, installs and builds `frontend/`, and serves the static export from `frontend/out`.
- In Vercel Project Settings -> **General**, keep **Root Directory** blank (repository root `.`) so Vercel picks up root `vercel.json` and avoids root `package.json` Next.js detection errors.
- In Vercel Project Settings -> **Environment Variables**:
  - `NEXT_PUBLIC_BASE_PATH` = `""` (empty string)
  - `NEXT_PUBLIC_API_URL` = your Render backend URL (`https://...onrender.com`)
  - `NEXT_PUBLIC_SUPABASE_URL` = your Supabase project URL
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = your Supabase anon key

### 3. Frontend on GitHub Pages (`/<repo-name>`)
- Workflow file: `.github/workflows/deploy-pages.yml` automatically sets `NEXT_PUBLIC_BASE_PATH="/${{ github.event.repository.name }}"` and deploys `frontend/out` (including `404.html` and `.nojekyll`).
- In GitHub Repository -> **Settings -> Secrets and variables -> Actions -> Variables**, define:
  - `NEXT_PUBLIC_API_URL` = your Render backend URL
  - `NEXT_PUBLIC_SUPABASE_URL` = your Supabase project URL
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = your Supabase anon key
- Ensure GitHub Pages source is set to **GitHub Actions** in **Settings -> Pages**.

---

## Features & Keyboard Shortcuts

- `Ctrl+K` / `Cmd+K`: Open Command Palette to jump between corridors, toggle light/dark mode, or open the Assistant/Import-Export dialogs.
- **Corridor Comparison**: Live 2-to-3 corridor quotes + 7-day surge horizons.
- **Jevons Index & Lead-Time Curve**: Inspect historical `airfare_index_metrics` by lead window (`15`, `7`, `3`, `1` day) or curve view.
- **Watchlist + Offline Drafts**: Save routes with target INR thresholds; edits queued offline sync automatically on reconnect with side-by-side conflict resolution.
- **Import / Export**: Validate, preview, and round-trip watched corridors via JSON or CSV.
- **Shareable URLs & PWA**: Query params (`?origin=...&dest=...&date=...&view=...`) restore exact view state; app-shell-only service worker enables instant shell loading without stale fare caches.
