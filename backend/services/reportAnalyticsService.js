const { prisma } = require('../db');
const readModels = require('./simplifiedReadModelService');

const isISODate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));

async function getDailySummaryRows(filters = {}) {
  return readModels.getSummaryRows(filters);
}

async function getWeaverPerformanceRows({ date, startDate, endDate, shift = 'all', weaverId } = {}) {
  const selectedDate = readModels.normalizeDate(date);
  const start = readModels.normalizeDate(startDate) || selectedDate || '1970-01-01';
  const end = readModels.normalizeDate(endDate) || selectedDate || '2999-12-31';
  const selectedShift = readModels.normalizeShift(shift);
  return prisma.$queryRaw`
    SELECT logical_date::text AS date, shift_key AS shift, weaver_id,
      SUM(picks)::float8 AS total_picks, SUM(meters)::float8 AS total_meters,
      AVG(efficiency)::float8 AS avg_efficiency,
      AVG(running_efficiency)::float8 AS avg_running_efficiency,
      AVG(weaver_efficiency)::float8 AS avg_weaver_efficiency,
      SUM(runningtime)::float8 AS runningtime, SUM(stopstime)::float8 AS stopstime,
      SUM(stops)::float8 AS total_stops, SUM(warp)::float8 AS warp_stops,
      SUM(filling)::float8 AS filling_stops, SUM(other)::float8 AS other_stops,
      COUNT(DISTINCT machine_key)::integer AS machine_count
    FROM public.daily_shift_summary
    WHERE logical_date BETWEEN ${start}::date AND ${end}::date
      AND (${selectedShift == null} OR shift_key = ${selectedShift})
      AND (${weaverId == null} OR weaver_id = ${Number(weaverId)})
    GROUP BY logical_date, shift_key, weaver_id
    ORDER BY logical_date DESC, weaver_id, shift_key
  `;
}

async function getLongStopSummaryRows(filters = {}) {
  const rows = await readModels.getSummaryRows(filters);
  return rows.filter((row) => row.stops > 0 || row.stopstime > 0).map((row) => ({
    _id: `summary-${row.date}-${row.shift}-${row.machine}`,
    serial: row.serial,
    machine: row.machine,
    loom_number: row.loom_number,
    date: row.date,
    shift: row.shift,
    start_time: row.time,
    end_time: '',
    duration_minutes: Math.round(row.stopstime / 60 * 10) / 10,
    reason: row.warp > 0 ? 'Warp' : row.filling > 0 ? 'Filling' : 'Other',
    stops: row.stops,
    warp: row.warp,
    filling: row.filling,
    other: row.other,
    source_id: row.source_id,
    refreshed_at: row.refreshed_at,
  }));
}

async function getDashboardPowerSummary(factoryId, days = 30) {
  if (factoryId == null) return { powerData: [], totalFactorykWh: 0, loomkWh: 0, compressorkWh: 0 };
  const safeDays = Math.min(Math.max(Number(days) || 30, 1), 365);
  const rows = await prisma.$queryRaw`
    SELECT TO_CHAR(DATE_TRUNC('day', "timestamp" AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS date,
      COALESCE(SUM(total_kwh), 0)::float8 AS total_kwh,
      COALESCE(SUM(total_kwh) FILTER (WHERE loom_id IS NOT NULL), 0)::float8 AS loom_kwh,
      COALESCE(SUM(total_kwh) FILTER (WHERE compressor_id IS NOT NULL), 0)::float8 AS compressor_kwh
    FROM power_logs
    WHERE factory_id = ${Number(factoryId)}
      AND "timestamp" >= NOW() - (${safeDays} * INTERVAL '1 day')
    GROUP BY 1
    ORDER BY 1
  `;
  const powerData = rows.map((row) => ({
    date: row.date,
    kWh: Number(row.total_kwh) || 0,
  }));
  return {
    powerData,
    totalFactorykWh: powerData.reduce((sum, row) => sum + row.kWh, 0),
    loomkWh: rows.reduce((sum, row) => sum + (Number(row.loom_kwh) || 0), 0),
    compressorkWh: rows.reduce((sum, row) => sum + (Number(row.compressor_kwh) || 0), 0),
  };
}

async function getHourlyEfficiencyRows(factoryId, date = new Date().toISOString().slice(0, 10)) {
  const selectedDate = readModels.normalizeDate(date);
  if (factoryId == null || !selectedDate) return [];
  const rows = await prisma.$queryRaw`
    SELECT EXTRACT(HOUR FROM loom_logs.timestamp AT TIME ZONE 'UTC')::integer AS hour,
      AVG(loom_logs.efficiency)::float8 AS efficiency
    FROM loom_logs
    JOIN looms ON looms.id = loom_logs.loom_id
    WHERE looms.factory_id = ${Number(factoryId)}
      AND loom_logs.timestamp >= ${selectedDate}::date
      AND loom_logs.timestamp < (${selectedDate}::date + INTERVAL '1 day')
      AND loom_logs.efficiency IS NOT NULL
    GROUP BY 1
    ORDER BY 1
  `;
  return rows.map((row) => ({
    hour: `${String(Number(row.hour)).padStart(2, '0')}:00`,
    efficiency: Number(row.efficiency) || 0,
  }));
}

async function getAirconTrendCorrelation() {
  // There is no environment/aircon table in the three-table architecture.
  return [];
}

async function getFreshness() {
  return readModels.getFreshness();
}

// The legacy endpoint name is retained for clients, but its export payload is
// now sourced from daily_shift_summary. `aircon_readings` stays present as an
// empty compatibility collection because it has no source in the new schema.
async function getRawLogPage({ startDate, endDate, page = 1, limit = 100, source = 'raw' } = {}) {
  const start = String(startDate || '');
  const end = String(endDate || '');
  if (!isISODate(start) || !isISODate(end) || start > end) {
    const error = new Error('start_date and end_date must be valid ISO dates and start_date must not be after end_date');
    error.status = 400;
    throw error;
  }
  const safePage = Number.isInteger(Number(page)) && Number(page) > 0 ? Number(page) : 1;
  const safeLimit = Number.isInteger(Number(limit)) ? Math.min(Math.max(Number(limit), 1), 500) : 100;
  const rows = await readModels.getSummaryRows({ startDate: start, endDate: end });
  const offset = (safePage - 1) * safeLimit;
  return {
    raw: { rows: rows.slice(offset, offset + safeLimit), total: rows.length },
    aircon: { rows: [], total: 0 },
    page: safePage,
    limit: safeLimit,
    source: source === 'all' ? 'all' : 'daily_shift_summary',
    start_date: start,
    end_date: end,
  };
}

module.exports = {
  getDailySummaryRows,
  getWeaverPerformanceRows,
  getLongStopSummaryRows,
  getDashboardPowerSummary,
  getHourlyEfficiencyRows,
  getAirconTrendCorrelation,
  getFreshness,
  getRawLogPage,
  isISODate,
};
