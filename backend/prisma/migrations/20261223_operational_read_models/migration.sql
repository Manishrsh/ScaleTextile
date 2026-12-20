-- Operational read models for live loom monitoring and low-load reports.
-- raw_data remains the ingestion/archive source of truth. These tables are
-- extracted read models so APIs do not repeatedly parse large JSON documents.

CREATE OR REPLACE FUNCTION public.raw_data_number(value jsonb, key text)
RETURNS numeric
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  raw_value text := NULLIF(btrim(value ->> key), '');
BEGIN
  IF raw_value IS NULL OR raw_value !~ '^-?[0-9]+(\\.[0-9]+)?$' THEN
    RETURN 0;
  END IF;
  RETURN raw_value::numeric;
END;
$$;

CREATE OR REPLACE FUNCTION public.raw_data_machine_key(value jsonb)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  raw_value text := COALESCE(NULLIF(btrim(value ->> 'machine'), ''), NULLIF(btrim(value ->> 'serial'), ''), '01');
BEGIN
  IF raw_value ~ '^[0-9]+$' THEN
    RETURN lpad(raw_value, 2, '0');
  END IF;
  RETURN raw_value;
END;
$$;

CREATE OR REPLACE FUNCTION public.raw_data_machine_key(value jsonb)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  raw_value text := COALESCE(NULLIF(btrim(value ->> 'machine'), ''), NULLIF(btrim(value ->> 'serial'), ''), '01');
BEGIN
  IF raw_value ~ '^[0-9]+$' THEN
    RETURN lpad(raw_value, 2, '0');
  END IF;
  RETURN raw_value;
END;
$$;

CREATE TABLE IF NOT EXISTS public.raw_data_loom_current (
  machine_key text PRIMARY KEY,
  source_id integer NOT NULL,
  snapshot_date text NOT NULL DEFAULT '',
  snapshot_time text NOT NULL DEFAULT '',
  logical_date text NOT NULL DEFAULT '',
  shift_key text NOT NULL DEFAULT 'Unknown',
  nr text NOT NULL DEFAULT 'Current',
  shift_payload jsonb NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'stopped',
  speed integer NOT NULL DEFAULT 0,
  efficiency numeric(5, 2) NOT NULL DEFAULT 0,
  running_efficiency numeric(5, 2) NOT NULL DEFAULT 0,
  weaver_efficiency numeric(5, 2) NOT NULL DEFAULT 0,
  runningtime integer NOT NULL DEFAULT 0,
  stopstime integer NOT NULL DEFAULT 0,
  picks bigint NOT NULL DEFAULT 0,
  meters numeric(14, 2) NOT NULL DEFAULT 0,
  stops integer NOT NULL DEFAULT 0,
  warp integer NOT NULL DEFAULT 0,
  warptime integer NOT NULL DEFAULT 0,
  warpcmpx numeric(14, 2) NOT NULL DEFAULT 0,
  filling integer NOT NULL DEFAULT 0,
  fillingtime integer NOT NULL DEFAULT 0,
  fillingcmpx numeric(14, 2) NOT NULL DEFAULT 0,
  other integer NOT NULL DEFAULT 0,
  othertime integer NOT NULL DEFAULT 0,
  othercmpx numeric(14, 2) NOT NULL DEFAULT 0,
  article text NOT NULL DEFAULT 'General',
  source_updated_at timestamptz,
  refreshed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_raw_data_loom_current_source
  ON public.raw_data_loom_current (source_id DESC);

CREATE TABLE IF NOT EXISTS public.raw_data_order_snapshot (
  machine_key text PRIMARY KEY,
  source_id integer NOT NULL,
  snapshot_date text NOT NULL DEFAULT '',
  snapshot_time text NOT NULL DEFAULT '',
  order_payload jsonb NOT NULL,
  article text NOT NULL DEFAULT 'General',
  setclothlength numeric(14, 2) NOT NULL DEFAULT 0,
  actualclothlength numeric(14, 2) NOT NULL DEFAULT 0,
  setorderlength numeric(14, 2) NOT NULL DEFAULT 0,
  actualorderlength numeric(14, 2) NOT NULL DEFAULT 0,
  units text NOT NULL DEFAULT 'Meters',
  stopmode text,
  source_updated_at timestamptz,
  refreshed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_raw_data_order_snapshot_source
  ON public.raw_data_order_snapshot (source_id DESC);

CREATE TABLE IF NOT EXISTS public.raw_data_aircon_current (
  machine_key text PRIMARY KEY,
  source_id integer NOT NULL,
  snapshot_date text NOT NULL DEFAULT '',
  snapshot_time text NOT NULL DEFAULT '',
  aircon_payload jsonb NOT NULL,
  serial integer NOT NULL DEFAULT 0,
  average numeric(8, 2) NOT NULL DEFAULT 0,
  actual numeric(8, 2),
  article text NOT NULL DEFAULT 'General',
  warning text,
  source_updated_at timestamptz,
  refreshed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_raw_data_aircon_current_source
  ON public.raw_data_aircon_current (source_id DESC);

CREATE TABLE IF NOT EXISTS public.raw_data_aircon_reading (
  source_id integer NOT NULL,
  machine_key text NOT NULL,
  observed_at timestamptz NOT NULL,
  average numeric(8, 2) NOT NULL DEFAULT 0,
  actual numeric(8, 2),
  payload jsonb NOT NULL,
  refreshed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source_id, machine_key)
);

CREATE INDEX IF NOT EXISTS idx_raw_data_aircon_reading_observed
  ON public.raw_data_aircon_reading (observed_at DESC, machine_key);

CREATE TABLE IF NOT EXISTS public.raw_data_aircon_hourly_summary (
  summary_hour timestamptz NOT NULL,
  machine_key text NOT NULL,
  min_humidity numeric(8, 2) NOT NULL DEFAULT 0,
  max_humidity numeric(8, 2) NOT NULL DEFAULT 0,
  avg_humidity numeric(8, 2) NOT NULL DEFAULT 0,
  sample_count integer NOT NULL DEFAULT 0,
  refreshed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (summary_hour, machine_key)
);

CREATE INDEX IF NOT EXISTS idx_raw_data_aircon_hourly_range
  ON public.raw_data_aircon_hourly_summary (summary_hour DESC, machine_key);

CREATE TABLE IF NOT EXISTS public.raw_data_shift_performance_refresh_queue (
  snapshot_date text PRIMARY KEY,
  enqueued_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.raw_data_shift_performance_summary (
  snapshot_date text NOT NULL,
  logical_date text NOT NULL,
  machine_key text NOT NULL,
  shift_key text NOT NULL,
  source_id integer NOT NULL,
  snapshot_time text NOT NULL DEFAULT '',
  status varchar(20) NOT NULL DEFAULT 'stopped',
  speed integer NOT NULL DEFAULT 0,
  efficiency numeric(5, 2) NOT NULL DEFAULT 0,
  running_efficiency numeric(5, 2) NOT NULL DEFAULT 0,
  weaver_efficiency numeric(5, 2) NOT NULL DEFAULT 0,
  runningtime integer NOT NULL DEFAULT 0,
  stopstime integer NOT NULL DEFAULT 0,
  picks bigint NOT NULL DEFAULT 0,
  meters numeric(14, 2) NOT NULL DEFAULT 0,
  stops integer NOT NULL DEFAULT 0,
  warp integer NOT NULL DEFAULT 0,
  warptime integer NOT NULL DEFAULT 0,
  warpcmpx numeric(14, 2) NOT NULL DEFAULT 0,
  filling integer NOT NULL DEFAULT 0,
  fillingtime integer NOT NULL DEFAULT 0,
  fillingcmpx numeric(14, 2) NOT NULL DEFAULT 0,
  other integer NOT NULL DEFAULT 0,
  othertime integer NOT NULL DEFAULT 0,
  othercmpx numeric(14, 2) NOT NULL DEFAULT 0,
  article text NOT NULL DEFAULT 'General',
  refreshed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (snapshot_date, logical_date, machine_key, shift_key)
);

CREATE INDEX IF NOT EXISTS idx_raw_data_shift_performance_date
  ON public.raw_data_shift_performance_summary (logical_date, shift_key, machine_key);

CREATE INDEX IF NOT EXISTS idx_raw_data_shift_performance_source
  ON public.raw_data_shift_performance_summary (source_id DESC);

CREATE OR REPLACE FUNCTION public.raw_data_normalized_date(value text, fallback text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  raw_value text := NULLIF(btrim(COALESCE(value, fallback, '')), '');
  compact text;
BEGIN
  IF raw_value IS NULL THEN
    RETURN '';
  END IF;
  compact := regexp_replace(raw_value, '-', '', 'g');
  IF compact ~ '^[0-9]{8}$' THEN
    RETURN substr(compact, 1, 4) || '-' || substr(compact, 5, 2) || '-' || substr(compact, 7, 2);
  END IF;
  RETURN raw_value;
END;
$$;

CREATE OR REPLACE FUNCTION public.refresh_raw_data_live_read_models()
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  latest public.raw_data%ROWTYPE;
BEGIN
  SELECT * INTO latest
  FROM public.raw_data
  ORDER BY id DESC
  LIMIT 1;

  DELETE FROM public.raw_data_loom_current;
  DELETE FROM public.raw_data_order_snapshot;
  DELETE FROM public.raw_data_aircon_current;

  IF latest.id IS NULL THEN
    RETURN;
  END IF;

  WITH config AS (
    SELECT COALESCE(
      (SELECT settings.shift_timings FROM public.settings AS settings ORDER BY settings.id LIMIT 1),
      '{"shift_a":{"name":"Shift A","start":"06:00","end":"14:00"},"shift_b":{"name":"Shift B","start":"14:00","end":"22:00"},"shift_c":{"name":"Shift C","start":"22:00","end":"06:00"}}'::jsonb
    ) AS shift_timings
  ), expanded AS (
    SELECT
      element.ordinality::integer AS item_index,
      element.value AS payload,
      public.raw_data_machine_key(element.value) AS machine_key,
      public.raw_data_shift_code(element.value, COALESCE(latest.time, ''), config.shift_timings) AS shift_key
    FROM config
    CROSS JOIN LATERAL jsonb_array_elements(public.raw_data_shift_array(latest.shifts))
      WITH ORDINALITY AS element(value, ordinality)
  ), keyed AS (
    SELECT DISTINCT ON (machine_key)
      machine_key,
      payload,
      item_index,
      COALESCE(NULLIF(shift_key, ''), 'Unknown') AS shift_key
    FROM expanded
    ORDER BY machine_key, CASE WHEN COALESCE(payload ->> 'nr', 'Current') = 'Current' THEN 0 ELSE 1 END, item_index
  )
  INSERT INTO public.raw_data_loom_current (
    machine_key, source_id, snapshot_date, snapshot_time, logical_date, shift_key, nr,
    shift_payload, status, speed, efficiency, running_efficiency, weaver_efficiency,
    runningtime, stopstime, picks, meters, stops, warp, warptime, warpcmpx, filling,
    fillingtime, fillingcmpx, other, othertime, othercmpx, article, source_updated_at, refreshed_at
  )
  SELECT
    keyed.machine_key,
    latest.id,
    COALESCE(latest.date, ''),
    COALESCE(latest.time, ''),
    public.raw_data_normalized_date(keyed.payload ->> 'date', latest.date),
    keyed.shift_key,
    COALESCE(NULLIF(keyed.payload ->> 'nr', ''), 'Current'),
    keyed.payload,
    CASE
      WHEN public.raw_data_number(keyed.payload, 'speed') > 0
        OR (public.raw_data_number(keyed.payload, 'runningtime') > 0
          AND COALESCE(NULLIF(public.raw_data_number(keyed.payload, 'efficiency'), 0),
            NULLIF(public.raw_data_number(keyed.payload, 'running_efficiency'), 0),
            public.raw_data_number(keyed.payload, 'weavereff')) > 30)
      THEN 'running' ELSE 'stopped'
    END,
    public.raw_data_number(keyed.payload, 'speed')::integer,
    COALESCE(NULLIF(public.raw_data_number(keyed.payload, 'efficiency'), 0),
      NULLIF(public.raw_data_number(keyed.payload, 'running_efficiency'), 0),
      public.raw_data_number(keyed.payload, 'weavereff')),
    COALESCE(NULLIF(public.raw_data_number(keyed.payload, 'running_efficiency'), 0),
      NULLIF(public.raw_data_number(keyed.payload, 'efficiency'), 0),
      public.raw_data_number(keyed.payload, 'weavereff')),
    COALESCE(NULLIF(public.raw_data_number(keyed.payload, 'weavereff'), 0),
      NULLIF(public.raw_data_number(keyed.payload, 'efficiency'), 0),
      public.raw_data_number(keyed.payload, 'running_efficiency')),
    public.raw_data_number(keyed.payload, 'runningtime')::integer,
    public.raw_data_number(keyed.payload, 'stopstime')::integer,
    public.raw_data_number(keyed.payload, 'picks')::bigint,
    COALESCE(NULLIF(public.raw_data_number(keyed.payload, '_length'), 0), public.raw_data_number(keyed.payload, 'length')),
    COALESCE(NULLIF(public.raw_data_number(keyed.payload, 'stops'), 0),
      public.raw_data_number(keyed.payload, 'warp') + public.raw_data_number(keyed.payload, 'filling') + public.raw_data_number(keyed.payload, 'other'))::integer,
    public.raw_data_number(keyed.payload, 'warp')::integer,
    public.raw_data_number(keyed.payload, 'warptime')::integer,
    public.raw_data_number(keyed.payload, 'warpcmpx'),
    public.raw_data_number(keyed.payload, 'filling')::integer,
    public.raw_data_number(keyed.payload, 'fillingtime')::integer,
    public.raw_data_number(keyed.payload, 'fillingcmpx'),
    public.raw_data_number(keyed.payload, 'other')::integer,
    public.raw_data_number(keyed.payload, 'othertime')::integer,
    public.raw_data_number(keyed.payload, 'othercmpx'),
    COALESCE(NULLIF(btrim(keyed.payload ->> 'article'), ''), 'General'),
    COALESCE(latest.updated_at, latest.created_at, now()),
    now()
  FROM keyed;

  WITH expanded AS (
    SELECT
      element.value AS payload,
      public.raw_data_machine_key(element.value) AS machine_key
    FROM jsonb_array_elements(public.raw_data_shift_array(latest.order_data))
      WITH ORDINALITY AS element(value, ordinality)
  ), keyed AS (
    SELECT DISTINCT ON (machine_key) machine_key, payload
    FROM expanded
    ORDER BY machine_key
  )
  INSERT INTO public.raw_data_order_snapshot (
    machine_key, source_id, snapshot_date, snapshot_time, order_payload, article,
    setclothlength, actualclothlength, setorderlength, actualorderlength, units, stopmode,
    source_updated_at, refreshed_at
  )
  SELECT
    machine_key,
    latest.id,
    COALESCE(latest.date, ''),
    COALESCE(latest.time, ''),
    payload,
    COALESCE(NULLIF(btrim(payload ->> 'article'), ''), 'General'),
    public.raw_data_number(payload, 'setclothlength'),
    public.raw_data_number(payload, 'actualclothlength'),
    public.raw_data_number(payload, 'setorderlength'),
    public.raw_data_number(payload, 'actualorderlength'),
    COALESCE(NULLIF(payload ->> 'units', ''), 'Meters'),
    NULLIF(payload ->> 'stopmode', ''),
    COALESCE(latest.updated_at, latest.created_at, now()),
    now()
  FROM keyed;

  WITH expanded AS (
    SELECT
      element.value AS payload,
      public.raw_data_machine_key(element.value) AS machine_key
    FROM jsonb_array_elements(public.raw_data_shift_array(latest.aircon))
      WITH ORDINALITY AS element(value, ordinality)
  ), keyed AS (
    SELECT DISTINCT ON (machine_key) machine_key, payload
    FROM expanded
    ORDER BY machine_key
  )
  INSERT INTO public.raw_data_aircon_current (
    machine_key, source_id, snapshot_date, snapshot_time, aircon_payload, serial,
    average, actual, article, warning, source_updated_at, refreshed_at
  )
  SELECT
    machine_key,
    latest.id,
    COALESCE(latest.date, ''),
    COALESCE(latest.time, ''),
    payload,
    public.raw_data_number(payload, 'serial')::integer,
    public.raw_data_number(payload, 'average'),
    CASE WHEN (payload ->> 'actual') ~ '^-?[0-9]+(\\.[0-9]+)?$' THEN (payload ->> 'actual')::numeric ELSE NULL END,
    COALESCE(NULLIF(btrim(payload ->> 'article'), ''), 'General'),
    NULLIF(payload ->> 'warning', ''),
    COALESCE(latest.updated_at, latest.created_at, now()),
    now()
  FROM keyed;

  INSERT INTO public.raw_data_aircon_reading (
    source_id, machine_key, observed_at, average, actual, payload, refreshed_at
  )
  SELECT
    latest.id,
    machine_key,
    COALESCE(latest.created_at, now()),
    public.raw_data_number(payload, 'average'),
    CASE WHEN (payload ->> 'actual') ~ '^-?[0-9]+(\\.[0-9]+)?$' THEN (payload ->> 'actual')::numeric ELSE NULL END,
    payload,
    now()
  FROM (
    SELECT DISTINCT ON (public.raw_data_machine_key(element.value))
      public.raw_data_machine_key(element.value) AS machine_key,
      element.value AS payload
    FROM jsonb_array_elements(public.raw_data_shift_array(latest.aircon))
      WITH ORDINALITY AS element(value, ordinality)
    ORDER BY public.raw_data_machine_key(element.value)
  ) AS aircon
  ON CONFLICT (source_id, machine_key) DO UPDATE SET
    observed_at = EXCLUDED.observed_at,
    average = EXCLUDED.average,
    actual = EXCLUDED.actual,
    payload = EXCLUDED.payload,
    refreshed_at = EXCLUDED.refreshed_at;
END;
$$;

CREATE OR REPLACE FUNCTION public.refresh_raw_data_live_read_models_trigger()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.raw_data_aircon_reading WHERE source_id = OLD.id;
    PERFORM public.refresh_raw_data_live_read_models();
    RETURN OLD;
  END IF;

  PERFORM public.refresh_raw_data_live_read_models();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_raw_data_live_read_models ON public.raw_data;
CREATE TRIGGER trg_raw_data_live_read_models
AFTER INSERT OR UPDATE OF date, time, shifts, aircon, order_data OR DELETE
ON public.raw_data
FOR EACH ROW
EXECUTE FUNCTION public.refresh_raw_data_live_read_models_trigger();

CREATE OR REPLACE FUNCTION public.enqueue_raw_data_shift_performance_refresh()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    INSERT INTO public.raw_data_shift_performance_refresh_queue (snapshot_date)
    VALUES (COALESCE(OLD.date, ''))
    ON CONFLICT (snapshot_date) DO UPDATE SET enqueued_at = now();
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.date IS DISTINCT FROM NEW.date THEN
    INSERT INTO public.raw_data_shift_performance_refresh_queue (snapshot_date)
    VALUES (COALESCE(OLD.date, ''))
    ON CONFLICT (snapshot_date) DO UPDATE SET enqueued_at = now();
  END IF;

  INSERT INTO public.raw_data_shift_performance_refresh_queue (snapshot_date)
  VALUES (COALESCE(NEW.date, ''))
  ON CONFLICT (snapshot_date) DO UPDATE SET enqueued_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_raw_data_shift_performance_refresh ON public.raw_data;
CREATE TRIGGER trg_raw_data_shift_performance_refresh
AFTER INSERT OR UPDATE OF date, time, shifts OR DELETE
ON public.raw_data
FOR EACH ROW
EXECUTE FUNCTION public.enqueue_raw_data_shift_performance_refresh();

CREATE OR REPLACE FUNCTION public.refresh_raw_data_shift_performance_summary()
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  queued record;
  processed_dates integer := 0;
BEGIN
  IF NOT pg_try_advisory_xact_lock(934873, 6) THEN
    RETURN 0;
  END IF;

  -- Ensure the existing JSON summary is current before extracting numeric columns.
  PERFORM public.refresh_raw_data_shift_daily_summary();

  FOR queued IN
    SELECT snapshot_date, enqueued_at
    FROM public.raw_data_shift_performance_refresh_queue
    ORDER BY snapshot_date
    FOR UPDATE SKIP LOCKED
  LOOP
    DELETE FROM public.raw_data_shift_performance_summary
    WHERE snapshot_date = queued.snapshot_date;

    INSERT INTO public.raw_data_shift_performance_summary (
      snapshot_date, logical_date, machine_key, shift_key, source_id, snapshot_time,
      status, speed, efficiency, running_efficiency, weaver_efficiency, runningtime,
      stopstime, picks, meters, stops, warp, warptime, warpcmpx, filling, fillingtime,
      fillingcmpx, other, othertime, othercmpx, article, refreshed_at
    )
    SELECT
      summary.snapshot_date,
      summary.logical_date,
      summary.machine_key,
      COALESCE(NULLIF(summary.shift_key, ''), 'Unknown'),
      summary.source_id,
      summary.snapshot_time,
      CASE
        WHEN public.raw_data_number(summary.shift_payload, 'speed') > 0
          OR (public.raw_data_number(summary.shift_payload, 'runningtime') > 0
            AND COALESCE(NULLIF(public.raw_data_number(summary.shift_payload, 'efficiency'), 0),
              NULLIF(public.raw_data_number(summary.shift_payload, 'running_efficiency'), 0),
              public.raw_data_number(summary.shift_payload, 'weavereff')) > 30)
        THEN 'running' ELSE 'stopped'
      END,
      public.raw_data_number(summary.shift_payload, 'speed')::integer,
      COALESCE(NULLIF(public.raw_data_number(summary.shift_payload, 'efficiency'), 0),
        NULLIF(public.raw_data_number(summary.shift_payload, 'running_efficiency'), 0),
        public.raw_data_number(summary.shift_payload, 'weavereff')),
      COALESCE(NULLIF(public.raw_data_number(summary.shift_payload, 'running_efficiency'), 0),
        NULLIF(public.raw_data_number(summary.shift_payload, 'efficiency'), 0),
        public.raw_data_number(summary.shift_payload, 'weavereff')),
      COALESCE(NULLIF(public.raw_data_number(summary.shift_payload, 'weavereff'), 0),
        NULLIF(public.raw_data_number(summary.shift_payload, 'efficiency'), 0),
        public.raw_data_number(summary.shift_payload, 'running_efficiency')),
      public.raw_data_number(summary.shift_payload, 'runningtime')::integer,
      public.raw_data_number(summary.shift_payload, 'stopstime')::integer,
      public.raw_data_number(summary.shift_payload, 'picks')::bigint,
      COALESCE(NULLIF(public.raw_data_number(summary.shift_payload, '_length'), 0), public.raw_data_number(summary.shift_payload, 'length')),
      COALESCE(NULLIF(public.raw_data_number(summary.shift_payload, 'stops'), 0),
        public.raw_data_number(summary.shift_payload, 'warp') + public.raw_data_number(summary.shift_payload, 'filling') + public.raw_data_number(summary.shift_payload, 'other'))::integer,
      public.raw_data_number(summary.shift_payload, 'warp')::integer,
      public.raw_data_number(summary.shift_payload, 'warptime')::integer,
      public.raw_data_number(summary.shift_payload, 'warpcmpx'),
      public.raw_data_number(summary.shift_payload, 'filling')::integer,
      public.raw_data_number(summary.shift_payload, 'fillingtime')::integer,
      public.raw_data_number(summary.shift_payload, 'fillingcmpx'),
      public.raw_data_number(summary.shift_payload, 'other')::integer,
      public.raw_data_number(summary.shift_payload, 'othertime')::integer,
      public.raw_data_number(summary.shift_payload, 'othercmpx'),
      COALESCE(NULLIF(btrim(summary.shift_payload ->> 'article'), ''), 'General'),
      now()
    FROM public.raw_data_shift_daily_summary AS summary
    WHERE summary.snapshot_date = queued.snapshot_date;

    DELETE FROM public.raw_data_shift_performance_refresh_queue
    WHERE snapshot_date = queued.snapshot_date
      AND enqueued_at <= queued.enqueued_at;

    processed_dates := processed_dates + 1;
  END LOOP;

  RETURN processed_dates;
END;
$$;

CREATE OR REPLACE FUNCTION public.refresh_raw_data_aircon_hourly_summary()
RETURNS integer
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT pg_try_advisory_xact_lock(934873, 7) THEN
    RETURN 0;
  END IF;

  DELETE FROM public.raw_data_aircon_hourly_summary
  WHERE summary_hour < date_trunc('hour', now() - interval '7 days');

  INSERT INTO public.raw_data_aircon_hourly_summary (
    summary_hour, machine_key, min_humidity, max_humidity, avg_humidity, sample_count, refreshed_at
  )
  SELECT
    date_trunc('hour', observed_at),
    machine_key,
    MIN(average),
    MAX(average),
    AVG(average),
    COUNT(*)::integer,
    now()
  FROM public.raw_data_aircon_reading
  WHERE observed_at >= now() - interval '7 days'
  GROUP BY date_trunc('hour', observed_at), machine_key
  ON CONFLICT (summary_hour, machine_key) DO UPDATE SET
    min_humidity = EXCLUDED.min_humidity,
    max_humidity = EXCLUDED.max_humidity,
    avg_humidity = EXCLUDED.avg_humidity,
    sample_count = EXCLUDED.sample_count,
    refreshed_at = EXCLUDED.refreshed_at;

  RETURN 1;
END;
$$;

-- Backfill extracted live and historical read models.
SELECT public.refresh_raw_data_live_read_models();

INSERT INTO public.raw_data_aircon_reading (
  source_id, machine_key, observed_at, average, actual, payload, refreshed_at
)
SELECT
  source.id,
  public.raw_data_machine_key(element.value),
  COALESCE(source.created_at, now()),
  public.raw_data_number(element.value, 'average'),
  CASE WHEN (element.value ->> 'actual') ~ '^-?[0-9]+(\\.[0-9]+)?$' THEN (element.value ->> 'actual')::numeric ELSE NULL END,
  element.value,
  now()
FROM public.raw_data AS source
CROSS JOIN LATERAL jsonb_array_elements(public.raw_data_shift_array(source.aircon))
  WITH ORDINALITY AS element(value, ordinality)
ON CONFLICT (source_id, machine_key) DO UPDATE SET
  observed_at = EXCLUDED.observed_at,
  average = EXCLUDED.average,
  actual = EXCLUDED.actual,
  payload = EXCLUDED.payload,
  refreshed_at = EXCLUDED.refreshed_at;

INSERT INTO public.raw_data_shift_performance_refresh_queue (snapshot_date)
SELECT DISTINCT COALESCE(date, '')
FROM public.raw_data
ON CONFLICT (snapshot_date) DO NOTHING;

SELECT public.refresh_raw_data_shift_performance_summary();
SELECT public.refresh_raw_data_aircon_hourly_summary();

DO $$
DECLARE
  existing_job record;
BEGIN
  FOR existing_job IN
    SELECT jobid
    FROM cron.job
    WHERE jobname IN (
      'raw_data_shift_daily_summary_refresh',
      'raw_data_shift_performance_summary_refresh',
      'raw_data_aircon_hourly_summary_refresh'
    )
  LOOP
    PERFORM cron.unschedule(existing_job.jobid);
  END LOOP;

  -- Live read models are trigger-maintained. Historical summaries are rebuilt
  -- only twice per hour boundary, not on every API request.
  PERFORM cron.schedule(
    'raw_data_shift_daily_summary_refresh',
    '0 */2 * * *',
    'SELECT public.refresh_raw_data_shift_daily_summary();'
  );

  PERFORM cron.schedule(
    'raw_data_shift_performance_summary_refresh',
    '0 */2 * * *',
    'SELECT public.refresh_raw_data_shift_performance_summary();'
  );

  PERFORM cron.schedule(
    'raw_data_aircon_hourly_summary_refresh',
    '*/15 * * * *',
    'SELECT public.refresh_raw_data_aircon_hourly_summary();'
  );
END;
$$;
