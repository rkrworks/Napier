-- 002_watched_routes.sql
-- User-owned watched flight corridors and target price alerts (supports Supabase anonymous auth).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.watched_routes (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL DEFAULT auth.uid(),
  origin         text NOT NULL CHECK (origin ~ '^[A-Z]{3}$'),
  destination    text NOT NULL CHECK (destination ~ '^[A-Z]{3}$'),
  departure_date date NOT NULL,
  target_price   integer CHECK (target_price IS NULL OR target_price > 0),
  notes          text NOT NULL DEFAULT '',
  alert_enabled  boolean NOT NULL DEFAULT true,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT watched_routes_distinct_airports CHECK (origin <> destination)
);

CREATE INDEX IF NOT EXISTS idx_watched_routes_user_created
  ON public.watched_routes (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_watched_routes_corridor_date
  ON public.watched_routes (origin, destination, departure_date);

CREATE OR REPLACE FUNCTION public.handle_watched_routes_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_watched_routes_updated_at ON public.watched_routes;
CREATE TRIGGER trg_watched_routes_updated_at
  BEFORE UPDATE ON public.watched_routes
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_watched_routes_updated_at();

ALTER TABLE public.watched_routes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "watched_routes_owner_select" ON public.watched_routes;
CREATE POLICY "watched_routes_owner_select"
  ON public.watched_routes
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "watched_routes_owner_insert" ON public.watched_routes;
CREATE POLICY "watched_routes_owner_insert"
  ON public.watched_routes
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "watched_routes_owner_update" ON public.watched_routes;
CREATE POLICY "watched_routes_owner_update"
  ON public.watched_routes
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "watched_routes_owner_delete" ON public.watched_routes;
CREATE POLICY "watched_routes_owner_delete"
  ON public.watched_routes
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

REVOKE ALL ON public.watched_routes FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.watched_routes TO authenticated;
