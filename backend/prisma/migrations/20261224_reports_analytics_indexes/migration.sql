-- Supporting indexes for the summary-backed Reports & Analytics API.
CREATE INDEX IF NOT EXISTS idx_raw_data_shift_daily_logical_machine_shift
  ON public.raw_data_shift_daily_summary (logical_date, machine_key, shift_key, source_id DESC);

CREATE INDEX IF NOT EXISTS idx_raw_data_long_stop_summary_date_event
  ON public.raw_data_long_stop_event_summary (snapshot_date, source_id DESC, event_index);

CREATE INDEX IF NOT EXISTS idx_raw_data_aircon_reading_range_machine
  ON public.raw_data_aircon_reading (observed_at DESC, machine_key, source_id DESC);

ANALYZE public.raw_data_shift_daily_summary;
ANALYZE public.raw_data_long_stop_event_summary;
ANALYZE public.raw_data_aircon_hourly_summary;
ANALYZE public.raw_data_aircon_reading;
