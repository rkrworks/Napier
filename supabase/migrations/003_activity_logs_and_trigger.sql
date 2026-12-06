-- 003_activity_logs_and_trigger.sql
-- Immutable per-item activity history populated ONLY by database trigger reading auth.uid().

CREATE TABLE IF NOT EXISTS public.activity_logs (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id    uuid NOT NULL,
  actor_id   uuid NOT NULL,
  action     text NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
  changes    jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_item_created
  ON public.activity_logs (item_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_activity_logs_actor_created
  ON public.activity_logs (actor_id, created_at DESC);

ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "activity_logs_owner_select" ON public.activity_logs;
CREATE POLICY "activity_logs_owner_select"
  ON public.activity_logs
  FOR SELECT
  TO authenticated
  USING (auth.uid() = actor_id);

-- Clients may ONLY read their own activity logs; writes/updates/deletes are forbidden.
REVOKE ALL ON public.activity_logs FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.activity_logs FROM authenticated;
GRANT SELECT ON public.activity_logs TO authenticated;

CREATE OR REPLACE FUNCTION public.log_watched_route_activity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid;
  v_diff  jsonb := '{}'::jsonb;
BEGIN
  -- Always read actor from JWT auth.uid() when called from a client session.
  -- Fallback is restricted to trusted server roles (postgres / service_role).
  v_actor := auth.uid();
  IF v_actor IS NULL AND current_user IN ('postgres', 'service_role') THEN
    v_actor := COALESCE(NEW.user_id, OLD.user_id);
  END IF;
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Authenticated auth.uid() is required to log watched_routes activity';
  END IF;

  IF TG_OP = 'INSERT' THEN
    v_diff := jsonb_build_object(
      'origin', jsonb_build_object('from', NULL, 'to', NEW.origin),
      'destination', jsonb_build_object('from', NULL, 'to', NEW.destination),
      'departure_date', jsonb_build_object('from', NULL, 'to', NEW.departure_date),
      'target_price', jsonb_build_object('from', NULL, 'to', NEW.target_price),
      'notes', jsonb_build_object('from', NULL, 'to', NEW.notes),
      'alert_enabled', jsonb_build_object('from', NULL, 'to', NEW.alert_enabled)
    );
    INSERT INTO public.activity_logs (item_id, actor_id, action, changes)
    VALUES (NEW.id, v_actor, 'INSERT', v_diff);
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.origin IS DISTINCT FROM NEW.origin THEN
      v_diff := v_diff || jsonb_build_object('origin', jsonb_build_object('from', OLD.origin, 'to', NEW.origin));
    END IF;
    IF OLD.destination IS DISTINCT FROM NEW.destination THEN
      v_diff := v_diff || jsonb_build_object('destination', jsonb_build_object('from', OLD.destination, 'to', NEW.destination));
    END IF;
    IF OLD.departure_date IS DISTINCT FROM NEW.departure_date THEN
      v_diff := v_diff || jsonb_build_object('departure_date', jsonb_build_object('from', OLD.departure_date, 'to', NEW.departure_date));
    END IF;
    IF OLD.target_price IS DISTINCT FROM NEW.target_price THEN
      v_diff := v_diff || jsonb_build_object('target_price', jsonb_build_object('from', OLD.target_price, 'to', NEW.target_price));
    END IF;
    IF OLD.notes IS DISTINCT FROM NEW.notes THEN
      v_diff := v_diff || jsonb_build_object('notes', jsonb_build_object('from', OLD.notes, 'to', NEW.notes));
    END IF;
    IF OLD.alert_enabled IS DISTINCT FROM NEW.alert_enabled THEN
      v_diff := v_diff || jsonb_build_object('alert_enabled', jsonb_build_object('from', OLD.alert_enabled, 'to', NEW.alert_enabled));
    END IF;

    IF v_diff <> '{}'::jsonb THEN
      INSERT INTO public.activity_logs (item_id, actor_id, action, changes)
      VALUES (NEW.id, v_actor, 'UPDATE', v_diff);
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    v_diff := jsonb_build_object(
      'origin', jsonb_build_object('from', OLD.origin, 'to', NULL),
      'destination', jsonb_build_object('from', OLD.destination, 'to', NULL),
      'departure_date', jsonb_build_object('from', OLD.departure_date, 'to', NULL),
      'target_price', jsonb_build_object('from', OLD.target_price, 'to', NULL),
      'notes', jsonb_build_object('from', OLD.notes, 'to', NULL),
      'alert_enabled', jsonb_build_object('from', OLD.alert_enabled, 'to', NULL)
    );
    INSERT INTO public.activity_logs (item_id, actor_id, action, changes)
    VALUES (OLD.id, v_actor, 'DELETE', v_diff);
    RETURN OLD;
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_watched_routes_activity ON public.watched_routes;
CREATE TRIGGER trg_watched_routes_activity
  AFTER INSERT OR UPDATE OR DELETE ON public.watched_routes
  FOR EACH ROW
  EXECUTE FUNCTION public.log_watched_route_activity();
