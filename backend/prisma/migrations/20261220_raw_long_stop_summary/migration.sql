CREATE TABLE IF NOT EXISTS public.raw_data_long_stop_refresh_queue (
  snapshot_date text PRIMARY KEY,
  enqueued_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.raw_data_long_stop_event_summary (
  source_id integer NOT NULL,
  snapshot_date text NOT NULL,
  snapshot_time text NOT NULL DEFAULT '',
  event_index integer NOT NULL,
  event_payload jsonb NOT NULL,
  refreshed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source_id, event_index)
);

CREATE INDEX IF NOT EXISTS idx_raw_data_long_stop_summary_date_source
  ON public.raw_data_long_stop_event_summary (snapshot_date, source_id DESC);

CREATE OR REPLACE FUNCTION public.raw_data_long_stop_array(value jsonb)
RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  parsed jsonb := value;
  parse_depth integer := 0;
BEGIN
  WHILE jsonb_typeof(parsed) = 'string' AND parse_depth < 2 LOOP
    BEGIN
      parsed := (parsed #>> '{}')::jsonb;
    EXCEPTION WHEN others THEN
      RETURN '[]'::jsonb;
    END;
    parse_depth := parse_depth + 1;
  END LOOP;

  IF jsonb_typeof(parsed) = 'array' THEN
    RETURN parsed;
  END IF;

  RETURN '[]'::jsonb;
END;
$$;

CREATE OR REPLACE FUNCTION public.enqueue_raw_data_long_stop_refresh()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    INSERT INTO public.raw_data_long_stop_refresh_queue (snapshot_date)
    VALUES (COALESCE(OLD.date, ''))
    ON CONFLICT (snapshot_date) DO UPDATE SET enqueued_at = now();
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.date IS DISTINCT FROM NEW.date THEN
    INSERT INTO public.raw_data_long_stop_refresh_queue (snapshot_date)
    VALUES (COALESCE(OLD.date, ''))
    ON CONFLICT (snapshot_date) DO UPDATE SET enqueued_at = now();
  END IF;

  INSERT INTO public.raw_data_long_stop_refresh_queue (snapshot_date)
  VALUES (COALESCE(NEW.date, ''))
  ON CONFLICT (snapshot_date) DO UPDATE SET enqueued_at = now();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_raw_data_long_stop_refresh_queue ON public.raw_data;
CREATE TRIGGER trg_raw_data_long_stop_refresh_queue
AFTER INSERT OR UPDATE OF date, long_stops OR DELETE
ON public.raw_data
FOR EACH ROW
EXECUTE FUNCTION public.enqueue_raw_data_long_stop_refresh();

CREATE OR REPLACE FUNCTION public.refresh_raw_data_long_stop_event_summary()
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  queued record;
  processed_dates integer := 0;
BEGIN
  IF NOT pg_try_advisory_xact_lock(934873, 2) THEN
    RETURN 0;
  END IF;

  FOR queued IN
    SELECT snapshot_date
    FROM public.raw_data_long_stop_refresh_queue
    ORDER BY snapshot_date
    FOR UPDATE SKIP LOCKED
  LOOP
    DELETE FROM public.raw_data_long_stop_event_summary
    WHERE snapshot_date = queued.snapshot_date;

    INSERT INTO public.raw_data_long_stop_event_summary (
      source_id,
      snapshot_date,
      snapshot_time,
      event_index,
      event_payload,
      refreshed_at
    )
    SELECT
      source.id,
      COALESCE(source.date, ''),
      COALESCE(source.time, ''),
      event.ordinality::integer,
      event.value,
      now()
    FROM public.raw_data AS source
    CROSS JOIN LATERAL jsonb_array_elements(public.raw_data_long_stop_array(source.long_stops))
      WITH ORDINALITY AS event(value, ordinality)
    WHERE COALESCE(source.date, '') = queued.snapshot_date
    ON CONFLICT (source_id, event_index) DO UPDATE SET
      snapshot_date = EXCLUDED.snapshot_date,
      snapshot_time = EXCLUDED.snapshot_time,
      event_payload = EXCLUDED.event_payload,
      refreshed_at = EXCLUDED.refreshed_at;

    DELETE FROM public.raw_data_long_stop_refresh_queue
    WHERE snapshot_date = queued.snapshot_date;

    processed_dates := processed_dates + 1;
  END LOOP;

  RETURN processed_dates;
END;
$$;

INSERT INTO public.raw_data_long_stop_refresh_queue (snapshot_date)
SELECT DISTINCT COALESCE(date, '')
FROM public.raw_data
ON CONFLICT (snapshot_date) DO NOTHING;

SELECT public.refresh_raw_data_long_stop_event_summary();

DO $$
DECLARE
  existing_job record;
BEGIN
  FOR existing_job IN
    SELECT jobid
    FROM cron.job
    WHERE jobname = 'raw_data_long_stop_event_summary_refresh'
  LOOP
    PERFORM cron.unschedule(existing_job.jobid);
  END LOOP;

  PERFORM cron.schedule(
    'raw_data_long_stop_event_summary_refresh',
    '* * * * *',
    'SELECT public.refresh_raw_data_long_stop_event_summary();'
  );
END;
$$;
