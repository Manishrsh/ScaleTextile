const { prisma } = require('../db');

const SHIFT_START_HOURS = { A: 6, B: 14, C: 22 };

function normalizeShift(value) {
  const shift = String(value || '').replace(/shift\s*/i, '').trim().toUpperCase();
  return ['A', 'B', 'C'].includes(shift) ? shift : 'all';
}

function isDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
}

function dateOnly(value, fallback) {
  return isDate(value) ? String(value) : fallback;
}

function todayUTC() {
  return new Date().toISOString().slice(0, 10);
}

function addDays(date, days) {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function getDateRange({ date, startDate, endDate } = {}) {
  const today = todayUTC();
  const start = dateOnly(date || startDate, today);
  const end = dateOnly(date || endDate, date ? start : today);
  return start <= end ? { start, end } : { start: end, end: start };
}

function getShiftWindow(date, shift) {
  const shiftStart = new Date(`${date}T00:00:00.000Z`);
  const startHour = SHIFT_START_HOURS[shift] ?? 0;
  shiftStart.setUTCHours(startHour, 0, 0, 0);
  return {
    start: shiftStart,
    end: new Date(shiftStart.getTime() + 8 * 60 * 60 * 1000),
  };
}

async function getIntervals({ factoryId, weaverId, date, shift }) {
  const normalizedShift = normalizeShift(shift);
  const window = getShiftWindow(date, normalizedShift);

  return prisma.$queryRaw`
    SELECT
      interval_start,
      interval_end,
      shift,
      COALESCE(average_efficiency, 0)::float8 AS efficiency,
      COALESCE(total_picks, 0)::float8 AS production,
      COALESCE(total_stops, 0)::int AS stops
    FROM public.weaver_efficiency_summary
    WHERE factory_id = ${Number(factoryId)}
      AND weaver_id = ${Number(weaverId)}
      AND interval_start >= ${window.start}::timestamptz
      AND interval_start < ${window.end}::timestamptz
      AND (${normalizedShift === 'all'} OR shift = ${normalizedShift})
    ORDER BY interval_start ASC
  `;
}

async function getReportRows({ factoryId, date, startDate, endDate, shift }) {
  const range = getDateRange({ date, startDate, endDate });
  const normalizedShift = normalizeShift(shift);

  return prisma.$queryRaw`
    SELECT
      summary.summary_date::text AS date,
      summary.shift,
      summary.weaver_id,
      employee.name AS weaver_name,
      employee.employee_id,
      summary.loom_id,
      loom.loom_number,
      COALESCE(SUM(summary.efficiency_sum), 0)::float8 AS efficiency_sum,
      COALESCE(SUM(summary.sample_count), 0)::int AS sample_count,
      COALESCE(
        SUM(summary.efficiency_sum) / NULLIF(SUM(summary.sample_count), 0),
        0
      )::float8 AS efficiency,
      COALESCE(SUM(summary.total_picks), 0)::float8 AS total_picks,
      COALESCE(SUM(summary.total_stops), 0)::int AS stops
    FROM public.weaver_efficiency_summary AS summary
    JOIN public.employees AS employee ON employee.id = summary.weaver_id
    JOIN public.looms AS loom ON loom.id = summary.loom_id
    WHERE summary.factory_id = ${Number(factoryId)}
      AND summary.summary_date BETWEEN ${range.start}::date AND ${range.end}::date
      AND (${normalizedShift === 'all'} OR summary.shift = ${normalizedShift})
    GROUP BY
      summary.summary_date,
      summary.shift,
      summary.weaver_id,
      employee.name,
      employee.employee_id,
      summary.loom_id,
      loom.loom_number
    ORDER BY summary.summary_date DESC, employee.name ASC, loom.loom_number ASC, summary.shift ASC
  `;
}

async function getOverviewRows({ factoryId, date, shift }) {
  const reportRows = await getReportRows({ factoryId, date, shift });
  const byWeaver = new Map();

  for (const row of reportRows) {
    const key = String(row.weaver_id);
    const current = byWeaver.get(key) || {
      weaver_name: row.weaver_name,
      employee_id: row.employee_id,
      total_picks: 0,
      total_stops: 0,
      efficiency_sum: 0,
      sample_count: 0,
      loom_count: 0,
      shifts: new Set(),
    };

    current.total_picks += Number(row.total_picks) || 0;
    current.total_stops += Number(row.stops) || 0;
    current.efficiency_sum += Number(row.efficiency_sum) || 0;
    current.sample_count += Number(row.sample_count) || 0;
    current.loom_count += 1;
    current.shifts.add(row.shift);
    byWeaver.set(key, current);
  }

  return [...byWeaver.values()].map((row) => ({
    weaver_name: row.weaver_name,
    employee_id: row.employee_id,
    shift: [...row.shifts].sort().join(', ') || 'Unknown',
    avg_efficiency: row.sample_count ? row.efficiency_sum / row.sample_count : 0,
    total_picks: row.total_picks,
    total_stops: row.total_stops,
    loom_count: row.loom_count,
  }));
}

async function getDailyRows({ factoryId, weaverId, startDate, endDate }) {
  const range = getDateRange({ startDate, endDate });
  return prisma.$queryRaw`
    SELECT
      summary.summary_date::text AS date,
      COALESCE(SUM(summary.efficiency_sum), 0)::float8 AS efficiency_sum,
      COALESCE(SUM(summary.sample_count), 0)::int AS sample_count
    FROM public.weaver_efficiency_summary AS summary
    WHERE summary.factory_id = ${Number(factoryId)}
      AND summary.weaver_id = ${Number(weaverId)}
      AND summary.summary_date BETWEEN ${range.start}::date AND ${range.end}::date
    GROUP BY summary.summary_date
    ORDER BY summary.summary_date ASC
  `;
}

module.exports = {
  addDays,
  getDateRange,
  getIntervals,
  getOverviewRows,
  getReportRows,
  getDailyRows,
  getShiftWindow,
  normalizeShift,
};
