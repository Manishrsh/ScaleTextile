const { prisma } = require('../db');

const SHIFT_START_HOURS = { A: 6, B: 14, C: 22 };
const normalizeShift = (value) => {
  const shift = String(value || '').replace(/shift\s*/i, '').trim().toUpperCase();
  return ['A', 'B', 'C'].includes(shift) ? shift : 'all';
};
const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
const todayUTC = () => new Date().toISOString().slice(0, 10);
const addDays = (date, days) => {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};
const getDateRange = ({ date, startDate, endDate } = {}) => {
  const start = isDate(date || startDate) ? String(date || startDate) : todayUTC();
  const end = isDate(date || endDate) ? String(date || endDate) : start;
  return start <= end ? { start, end } : { start: end, end: start };
};
const getShiftWindow = (date, shift) => {
  const start = new Date(`${date}T${String(SHIFT_START_HOURS[shift] ?? 0).padStart(2, '0')}:00:00.000Z`);
  return { start, end: new Date(start.getTime() + 8 * 60 * 60 * 1000) };
};

async function getReportRows({ date, startDate, endDate, shift, weaverId } = {}) {
  const range = getDateRange({ date, startDate, endDate });
  const selectedShift = normalizeShift(shift);
  return prisma.$queryRaw`
    SELECT logical_date::text AS date, shift_key AS shift, weaver_id,
      machine_key, article, SUM(picks)::float8 AS total_picks,
      SUM(stops)::float8 AS total_stops, AVG(efficiency)::float8 AS efficiency,
      AVG(running_efficiency)::float8 AS running_efficiency,
      AVG(weaver_efficiency)::float8 AS weaver_efficiency,
      COUNT(*)::integer AS sample_count
    FROM public.daily_shift_summary
    WHERE logical_date BETWEEN ${range.start}::date AND ${range.end}::date
      AND (${selectedShift === 'all'} OR shift_key = ${selectedShift})
      AND (${weaverId == null} OR weaver_id = ${Number(weaverId)})
    GROUP BY logical_date, shift_key, weaver_id, machine_key, article
    ORDER BY logical_date DESC, weaver_id, machine_key, shift_key
  `;
}

async function getOverviewRows({ date, shift } = {}) {
  const rows = await prisma.$queryRaw`
    SELECT logical_date::text AS date, shift_key AS shift, weaver_id,
      SUM(picks)::float8 AS total_picks, SUM(stops)::float8 AS total_stops,
      AVG(efficiency)::float8 AS avg_efficiency, COUNT(DISTINCT machine_key)::integer AS loom_count
    FROM public.daily_shift_summary
    WHERE logical_date = COALESCE(${date || null}::date, CURRENT_DATE)
      AND (${normalizeShift(shift) === 'all'} OR shift_key = ${normalizeShift(shift)})
    GROUP BY logical_date, shift_key, weaver_id
    ORDER BY avg_efficiency DESC NULLS LAST
  `;
  return rows.map((row) => ({
    weaver_id: row.weaver_id,
    date: row.date,
    shift: row.shift,
    avg_efficiency: Number(row.avg_efficiency) || 0,
    total_picks: Number(row.total_picks) || 0,
    total_stops: Number(row.total_stops) || 0,
    loom_count: Number(row.loom_count) || 0,
  }));
}

async function getIntervals({ weaverId, date, shift }) {
  const window = getShiftWindow(date, normalizeShift(shift));
  return prisma.$queryRaw`
    SELECT snapshot_time AS interval_start, shift_key AS shift,
      AVG(efficiency)::float8 AS efficiency, SUM(picks)::float8 AS production,
      SUM(stops)::integer AS stops
    FROM public.daily_shift_summary
    WHERE weaver_id = ${Number(weaverId)}
      AND snapshot_time >= ${window.start}::timestamptz
      AND snapshot_time < ${window.end}::timestamptz
    GROUP BY snapshot_time, shift_key ORDER BY snapshot_time
  `;
}

async function getDailyRows({ weaverId, startDate, endDate }) {
  const range = getDateRange({ startDate, endDate });
  return prisma.$queryRaw`
    SELECT logical_date::text AS date,
      SUM(efficiency)::float8 AS efficiency_sum,
      COUNT(*)::integer AS sample_count
    FROM public.daily_shift_summary
    WHERE weaver_id = ${Number(weaverId)}
      AND logical_date BETWEEN ${range.start}::date AND ${range.end}::date
    GROUP BY logical_date ORDER BY logical_date
  `;
}

module.exports = { addDays, getDateRange, getIntervals, getOverviewRows, getReportRows, getDailyRows, getShiftWindow, normalizeShift };
