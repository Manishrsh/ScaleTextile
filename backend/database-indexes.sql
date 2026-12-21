-- Loom Monitoring performance indexes.
-- Run these statements as a PostgreSQL user that owns the tables.
-- CONCURRENTLY keeps reads/writes available while each index is built.
-- Run each statement separately; CREATE INDEX CONCURRENTLY cannot run inside
-- a transaction block.

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_raw_data_date_id_desc
  ON raw_data (date, id DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_looms_factory_weaver
  ON looms (factory_id, assigned_weaver_id);

-- Refresh planner statistics after creating the indexes.
ANALYZE raw_data;
ANALYZE looms;

-- Simplified three-table read-model indexes used by Reports & Analytics.
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_live_data_status_updated
  ON public.live_data (status, updated_at DESC);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_live_data_shift_machine
  ON public.live_data (current_shift_key, machine_key);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_daily_shift_summary_date_machine_shift
  ON public.daily_shift_summary (logical_date, machine_key, shift_key);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_daily_shift_summary_weaver_date
  ON public.daily_shift_summary (weaver_id, logical_date, shift_key);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_daily_shift_summary_article_date
  ON public.daily_shift_summary (article, logical_date);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_weaver_assignments_machine_shift_active
  ON public.weaver_assignments (machine_key, shift_key, is_active, effective_from DESC);

ANALYZE public.live_data;
ANALYZE public.daily_shift_summary;
ANALYZE public.weaver_assignments;

-- Existing indexes already cover these access paths; do not recreate them:
--   idx_raw_data_date_time / idx_raw_data_date_time_unique (ingestion table)
--   idx_looms_factory_group
--   unique_factory_loom
