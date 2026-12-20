-- Materialized two-hour efficiency summaries used by weaver analytics and reports.
-- The source of truth remains loom_logs; this table is rebuilt idempotently by
-- the pg_cron job below.

CREATE TABLE IF NOT EXISTS public.weaver_efficiency_refresh_queue (
  factory_id integer NOT NULL,
  summary_date date NOT NULL,
  enqueued_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (factory_id, summary_date)
);

CREATE TABLE IF NOT EXISTS public.weaver_efficiency_summary (
  factory_id integer NOT NULL REFERENCES public.factories(id) ON DELETE CASCADE,
  weaver_id integer NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  loom_id integer NOT NULL REFERENCES public.looms(id) ON DELETE CASCADE,
  summary_date date NOT NULL,
  shift varchar(10) NOT NULL,
  interval_start timestamptz NOT NULL,
  interval_end timestamptz NOT NULL,
  efficiency_sum numeric(14, 2) NOT NULL DEFAULT 0,
  sample_count integer NOT NULL DEFAULT 0,
  average_efficiency numeric(5, 2) NOT NULL DEFAULT 0,
  total_picks bigint NOT NULL DEFAULT 0,
  total_stops integer NOT NULL DEFAULT 0,
  refreshed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (factory_id, weaver_id, loom_id, shift, interval_start)
);

CREATE INDEX IF NOT EXISTS idx_weaver_efficiency_factory_date
  ON public.weaver_efficiency_summary (factory_id, summary_date, shift);

CREATE INDEX IF NOT EXISTS idx_weaver_efficiency_weaver_interval
  ON public.weaver_efficiency_summary (factory_id, weaver_id, interval_start);

CREATE OR REPLACE FUNCTION public.enqueue_weaver_efficiency_refresh()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    INSERT INTO public.weaver_efficiency_refresh_queue (factory_id, summary_date)
    VALUES (OLD.factory_id, (OLD."timestamp" AT TIME ZONE 'UTC')::date)
    ON CONFLICT (factory_id, summary_date) DO UPDATE SET enqueued_at = now();
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' AND (
    OLD.factory_id IS DISTINCT FROM NEW.factory_id
    OR (OLD."timestamp" AT TIME ZONE 'UTC')::date IS DISTINCT FROM (NEW."timestamp" AT TIME ZONE 'UTC')::date
  ) THEN
    INSERT INTO public.weaver_efficiency_refresh_queue (factory_id, summary_date)
    VALUES (OLD.factory_id, (OLD."timestamp" AT TIME ZONE 'UTC')::date)
    ON CONFLICT (factory_id, summary_date) DO UPDATE SET enqueued_at = now();
  END IF;

  INSERT INTO public.weaver_efficiency_refresh_queue (factory_id, summary_date)
  VALUES (NEW.factory_id, (NEW."timestamp" AT TIME ZONE 'UTC')::date)
  ON CONFLICT (factory_id, summary_date) DO UPDATE SET enqueued_at = now();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enqueue_weaver_efficiency_refresh ON public.loom_logs;
CREATE TRIGGER trg_enqueue_weaver_efficiency_refresh
AFTER INSERT OR UPDATE OF factory_id, loom_id, "timestamp", shift, efficiency, picks, status OR DELETE
ON public.loom_logs
FOR EACH ROW
EXECUTE FUNCTION public.enqueue_weaver_efficiency_refresh();

-- Rebuild historical buckets if a loom is assigned to a different weaver.
CREATE OR REPLACE FUNCTION public.enqueue_weaver_efficiency_for_loom_assignment()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO public.weaver_efficiency_refresh_queue (factory_id, summary_date)
  SELECT log.factory_id, (log."timestamp" AT TIME ZONE 'UTC')::date
  FROM public.loom_logs AS log
  WHERE log.loom_id = NEW.id
  ON CONFLICT (factory_id, summary_date) DO UPDATE SET enqueued_at = now();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enqueue_weaver_efficiency_for_loom_assignment ON public.looms;
CREATE TRIGGER trg_enqueue_weaver_efficiency_for_loom_assignment
AFTER INSERT OR UPDATE OF assigned_weaver_id, factory_id
ON public.looms
FOR EACH ROW
EXECUTE FUNCTION public.enqueue_weaver_efficiency_for_loom_assignment();

CREATE OR REPLACE FUNCTION public.refresh_weaver_efficiency_summary()
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  queued record;
  processed_days integer := 0;
BEGIN
  -- Prevent two cron invocations from rebuilding the same summary concurrently.
  IF NOT pg_try_advisory_xact_lock(934873, 4) THEN
    RETURN 0;
  END IF;

  FOR queued IN
    SELECT factory_id, summary_date, enqueued_at
    FROM public.weaver_efficiency_refresh_queue
    ORDER BY summary_date, factory_id
    FOR UPDATE SKIP LOCKED
  LOOP
    DELETE FROM public.weaver_efficiency_summary
    WHERE factory_id = queued.factory_id
      AND summary_date = queued.summary_date;

    INSERT INTO public.weaver_efficiency_summary (
      factory_id,
      weaver_id,
      loom_id,
      summary_date,
      shift,
      interval_start,
      interval_end,
      efficiency_sum,
      sample_count,
      average_efficiency,
      total_picks,
      total_stops,
      refreshed_at
    )
    SELECT
      log.factory_id,
      loom.assigned_weaver_id,
      log.loom_id,
      (log."timestamp" AT TIME ZONE 'UTC')::date,
      COALESCE(log.shift, 'Unknown'),
      to_timestamp(floor(extract(epoch FROM log."timestamp") / 7200) * 7200),
      to_timestamp(floor(extract(epoch FROM log."timestamp") / 7200) * 7200) + interval '2 hours',
      COALESCE(SUM(log.efficiency) FILTER (WHERE log.efficiency > 0), 0),
      COUNT(*) FILTER (WHERE log.efficiency > 0)::integer,
      COALESCE(
        ROUND((SUM(log.efficiency) FILTER (WHERE log.efficiency > 0) /
          NULLIF(COUNT(*) FILTER (WHERE log.efficiency > 0), 0))::numeric, 2),
        0
      ),
      COALESCE(SUM(log.picks), 0),
      COUNT(*) FILTER (WHERE log.status = 'stopped')::integer,
      now()
    FROM public.loom_logs AS log
    JOIN public.looms AS loom
      ON loom.id = log.loom_id
     AND loom.factory_id = log.factory_id
    WHERE log.factory_id = queued.factory_id
      AND loom.assigned_weaver_id IS NOT NULL
      AND log."timestamp" >= (queued.summary_date::timestamp AT TIME ZONE 'UTC')
      AND log."timestamp" < ((queued.summary_date + 1)::timestamp AT TIME ZONE 'UTC')
    GROUP BY
      log.factory_id,
      loom.assigned_weaver_id,
      log.loom_id,
      (log."timestamp" AT TIME ZONE 'UTC')::date,
      COALESCE(log.shift, 'Unknown'),
      to_timestamp(floor(extract(epoch FROM log."timestamp") / 7200) * 7200);

    DELETE FROM public.weaver_efficiency_refresh_queue
    WHERE factory_id = queued.factory_id
      AND summary_date = queued.summary_date
      AND enqueued_at <= queued.enqueued_at;

    processed_days := processed_days + 1;
  END LOOP;

  RETURN processed_days;
END;
$$;

-- Backfill existing loom logs on first deployment.
INSERT INTO public.weaver_efficiency_refresh_queue (factory_id, summary_date)
SELECT DISTINCT factory_id, ("timestamp" AT TIME ZONE 'UTC')::date
FROM public.loom_logs
ON CONFLICT (factory_id, summary_date) DO NOTHING;

SELECT public.refresh_weaver_efficiency_summary();

DO $$
DECLARE
  existing_job record;
BEGIN
  FOR existing_job IN
    SELECT jobid
    FROM cron.job
    WHERE jobname = 'weaver_efficiency_summary_refresh'
  LOOP
    PERFORM cron.unschedule(existing_job.jobid);
  END LOOP;

  PERFORM cron.schedule(
    'weaver_efficiency_summary_refresh',
    '0 */2 * * *',
    'SELECT public.refresh_weaver_efficiency_summary();'
  );

  -- The earlier loom-only summary is also no longer needed every minute.
  FOR existing_job IN
    SELECT jobid
    FROM cron.job
    WHERE jobname = 'loom_daily_efficiency_summary_refresh'
  LOOP
    PERFORM cron.unschedule(existing_job.jobid);
  END LOOP;

  PERFORM cron.schedule(
    'loom_daily_efficiency_summary_refresh',
    '0 */2 * * *',
    'SELECT public.refresh_loom_daily_efficiency_summary();'
  );
END;
$$;
