# NAPIER Execution Plan (`PLAN.md`)

**Execution Order:** Phase A (Backend & Supabase) → Phase B (Dual-Host Build) → Phase C (UI Rebuild) → Phase D (Five New Features & Verification).
Each task commits on completion with a task-named commit message and stops at every phase gate for review.

---

## Phase A — Backend & Supabase (Remaining Tasks)

### Task A1: Add deterministic `schema.sql` generator & verify backend/TS state
- **Files touched:**
  - `supabase/build-schema.mjs` (new script concatenating `supabase/migrations/001`–`004` with header/RLS matrix so `supabase/schema.sql` regenerates deterministically)
  - `supabase/schema.sql` (regenerated via script)
  - `backend/` & `supabase/migrations/*` & `frontend/src/lib/supabase/*` (commit existing working-tree Phase A changes cleanly)
- **Acceptance criteria:**
  - `node supabase/build-schema.mjs --check` (or regenerating + `git diff --exit-code supabase/schema.sql`) proves `schema.sql` matches the ordered migrations identically.
  - All 32 backend tests pass and `compileall` + `tsc --noEmit` succeed.
  - Local Postgres / Supabase CLI availability checked; if unavailable, migration execution is explicitly recorded as `NOT VERIFIED` in the Phase A gate report.
- **Proof command:**
  - `node supabase/build-schema.mjs --check`
  - `cd backend && C:\Users\kaush\AppData\Local\Programs\Python\Python313\python.exe -m pytest -v && C:\Users\kaush\AppData\Local\Programs\Python\Python313\python.exe -m compileall -q .`
  - `cd frontend && npx tsc --noEmit`
- **Risk:** Low. If no local Postgres/Supabase CLI exists, SQL syntax/RLS runtime behavior remains unexecuted locally until applied to a test Postgres/Supabase instance.

*(Phase A Gate: Stop for user review before Phase B.)*

---

## Phase B — Dual-Host Build (`Vercel` + `GitHub Pages`)

### Task B1: Configurable `basePath`, `404.html` SPA fallback, and cross-platform scripts
- **Files touched:**
  - `frontend/next.config.ts` (replace hardcoded `/Napier` with `NEXT_PUBLIC_BASE_PATH` normalized leading-slash / empty string; keep `output: "export"`, `images: { unoptimized: true }`, `trailingSlash: true`)
  - `frontend/package.json` (install `cross-env` or use Node wrapper for cross-platform env vars; add `build:gh-pages` using `NEXT_PUBLIC_BASE_PATH` without hardcoded POSIX syntax)
  - `frontend/scripts/postbuild.js` (remove broken `.next/*-manifest.json` copy; copy `out/index.html` -> `out/404.html` and ensure `out/.nojekyll`)
  - `frontend/.env.example` (document `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_BASE_PATH`)
- **Acceptance criteria:**
  - Single codebase builds cleanly via `output: "export"` for both `NEXT_PUBLIC_BASE_PATH=""` and `NEXT_PUBLIC_BASE_PATH="/Napier"`.
  - `frontend/out/404.html` is generated as a copy of `frontend/out/index.html`, and `frontend/out/.nojekyll` exists.
- **Proof command:**
  - `cd frontend && npx cross-env NEXT_PUBLIC_BASE_PATH="" npm run build` and `cd frontend && npx cross-env NEXT_PUBLIC_BASE_PATH="/Napier" npm run build`
  - Verify `frontend/out/404.html` and asset prefixes in `frontend/out/index.html`.
- **Risk:** Medium. Hash/query routing ensures client navigation works identically under both `/` and `/<repo-name>/` without Next.js dynamic server routes.

### Task B2: Remove duplicate `vercel.json`, update GitHub Pages workflow, and harden `api.ts`
- **Files touched:**
  - `vercel.json` (root config updated to build `frontend/` static export `frontend/out` with clean SPA fallback, or `.next`—using `frontend/out` guarantees identical one-build behavior across Vercel and GitHub Pages)
  - `frontend/vercel.json` (removed or moved to `legacy/` so only root `vercel.json` remains)
  - `.github/workflows/deploy-pages.yml` (pass `NEXT_PUBLIC_BASE_PATH: "/${{ github.event.repository.name }}"`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` from repo vars/secrets)
  - `frontend/src/lib/api.ts` (remove hardcoded `https://napier-backend.onrender.com` fallback; require `NEXT_PUBLIC_API_URL` and throw a typed `ApiConfigError` / `NETWORK` error cleanly so live features show a clear "Live data unavailable" state when unset, unreachable, or CORS-blocked)
- **Acceptance criteria:**
  - Exactly one `vercel.json` exists in active project root.
  - Unsetting `NEXT_PUBLIC_API_URL` does not silently call any hardcoded external URL or crash the app.
- **Proof command:**
  - `npm run build` with `NEXT_PUBLIC_BASE_PATH=""` and `NEXT_PUBLIC_BASE_PATH="/Napier"`; inspect `vercel.json` count.
- **Risk:** Low.

*(Phase B Gate: Stop for user review before Phase C.)*

---

## Phase C — Design System & Full UI Rebuild

### Task C1: Move legacy artifacts to `legacy/` (after confirmation) & establish design tokens
- **Files touched:**
  - Move `docs/`, root `index.html`, `frontend/public/assets/`, `frontend/src/styles/`, and `frontend/vercel.json` into `legacy/` (preserving git history/reversibility; nothing deleted without approval).
  - `frontend/src/app/globals.css` (new design tokens: `--background`, `--surface`, `--surface-raised`, `--border`, `--text-primary`, `--text-muted`, `--accent`, `--accent-hover`, `--success`, `--warning`, `--danger` using a single sky/cyan accent hue; WCAG AA contrast pairs in light & dark; typography scale strictly `12, 14, 16, 20, 28, 40 px`; 4/8px spacing; 150–220ms transitions respecting `prefers-reduced-motion`; zero `bg-slate-850`, zero purple, zero `100svh` section locks)
  - `frontend/src/app/layout.tsx` & `frontend/src/lib/theme.ts` (load display + body fonts + `JetBrains Mono` for codes/prices; honor `prefers-color-scheme` with manual toggle persisted in `localStorage`)
- **Acceptance criteria:**
  - Light/dark theme automatically matches OS `prefers-color-scheme` on first visit and toggles cleanly without FOUC.
  - Zero invalid Tailwind tokens (`slate-850`), zero purple/violet classes, zero `100svh` overrides.
- **Proof command:**
  - `cd frontend && npm run lint && npx tsc --noEmit`
- **Risk:** Low.

### Task C2: Rebuild all core views, ARIA combobox, safe Markdown assistant, & Watchlist shell
- **Files touched:**
  - `frontend/src/components/Header.tsx` (navigation with real anchors/views, theme toggle, backend/Supabase/Realtime status indicator, Command Palette trigger)
  - `frontend/src/components/RouteSearch.tsx` (ARIA `role="combobox"` autocomplete with keyboard arrows/Enter/Escape, inline validation for empty/invalid/identical IATA codes, swap button, disabled submit while pending)
  - `frontend/src/components/TelemetryOverview.tsx` (KPI cards computed strictly from live response data—zero hardcoded `₹4,890`/`100.0`—plus skeleton/empty/error states)
  - `frontend/src/components/CarrierCards.tsx` (dynamically highlights cheapest carrier, sort control, skeleton/empty/error states, Lucide icons)
  - `frontend/src/components/FareChart.tsx` (Recharts bar chart with skeleton/empty/error states and SR summary)
  - `frontend/src/components/ForecastPanel.tsx` (uses backend `predicted_price_1h`/`24h`/`7d`, `confidence_corridors`, and `holiday_impact_pct` directly—no fabricated `"HIGH"`/`"MEDIUM"` curve)
  - `frontend/src/components/HistoricTrends.tsx` (reads from backend `/api/v1/index-trends` with direct Supabase `airfare_index_metrics` fallback when backend is offline; skeleton/empty/error states)
  - `frontend/src/components/AssistantDrawer.tsx` (safe structured Markdown renderer—no raw `###`/`**`, syncs active route, clear error/unavailable banner if backend unreachable)
  - `frontend/src/components/WatchlistPanel.tsx` (CRUD UI for `watched_routes` with heading, skeleton, empty state, inline form validation, pending state)
  - `frontend/src/app/page.tsx` (hash-state view coordination, graceful degradation banner when backend is unreachable or `NEXT_PUBLIC_API_URL` is unset)
- **Acceptance criteria:**
  - Every view has a clear heading, skeleton loader, empty state, and error state.
  - Responsive across `360px` mobile and `1440px` desktop in both light and dark modes with zero horizontal overflow or overlapping text.
- **Proof command:**
  - `cd frontend && npm run lint && npx tsc --noEmit && npm run build`
  - Playwright / headless Chromium screenshot capture at `360x844` and `1440x900` (light + dark) + visual inspection.
- **Risk:** Medium (chart sizing and combobox keyboard handling across mobile/desktop).

*(Phase C Gate: Stop for user review before Phase D.)*

---

## Phase D — Five New Features, Automated Tests, Accessibility & Final Docs

### Task D1: Command Palette (`Ctrl/Cmd + K`)
- **Files touched:**
  - `frontend/src/components/CommandPalette.tsx`
  - `frontend/src/app/page.tsx`
- **Acceptance criteria:** `Ctrl+K` / `Cmd+K` opens modal dialog, fuzzy-searches airports, popular corridors, watched routes, views, and actions (theme toggle, open copilot, export/import), supports full keyboard navigation (`ArrowUp`/`ArrowDown`/`Enter`/`Escape`), and restores focus on close.
- **Proof command:** Vitest + Testing Library unit/interaction test + manual keyboard check.
- **Risk:** Low.

### Task D2: Supabase Realtime Subscription
- **Files touched:**
  - `frontend/src/lib/supabase/realtime.ts`
  - `frontend/src/components/WatchlistPanel.tsx`, `frontend/src/components/Header.tsx`
- **Acceptance criteria:** Subscribes to `watched_routes` and `activity_logs` for the signed-in anonymous user; reflects inserts/updates/deletes without page reload; displays Realtime connection status (`SUBSCRIBED` / `RECONNECTING` / `OFFLINE`); unsubscribes cleanly on unmount.
- **Proof command:** Vitest test mocking Supabase channel lifecycle (`subscribe`/`unsubscribe`) + manual multi-tab check (if Supabase env configured; otherwise marked `NOT VERIFIED` live).
- **Risk:** Low-Medium (depends on live Supabase project credentials for live verification).

### Task D3: Offline-Friendly Drafts with Reconnect Sync & Conflict Resolution
- **Files touched:**
  - `frontend/src/lib/offlineDrafts.ts`
  - `frontend/src/components/WatchlistPanel.tsx`
- **Acceptance criteria:** Unsaved edits persist to `localStorage`; offline or failed writes queue as pending drafts with a visible pending-sync badge; `online` event triggers automatic sync; if server `updated_at` differs from draft base `updated_at`, displays a conflict resolution UI showing both local draft and server versions (never silently overwriting).
- **Proof command:** Vitest unit/component tests covering offline queuing, reconnect flush, and conflict resolution modal.
- **Risk:** Medium (conflict state edge cases).

### Task D4: CSV & JSON Export/Import with Validation & Preview
- **Files touched:**
  - `frontend/src/lib/exportImport.ts`
  - `frontend/src/components/ImportExportModal.tsx`
- **Acceptance criteria:** Exports watched routes to valid CSV and JSON; imports CSV/JSON files with strict per-row schema validation (IATA regex, distinct airports, valid `YYYY-MM-DD`, positive optional `target_price`), shows row-level errors and a diff/preview table of valid rows, and requires explicit confirmation before batch-inserting into Supabase.
- **Proof command:** Vitest tests for CSV/JSON serialization, invalid row rejection, preview state, and confirm callback.
- **Risk:** Low.

### Task D5: Per-Item Activity History
- **Files touched:**
  - `frontend/src/components/ActivityHistoryDrawer.tsx`
  - `frontend/src/components/WatchlistPanel.tsx`
- **Acceptance criteria:** Clicking history on any watched route loads `activity_logs` for `item_id` (plus realtime updates), displaying actor ID/label, action (`INSERT`/`UPDATE`/`DELETE`), timestamp, and field-level `from -> to` diffs.
- **Proof command:** Vitest component test rendering diff entries + empty/loading/error states.
- **Risk:** Low.

### Task D6: Comprehensive Test Suite, Accessibility Audit (`axe-core`), & Documentation
- **Files touched:**
  - `frontend/vitest.config.ts`, `frontend/src/__tests__/*`
  - `CHANGELOG.md`, `README.md`
- **Acceptance criteria:**
  - Vitest + Testing Library suite passes covering utilities, combobox, five new features, and rebuilt views.
  - `axe-core` audit runs against rendered views with **0 critical** and **0 serious** violations.
  - Backend `pytest` passes (`32+` tests).
  - `README.md` documents local setup, all frontend & backend env vars, `supabase/schema.sql` setup, anonymous-auth browser-storage caveat, and Vercel + GitHub Pages deployment guides.
  - `CHANGELOG.md` lists every file changed.
- **Proof command:**
  - `cd frontend && npm test && npm run lint && npx tsc --noEmit && npm run build`
  - `cd backend && C:\Users\kaush\AppData\Local\Programs\Python\Python313\python.exe -m pytest -v`
  - Headless browser `axe-core` scan + manual check log.
- **Risk:** Low.

*(Phase D Gate: Final report + ask before deleting `legacy/`.)*

---

## Decisions Needed From You

1. **Moving legacy files to `legacy/`:** May I move `docs/`, root `index.html`, `frontend/public/assets/`, `frontend/src/styles/`, and `frontend/vercel.json` into `legacy/` during Phase B/C? (Nothing will be deleted without your explicit later approval.)
2. **Local Postgres / Supabase CLI for Phase A migration gate:** Because neither `psql`, `supabase` CLI, nor `docker` is installed on this machine, do you want me to mark live SQL migration execution as `NOT VERIFIED` at the Phase A gate and proceed on `"proceed"`, or do you have a local Postgres/test database path you want me to install/run against?
3. **Committing existing Phase A work:** Confirm you approve committing the Phase A changes currently in the working tree (`backend/`, `supabase/`, `frontend/src/lib/supabase/`) alongside `supabase/build-schema.mjs` so Phase A starts with a clean git history.
