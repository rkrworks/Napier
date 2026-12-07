# Changelog

All notable changes for the Napier v2.0 rebuild are listed below, ordered from the most recent phase back to the baseline fixes.

## [2.0.0] — Napier Rebuild & Dual-Host Release

### UI Rebuild, Design System & Features
- Rebuilt the Next.js 16 + Tailwind v4 frontend (`frontend/src/app/**`, `frontend/src/components/**`, `frontend/src/lib/**`) from scratch using semantic CSS variables (`--background`, `--surface`, `--surface-raised`, `--border`, `--text-primary`, `--text-muted`, `--accent`, `--accent-hover`, `--success`, `--warning`, `--danger`) with a single sky/cyan accent, WCAG AA contrast in light and dark modes, `prefers-color-scheme` support plus pre-paint theme persistence (`lib/theme.ts`), Lucide icons only, `Plus Jakarta Sans` + `Inter` + `JetBrains Mono` typography (`12, 14, 16, 20, 28, 40 px`), 150–220 ms transitions with `prefers-reduced-motion` support, and responsive layouts verified at `360px` and `1440px`.
- Implemented all 10 interactive capabilities with explicit offline/unconfigured degradation and zero fabricated pricing:
  1. **Command Palette** (`Ctrl/Cmd+K`) in `CommandPalette.tsx` for quick corridor navigation, actions, and theme switching.
  2. **Watched Corridors** (`Watchlist.tsx`) storing origin, destination, departure date, target price, and notes.
  3. **Live Target-Price Evaluation** (`lib/targetPriceStatus.ts`) comparing watched targets against fetched cheapest carrier fares.
  4. **Supabase Realtime Subscriptions** (`lib/supabase/realtime.ts`) for `watched_routes` and `activity_logs`.
  5. **Offline Drafts & Conflict Resolution** (`lib/offlineDrafts.ts`, `ConflictResolverModal.tsx`) queuing local changes in `localStorage` and syncing on reconnect with side-by-side field conflict resolution.
  6. **CSV/JSON Export & Import** (`lib/exportImport.ts`, `ImportExportModal.tsx`) with schema validation and preview before import.
  7. **Per-Route Activity Timeline** (`ActivityPanel.tsx`) displaying database-trigger-written `activity_logs` entries.
  8. **Side-by-Side Corridor Comparison** (`CorridorCompare.tsx`) comparing 2 to 3 corridors with live quotes and 7-day surge horizons.
  9. **Archived Jevons Index & Lead-Time Curve** (`HistoricTrends.tsx`) sourced from `airfare_index_metrics`.
  10. **Shareable URLs & App-Shell PWA** (`lib/shareUrl.ts`, `PwaManager.tsx`, `public/sw.js`, `public/manifest.webmanifest`) scoped strictly to static shell assets (no API/Supabase caching).
- Added 18 Vitest + React Testing Library unit/accessibility tests (`frontend/src/__tests__/features.test.ts`, `frontend/src/__tests__/components.test.tsx`).
- Removed legacy static artifacts (`docs/`, root `index.html`, `frontend/public/assets/`, `frontend/src/styles/`) after the rebuilt static export passed lint, TypeScript, tests, headless browser console checks, overflow checks, and `axe-core` scans.
- Fixed 360 px mobile header overflow and adjusted light-mode status tokens for WCAG AA compliance.

### Dual-Host Static Deployment (Vercel + GitHub Pages)
- Configured `frontend/next.config.ts` to always export static output (`output: "export"`) with runtime-configurable `NEXT_PUBLIC_BASE_PATH` (`""` on Vercel, `"/Napier"` on GitHub Pages) and removed hardcoded `/Napier` and Render URL defaults.
- Updated `frontend/scripts/postbuild.mjs` (converted to ESM) to generate `out/404.html` and `out/.nojekyll`.
- Consolidated deployment onto a single root `vercel.json` targeting `frontend/out` and deleted `frontend/vercel.json`.
- Updated `.github/workflows/deploy-pages.yml` to inject `NEXT_PUBLIC_BASE_PATH`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

### Supabase Schema, Security & Typed Client
- Preserved existing archive/cache tables (`fare_cache`, `raw_flight_prices`, `airfare_index_metrics`) in `supabase/migrations/001_preserve_existing_tables.sql`.
- Added idempotent migrations:
  - `002_watched_routes.sql`: owner-only CRUD RLS policies using `auth.uid()` (anonymous sign-in compatible).
  - `003_activity_logs_and_trigger.sql`: owner-only `SELECT` on `activity_logs`, populated exclusively by a `SECURITY DEFINER` trigger with pinned `search_path`.
  - `004_realtime_publication.sql`: Realtime publication wiring for `watched_routes` and `activity_logs`.
- Added `supabase/build-schema.mjs` to deterministically regenerate and verify `supabase/schema.sql`.
- Added typed browser Supabase client (`frontend/src/lib/supabase/database.types.ts`, `client.ts`, `queries.ts`, `realtime.ts`) with anonymous sign-in (`signInAnonymously()`) and explicit `SupabaseConfigError` / `SupabaseQueryError` handling.

### Backend Hardening & Fixes
- Added `GET /health` endpoint, structured JSON logging (`app/core/logging.py`), SerpApi request timeouts (`SERPAPI_TIMEOUT_SECONDS`), optional Redis fare caching alongside Supabase/in-memory cache, and sliding-window per-IP rate limiting on `/api/v1/predict` and `/api/v1/assistant/chat` (`app/core/rate_limit.py`).
- Enforced strict explicit `ALLOWED_ORIGINS` CORS configuration (`app/core/config.py`, `app/main.py`) rejecting wildcards.
- Fixed airport autocomplete `iata`/`code` field parity, forwarded `departure_date` through `predict.py` and `assistant.py` into `forecaster.py`, tightened Google Flights URL validation (`app/scrapers/parse.py`), masked raw DB error details (`app/api/v1/routes.py` returns `502`), and made `napier_engine.py` day-filtered and idempotently upserted.
- Updated `render.yaml` and `backend/.env.example`, and expanded pytest coverage to 37 passing tests (`backend/tests/*`).

### Baseline Hygiene
- Removed stale `STATE.md` and `PLAN.md` planning documents.
