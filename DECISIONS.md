# Architectural Decisions

1. **Single Static Build for Vercel and GitHub Pages**
   - `frontend/next.config.ts` unconditionally sets `output: "export"` and derives `basePath` / `assetPrefix` from `NEXT_PUBLIC_BASE_PATH` (`""` for Vercel/local root hosting, `"/Napier"` for GitHub Pages project hosting).
   - `frontend/scripts/postbuild.mjs` emits `out/404.html` and `out/.nojekyll` so client-side navigation and `_next/` static assets resolve identically on GitHub Pages without Jekyll filtering or bespoke server handlers.
   - `frontend/src/lib/basePath.ts` prefixes client references (`manifest.webmanifest`, icons, service worker registration) consistently using the configured base path.

2. **Secret Isolation on FastAPI (Render) Only**
   - Neither Vercel serverless `/api` routes nor the static client ever handle `SERPAPI_KEY`, `REDIS_URL`, or a Supabase `service_role` key.
   - The Render-hosted FastAPI service (`backend/app/main.py`) holds all privileged keys and enforces explicit `ALLOWED_ORIGINS` CORS headers (wildcards rejected) plus per-IP rate limiting on SerpApi-backed routes (`/api/v1/predict`, `/api/v1/assistant/chat`).
   - If `NEXT_PUBLIC_API_URL` is unset or unreachable, the frontend catches `BACKEND_UNCONFIGURED` / network errors and displays per-panel retry controls without fabricating prices.

3. **Supabase Anonymous Auth + Owner-Only RLS + Trigger-Only Audit Logs**
   - Visitors authenticate silently via Supabase `signInAnonymously()` (`frontend/src/lib/supabase/client.ts`), receiving an isolated `auth.uid()` without friction or credentials.
   - `watched_routes` restricts all `SELECT`, `INSERT`, `UPDATE`, and `DELETE` access to `auth.uid() = user_id`.
   - `activity_logs` permits owner `SELECT` only (`auth.uid() = user_id`); direct client writes are disallowed, and entries are inserted solely by a `SECURITY DEFINER` trigger (`SET search_path = public, pg_temp`) reacting to changes on `watched_routes`.
   - Tradeoff: clearing browser site storage deletes the anonymous session token and isolates prior server rows unless the user links a permanent identity in Supabase later.

4. **Idempotent SQL Migrations & Deterministic `supabase/schema.sql`**
   - Legacy production tables (`fare_cache`, `raw_flight_prices`, `airfare_index_metrics`) are preserved without destructive edits in `001_preserve_existing_tables.sql`.
   - `supabase/build-schema.mjs` concatenates `supabase/migrations/*.sql` into `supabase/schema.sql` and provides `--check` drift verification for CI/reviews.

5. **App-Shell-Only Service Worker Caching**
   - `frontend/public/sw.js` caches only static application shell files under the active `basePath` scope. Live fare API calls and Supabase queries/Realtime connections bypass the service worker completely, while offline edits to watched corridors queue safely in `localStorage` (`frontend/src/lib/offlineDrafts.ts`) with explicit conflict diffing on reconnect.
