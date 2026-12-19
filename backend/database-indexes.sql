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

-- Existing indexes already cover these access paths; do not recreate them:
--   idx_raw_data_date_time / idx_raw_data_date_time_unique
--   idx_looms_factory_group
--   unique_factory_loom
