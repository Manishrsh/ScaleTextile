-- Normalize weaver identifier and effective-date columns to the types declared
-- in schema.prisma. Older databases created these columns as TEXT and DATE,
-- which breaks typed raw-query parameters with "operator does not exist:
-- text = bigint" errors.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'weaver_assignments'
      AND column_name = 'weaver_id' AND data_type <> 'integer'
  ) THEN
    ALTER TABLE public.weaver_assignments
      ALTER COLUMN weaver_id TYPE INTEGER USING NULLIF(btrim(weaver_id::text), '')::integer;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'weaver_assignments'
      AND column_name = 'assigned_by' AND data_type <> 'integer'
  ) THEN
    ALTER TABLE public.weaver_assignments
      ALTER COLUMN assigned_by TYPE INTEGER USING NULLIF(btrim(assigned_by::text), '')::integer;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'weaver_assignments'
      AND column_name = 'effective_from' AND data_type <> 'timestamp with time zone'
  ) THEN
    ALTER TABLE public.weaver_assignments
      ALTER COLUMN effective_from TYPE TIMESTAMPTZ USING (effective_from::timestamp AT TIME ZONE 'UTC');
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'weaver_assignments'
      AND column_name = 'effective_to' AND data_type <> 'timestamp with time zone'
  ) THEN
    ALTER TABLE public.weaver_assignments
      ALTER COLUMN effective_to TYPE TIMESTAMPTZ USING (effective_to::timestamp AT TIME ZONE 'UTC');
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'live_data'
      AND column_name = 'weaver_id' AND data_type <> 'integer'
  ) THEN
    ALTER TABLE public.live_data
      ALTER COLUMN weaver_id TYPE INTEGER USING NULLIF(btrim(weaver_id::text), '')::integer;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'daily_shift_summary'
      AND column_name = 'weaver_id' AND data_type <> 'integer'
  ) THEN
    ALTER TABLE public.daily_shift_summary
      ALTER COLUMN weaver_id TYPE INTEGER USING NULLIF(btrim(weaver_id::text), '')::integer;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_weaver_assignments_active ON public.weaver_assignments (machine_key, shift_key, is_active, effective_from DESC);
CREATE INDEX IF NOT EXISTS idx_weaver_assignments_effective ON public.weaver_assignments (effective_from, effective_to);
