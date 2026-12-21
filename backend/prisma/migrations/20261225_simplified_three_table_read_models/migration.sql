-- Simplified operational read models. The upstream sync job owns the data;
-- this migration only creates the durable single-source-of-truth tables and
-- the indexes required by live monitoring and reporting.

CREATE TABLE IF NOT EXISTS public.live_data (
  machine_key TEXT PRIMARY KEY,
  source_id INTEGER,
  weaver_id INTEGER,
  current_shift_key TEXT,
  article TEXT NOT NULL DEFAULT 'General',
  status VARCHAR(20) NOT NULL DEFAULT 'stopped',
  speed NUMERIC(14, 2) NOT NULL DEFAULT 0,
  efficiency NUMERIC(8, 2) NOT NULL DEFAULT 0,
  running_efficiency NUMERIC(8, 2) NOT NULL DEFAULT 0,
  weaver_efficiency NUMERIC(8, 2) NOT NULL DEFAULT 0,
  runningtime INTEGER NOT NULL DEFAULT 0,
  stopstime INTEGER NOT NULL DEFAULT 0,
  picks BIGINT NOT NULL DEFAULT 0,
  meters NUMERIC(14, 2) NOT NULL DEFAULT 0,
  stops INTEGER NOT NULL DEFAULT 0,
  warp INTEGER NOT NULL DEFAULT 0,
  filling INTEGER NOT NULL DEFAULT 0,
  other INTEGER NOT NULL DEFAULT 0,
  raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  snapshot_time TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.daily_shift_summary (
  snapshot_date DATE NOT NULL,
  logical_date DATE NOT NULL,
  machine_key TEXT NOT NULL,
  shift_key TEXT NOT NULL,
  weaver_id INTEGER,
  source_id INTEGER,
  snapshot_time TIMESTAMPTZ,
  article TEXT NOT NULL DEFAULT 'General',
  status VARCHAR(20) NOT NULL DEFAULT 'stopped',
  speed NUMERIC(14, 2) NOT NULL DEFAULT 0,
  efficiency NUMERIC(8, 2) NOT NULL DEFAULT 0,
  running_efficiency NUMERIC(8, 2) NOT NULL DEFAULT 0,
  weaver_efficiency NUMERIC(8, 2) NOT NULL DEFAULT 0,
  runningtime INTEGER NOT NULL DEFAULT 0,
  stopstime INTEGER NOT NULL DEFAULT 0,
  picks BIGINT NOT NULL DEFAULT 0,
  meters NUMERIC(14, 2) NOT NULL DEFAULT 0,
  stops INTEGER NOT NULL DEFAULT 0,
  warp INTEGER NOT NULL DEFAULT 0,
  warptime INTEGER NOT NULL DEFAULT 0,
  warpcmpx NUMERIC(14, 2) NOT NULL DEFAULT 0,
  filling INTEGER NOT NULL DEFAULT 0,
  fillingtime INTEGER NOT NULL DEFAULT 0,
  fillingcmpx NUMERIC(14, 2) NOT NULL DEFAULT 0,
  other INTEGER NOT NULL DEFAULT 0,
  othertime INTEGER NOT NULL DEFAULT 0,
  othercmpx NUMERIC(14, 2) NOT NULL DEFAULT 0,
  refreshed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (snapshot_date, logical_date, machine_key, shift_key, source_id)
);

CREATE TABLE IF NOT EXISTS public.weaver_assignments (
  id BIGSERIAL PRIMARY KEY,
  machine_key TEXT NOT NULL,
  shift_key TEXT NOT NULL,
  weaver_id INTEGER NOT NULL,
  effective_from TIMESTAMPTZ NOT NULL,
  effective_to TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  assigned_by INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_live_data_status ON public.live_data (status);
CREATE INDEX IF NOT EXISTS idx_live_data_shift ON public.live_data (current_shift_key);
CREATE INDEX IF NOT EXISTS idx_live_data_weaver ON public.live_data (weaver_id);
CREATE INDEX IF NOT EXISTS idx_live_data_updated_at ON public.live_data (updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_daily_shift_summary_date ON public.daily_shift_summary (logical_date, snapshot_date);
CREATE INDEX IF NOT EXISTS idx_daily_shift_summary_machine_shift ON public.daily_shift_summary (machine_key, shift_key, logical_date);
CREATE INDEX IF NOT EXISTS idx_daily_shift_summary_weaver ON public.daily_shift_summary (weaver_id, logical_date, shift_key);
CREATE INDEX IF NOT EXISTS idx_daily_shift_summary_article ON public.daily_shift_summary (article, logical_date);

CREATE INDEX IF NOT EXISTS idx_weaver_assignments_active ON public.weaver_assignments (machine_key, shift_key, is_active, effective_from DESC);
CREATE INDEX IF NOT EXISTS idx_weaver_assignments_weaver ON public.weaver_assignments (weaver_id, effective_from DESC);
CREATE INDEX IF NOT EXISTS idx_weaver_assignments_effective ON public.weaver_assignments (effective_from, effective_to);
