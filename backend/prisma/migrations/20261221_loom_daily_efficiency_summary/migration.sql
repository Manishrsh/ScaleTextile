CREATE TABLE IF NOT EXISTS public.loom_daily_efficiency_refresh_queue (
  factory_id integer NOT NULL,
  summary_date date NOT NULL,
  enqueued_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (factory_id, summary_date)
);

CREATE TABLE IF NOT EXISTS public.loom_daily_efficiency_summary (
  factory_id integer NOT NULL,
  loom_id integer NOT NULL,
  summary_date date NOT NULL,
  efficiency_sum numeric NOT NULL,
  sample_count integer NOT NULL,
  refreshed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (factory_id, loom_id, summary_date)
);

CREATE INDEX IF NOT EXISTS idx_loom_daily_efficiency_factory_date
  ON public.loom_daily_efficiency_summary (factory_id, summary_date, loom_id);

CREATE OR REPLACE FUNCTION public.enqueue_loom_daily_efficiency_refresh()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    INSERT INTO public.loom_daily_efficiency_refresh_queue (factory_id, summary_date)
    VALUES (OLD.factory_id, (OLD."timestamp" AT TIME ZONE 'UTC')::date)
    ON CONFLICT (factory_id, summary_date) DO UPDATE SET enqueued_at = now();
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' AND (
    OLD.factory_id IS DISTINCT FROM NEW.factory_id
    OR (OLD."timestamp" AT TIME ZONE 'UTC')::date IS DISTINCT FROM (NEW."timestamp" AT TIME ZONE 'UTC')::date
  ) THEN
    INSERT INTO public.loom_daily_efficiency_refresh_queue (factory_id, summary_date)
    VALUES (OLD.factory_id, (OLD."timestamp" AT TIME ZONE 'UTC')::date)
    ON CONFLICT (factory_id, summary_date) DO UPDATE SET enqueued_at = now();
  END IF;

  INSERT INTO public.loom_daily_efficiency_refresh_queue (factory_id, summary_date)
  VALUES (NEW.factory_id, (NEW."timestamp" AT TIME ZONE 'UTC')::date)
  ON CONFLICT (factory_id, summary_date) DO UPDATE SET enqueued_at = now();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_loom_daily_efficiency_refresh_queue ON public.loom_logs;
CREATE TRIGGER trg_loom_daily_efficiency_refresh_queue
AFTER INSERT OR UPDATE OF factory_id, loom_id, "timestamp", efficiency OR DELETE
ON public.loom_logs
FOR EACH ROW
EXECUTE FUNCTION public.enqueue_loom_daily_efficiency_refresh();

CREATE OR REPLACE FUNCTION public.refresh_loom_daily_efficiency_summary()
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  queued record;
  processed_days integer := 0;
BEGIN
  IF NOT pg_try_advisory_xact_lock(934873, 3) THEN
    RETURN 0;
  END IF;

  FOR queued IN
    SELECT factory_id, summary_date
    FROM public.loom_daily_efficiency_refresh_queue
    ORDER BY summary_date, factory_id
    FOR UPDATE SKIP LOCKED
  LOOP
    DELETE FROM public.loom_daily_efficiency_summary
    WHERE factory_id = queued.factory_id
      AND summary_date = queued.summary_date;

    INSERT INTO public.loom_daily_efficiency_summary (
      factory_id,
      loom_id,
      summary_date,
      efficiency_sum,
      sample_count,
      refreshed_at
    )
    SELECT
      factory_id,
      loom_id,
      ("timestamp" AT TIME ZONE 'UTC')::date,
      SUM(efficiency),
      COUNT(*)::integer,
      now()
    FROM public.loom_logs
    WHERE factory_id = queued.factory_id
      AND "timestamp" >= (queued.summary_date::timestamp AT TIME ZONE 'UTC')
      AND "timestamp" < ((queued.summary_date + 1)::timestamp AT TIME ZONE 'UTC')
      AND efficiency > 0
    GROUP BY factory_id, loom_id, ("timestamp" AT TIME ZONE 'UTC')::date;

    DELETE FROM public.loom_daily_efficiency_refresh_queue
    WHERE factory_id = queued.factory_id
      AND summary_date = queued.summary_date;

    processed_days := processed_days + 1;
  END LOOP;

  RETURN processed_days;
END;
$$;

INSERT INTO public.loom_daily_efficiency_refresh_queue (factory_id, summary_date)
SELECT DISTINCT factory_id, ("timestamp" AT TIME ZONE 'UTC')::date
FROM public.loom_logs
ON CONFLICT (factory_id, summary_date) DO NOTHING;

SELECT public.refresh_loom_daily_efficiency_summary();

DO $$
DECLARE
  existing_job record;
BEGIN
  FOR existing_job IN
    SELECT jobid
    FROM cron.job
    WHERE jobname = 'loom_daily_efficiency_summary_refresh'
  LOOP
    PERFORM cron.unschedule(existing_job.jobid);
  END LOOP;

  PERFORM cron.schedule(
    'loom_daily_efficiency_summary_refresh',
    '* * * * *',
    'SELECT public.refresh_loom_daily_efficiency_summary();'
  );
END;
$$;
