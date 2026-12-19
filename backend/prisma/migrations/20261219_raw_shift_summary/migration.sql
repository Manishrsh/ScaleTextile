CREATE TABLE IF NOT EXISTS public.raw_data_shift_refresh_queue (
  snapshot_date text PRIMARY KEY,
  enqueued_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.raw_data_shift_daily_summary (
  snapshot_date text NOT NULL,
  logical_date text NOT NULL,
  machine_key text NOT NULL,
  shift_key text NOT NULL,
  source_id integer NOT NULL,
  snapshot_time text NOT NULL DEFAULT '',
  item_index integer NOT NULL,
  shift_payload jsonb NOT NULL,
  refreshed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (snapshot_date, logical_date, machine_key, shift_key)
);

ALTER TABLE public.raw_data_shift_daily_summary
  ADD COLUMN IF NOT EXISTS logical_date text;

UPDATE public.raw_data_shift_daily_summary
SET logical_date = COALESCE(NULLIF(shift_payload ->> 'date', ''), snapshot_date)
WHERE logical_date IS NULL;

ALTER TABLE public.raw_data_shift_daily_summary
  ALTER COLUMN logical_date SET NOT NULL;

ALTER TABLE public.raw_data_shift_daily_summary
  DROP CONSTRAINT IF EXISTS raw_data_shift_daily_summary_pkey;

ALTER TABLE public.raw_data_shift_daily_summary
  ADD CONSTRAINT raw_data_shift_daily_summary_pkey
  PRIMARY KEY (snapshot_date, logical_date, machine_key, shift_key);

CREATE INDEX IF NOT EXISTS idx_raw_data_shift_daily_source
  ON public.raw_data_shift_daily_summary (snapshot_date, source_id DESC);

CREATE OR REPLACE FUNCTION public.raw_data_shift_array(value jsonb)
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

CREATE OR REPLACE FUNCTION public.raw_data_shift_code(payload jsonb, snapshot_time text, shift_settings jsonb)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  time_value text := COALESCE(NULLIF(payload ->> 'time', ''), NULLIF(snapshot_time, ''), '00:00:00');
  current_minutes integer;
  start_minutes integer;
  end_minutes integer;
  timing record;
  shift_value text;
BEGIN
  IF time_value <> '00:00:00' AND shift_settings IS NOT NULL
    AND time_value ~ '^[0-9]{1,2}:[0-9]{1,2}' THEN
    current_minutes := split_part(time_value, ':', 1)::integer * 60
      + split_part(time_value, ':', 2)::integer;

    FOR timing IN SELECT key, value FROM jsonb_each(shift_settings) ORDER BY key LOOP
      IF COALESCE(timing.value ->> 'start', '') !~ '^[0-9]{1,2}:[0-9]{1,2}'
        OR COALESCE(timing.value ->> 'end', '') !~ '^[0-9]{1,2}:[0-9]{1,2}' THEN
        CONTINUE;
      END IF;

      start_minutes := split_part(timing.value ->> 'start', ':', 1)::integer * 60
        + split_part(timing.value ->> 'start', ':', 2)::integer;
      end_minutes := split_part(timing.value ->> 'end', ':', 1)::integer * 60
        + split_part(timing.value ->> 'end', ':', 2)::integer;
      shift_value := upper(btrim(regexp_replace(COALESCE(timing.value ->> 'name', timing.key), 'shift[[:space:]]*', '', 'i')));

      IF (start_minutes < end_minutes AND current_minutes >= start_minutes AND current_minutes < end_minutes)
        OR (start_minutes >= end_minutes AND (current_minutes >= start_minutes OR current_minutes < end_minutes)) THEN
        RETURN shift_value;
      END IF;
    END LOOP;
  END IF;

  shift_value := upper(btrim(regexp_replace(COALESCE(payload ->> 'shift', ''), 'shift[[:space:]]*', '', 'i')));
  IF shift_value <> '' AND shift_value NOT IN ('UNDEFINED', 'NULL') THEN
    RETURN shift_value;
  END IF;

  RETURN '';
END;
$$;

CREATE OR REPLACE FUNCTION public.enqueue_raw_data_shift_refresh()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    INSERT INTO public.raw_data_shift_refresh_queue (snapshot_date)
    VALUES (COALESCE(OLD.date, ''))
    ON CONFLICT (snapshot_date) DO UPDATE SET enqueued_at = now();
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.date IS DISTINCT FROM NEW.date THEN
    INSERT INTO public.raw_data_shift_refresh_queue (snapshot_date)
    VALUES (COALESCE(OLD.date, ''))
    ON CONFLICT (snapshot_date) DO UPDATE SET enqueued_at = now();
  END IF;

  INSERT INTO public.raw_data_shift_refresh_queue (snapshot_date)
  VALUES (COALESCE(NEW.date, ''))
  ON CONFLICT (snapshot_date) DO UPDATE SET enqueued_at = now();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_raw_data_shift_refresh_queue ON public.raw_data;
CREATE TRIGGER trg_raw_data_shift_refresh_queue
AFTER INSERT OR UPDATE OF date, time, shifts OR DELETE
ON public.raw_data
FOR EACH ROW
EXECUTE FUNCTION public.enqueue_raw_data_shift_refresh();

CREATE OR REPLACE FUNCTION public.enqueue_all_raw_data_shift_refresh()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO public.raw_data_shift_refresh_queue (snapshot_date)
  SELECT DISTINCT COALESCE(date, '')
  FROM public.raw_data
  ON CONFLICT (snapshot_date) DO UPDATE SET enqueued_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_settings_shift_refresh_queue ON public.settings;
CREATE TRIGGER trg_settings_shift_refresh_queue
AFTER UPDATE OF shift_timings
ON public.settings
FOR EACH ROW
EXECUTE FUNCTION public.enqueue_all_raw_data_shift_refresh();

CREATE OR REPLACE FUNCTION public.refresh_raw_data_shift_daily_summary()
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  queued record;
  processed_dates integer := 0;
BEGIN
  IF NOT pg_try_advisory_xact_lock(934873, 1) THEN
    RETURN 0;
  END IF;

  FOR queued IN
    SELECT snapshot_date
    FROM public.raw_data_shift_refresh_queue
    ORDER BY snapshot_date
    FOR UPDATE SKIP LOCKED
  LOOP
    DELETE FROM public.raw_data_shift_daily_summary
    WHERE snapshot_date = queued.snapshot_date;

    WITH config AS (
      SELECT COALESCE(
        (SELECT settings.shift_timings FROM public.settings AS settings ORDER BY settings.id LIMIT 1),
        '{"shift_a":{"name":"Shift A","start":"06:00","end":"14:00"},"shift_b":{"name":"Shift B","start":"14:00","end":"22:00"},"shift_c":{"name":"Shift C","start":"22:00","end":"06:00"}}'::jsonb
      ) AS shift_timings
    ), expanded AS (
      SELECT
        source.id AS source_id,
        COALESCE(source.date, '') AS snapshot_date,
        COALESCE(
          NULLIF(btrim(element.value ->> 'date'), ''),
          NULLIF(btrim(source.date), ''),
          to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD')
        ) AS item_date,
        COALESCE(source.time, '') AS snapshot_time,
        config.shift_timings,
        element.ordinality::integer AS item_index,
        element.value AS shift_payload
      FROM public.raw_data AS source
      CROSS JOIN config
      CROSS JOIN LATERAL jsonb_array_elements(public.raw_data_shift_array(source.shifts))
        WITH ORDINALITY AS element(value, ordinality)
      WHERE COALESCE(source.date, '') = queued.snapshot_date
    ), keyed AS (
      SELECT
        source_id,
        snapshot_date,
        CASE
          WHEN length(regexp_replace(item_date, '-', '', 'g')) = 8 THEN
            substr(regexp_replace(item_date, '-', '', 'g'), 1, 4) || '-' ||
            substr(regexp_replace(item_date, '-', '', 'g'), 5, 2) || '-' ||
            substr(regexp_replace(item_date, '-', '', 'g'), 7, 2)
          ELSE item_date
        END AS logical_date,
        snapshot_time,
        item_index,
        shift_payload,
        CASE
          WHEN length(machine_value) < 2 THEN lpad(machine_value, 2, '0')
          ELSE machine_value
        END AS machine_key,
        public.raw_data_shift_code(shift_payload, snapshot_time, shift_timings) AS shift_key
      FROM expanded
      CROSS JOIN LATERAL (
        SELECT COALESCE(
          NULLIF(shift_payload ->> 'machine', ''),
          NULLIF(shift_payload ->> 'serial', ''),
          '01'
        ) AS machine_value
      ) AS machine
    )
    INSERT INTO public.raw_data_shift_daily_summary (
      snapshot_date,
      logical_date,
      machine_key,
      shift_key,
      source_id,
      snapshot_time,
      item_index,
      shift_payload,
      refreshed_at
    )
    SELECT DISTINCT ON (snapshot_date, logical_date, machine_key, shift_key)
      snapshot_date,
      logical_date,
      machine_key,
      shift_key,
      source_id,
      snapshot_time,
      item_index,
      shift_payload,
      now()
    FROM keyed
    ORDER BY snapshot_date, logical_date, machine_key, shift_key, source_id DESC, item_index ASC;

    DELETE FROM public.raw_data_shift_refresh_queue
    WHERE snapshot_date = queued.snapshot_date;

    processed_dates := processed_dates + 1;
  END LOOP;

  RETURN processed_dates;
END;
$$;

INSERT INTO public.raw_data_shift_refresh_queue (snapshot_date)
SELECT DISTINCT COALESCE(date, '')
FROM public.raw_data
ON CONFLICT (snapshot_date) DO NOTHING;

SELECT public.refresh_raw_data_shift_daily_summary();

DO $$
DECLARE
  existing_job record;
BEGIN
  FOR existing_job IN
    SELECT jobid
    FROM cron.job
    WHERE jobname = 'raw_data_shift_daily_summary_refresh'
  LOOP
    PERFORM cron.unschedule(existing_job.jobid);
  END LOOP;

  PERFORM cron.schedule(
    'raw_data_shift_daily_summary_refresh',
    '* * * * *',
    'SELECT public.refresh_raw_data_shift_daily_summary();'
  );
END;
$$;
