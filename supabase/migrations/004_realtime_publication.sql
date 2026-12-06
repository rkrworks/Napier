-- 004_realtime_publication.sql
-- Enable Supabase Realtime replication for watched_routes and activity_logs.

ALTER TABLE public.watched_routes REPLICA IDENTITY FULL;
ALTER TABLE public.activity_logs REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'watched_routes'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.watched_routes;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'activity_logs'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.activity_logs;
    END IF;
  END IF;
END;
$$;
