const { prisma } = require('../db');

const toNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

const normalizeDate = (value) => {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  }
  const text = String(value || '').trim().replace(/-/g, '');
  return /^\d{8}$/.test(text) ? `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}` : null;
};

const normalizeShift = (value) => {
  const text = String(value || '').replace(/^shift\s*/i, '').trim().toUpperCase();
  return ['A', 'B', 'C'].includes(text) ? text : null;
};

const normalizeMachine = (value) => {
  if (value == null || value === '') return null;
  const text = String(value).trim();
  if (!text || text.toLowerCase() === 'all') return null;
  const digits = text.replace(/\D/g, '');
  return digits ? String(Number(digits)).padStart(2, '0') : text.toUpperCase();
};

const jsonSafe = (value) => JSON.parse(JSON.stringify(value, (_key, item) => (
  typeof item === 'bigint' ? item.toString() : item
)));

const mapRow = (row, historical = false) => {
  const machine = normalizeMachine(row.machine_key) || '01';
  const meters = toNumber(row.meters);
  const status = String(row.status || 'stopped').toLowerCase() === 'running' ? 'running' : 'stopped';
  return {
    machine,
    serial: Number(machine) || 0,
    loom_number: `L-${machine}`,
    date: normalizeDate(row.logical_date || row.snapshot_date || row.date) || '',
    time: row.snapshot_time || row.time || row.updated_at || row.refreshed_at || '00:00:00',
    shift: row.shift_key || row.current_shift_key || null,
    nr: historical ? 'Historical' : 'Current',
    efficiency: toNumber(row.efficiency),
    weavereff: toNumber(row.weaver_efficiency ?? row.efficiency),
    running_efficiency: toNumber(row.running_efficiency ?? row.efficiency),
    weaver_efficiency: toNumber(row.weaver_efficiency ?? row.efficiency),
    speed: toNumber(row.speed),
    rpm: toNumber(row.speed),
    runningtime: toNumber(row.runningtime),
    stopstime: toNumber(row.stopstime),
    picks: toNumber(row.picks),
    _length: meters.toFixed(1),
    meters,
    stops: toNumber(row.stops),
    warp: toNumber(row.warp),
    warptime: toNumber(row.warptime),
    warpcmpx: toNumber(row.warpcmpx),
    filling: toNumber(row.filling),
    fillingtime: toNumber(row.fillingtime),
    fillingcmpx: toNumber(row.fillingcmpx),
    other: toNumber(row.other),
    othertime: toNumber(row.othertime),
    othercmpx: toNumber(row.othercmpx),
    article: row.article || 'General',
    status,
    weaver_id: row.weaver_id == null ? null : toNumber(row.weaver_id),
    source_id: row.source_id == null ? null : toNumber(row.source_id),
    snapshot_time: row.snapshot_time || null,
    updated_at: row.updated_at || null,
    refreshed_at: row.refreshed_at || null,
    // Preserve compatibility-only fields when a test/deployment adapter
    // supplies an ingestion-shaped row; production rows do not contain them.
    id: row.id,
    shifts: row.shifts,
    long_stops: row.long_stops,
  };
};

async function getLiveRows({ machine, shift, weaverId, article } = {}) {
  const selectedMachine = normalizeMachine(machine);
  const selectedShift = normalizeShift(shift);
  const rows = await prisma.$queryRaw`
    SELECT machine_key, source_id, weaver_id, current_shift_key, article, status,
      speed, efficiency, running_efficiency, weaver_efficiency, runningtime,
      stopstime, picks, meters, stops, warp, filling, other, snapshot_time,
      updated_at
    FROM public.live_data
    WHERE (${selectedMachine == null} OR machine_key = ${selectedMachine})
      AND (${selectedShift == null} OR current_shift_key = ${selectedShift})
      AND (${weaverId == null} OR weaver_id = ${Number(weaverId)})
      AND (${article == null || article === 'all'} OR article = ${String(article)})
    ORDER BY machine_key
  `;
  return rows.map((row) => mapRow({ ...row, shift_key: row.current_shift_key }));
}

async function getSummaryRows({ date, startDate, endDate, shift, machine, weaverId, article } = {}) {
  const selectedDate = normalizeDate(date);
  const start = normalizeDate(startDate) || selectedDate || '1970-01-01';
  const end = normalizeDate(endDate) || selectedDate || '2999-12-31';
  const selectedShift = normalizeShift(shift);
  const selectedMachine = normalizeMachine(machine);
  const rows = await prisma.$queryRaw`
    SELECT snapshot_date, logical_date, machine_key, shift_key, weaver_id, source_id,
      snapshot_time, article, status, speed, efficiency, running_efficiency,
      weaver_efficiency, runningtime, stopstime, picks, meters, stops, warp,
      warptime, warpcmpx, filling, fillingtime, fillingcmpx, other, othertime,
      othercmpx, refreshed_at
    FROM public.daily_shift_summary
    WHERE logical_date BETWEEN ${start}::date AND ${end}::date
      AND (${selectedShift == null} OR shift_key = ${selectedShift})
      AND (${selectedMachine == null} OR machine_key = ${selectedMachine})
      AND (${weaverId == null} OR weaver_id = ${Number(weaverId)})
      AND (${article == null || article === 'all'} OR article = ${String(article)})
    ORDER BY logical_date DESC, machine_key, shift_key, source_id DESC, snapshot_time DESC
  `;
  return rows.map((row) => mapRow(row, true));
}

async function getSummaryAggregates({ date, startDate, endDate, shift, machine, weaverId, article } = {}) {
  const selectedDate = normalizeDate(date);
  const start = normalizeDate(startDate) || selectedDate || '1970-01-01';
  const end = normalizeDate(endDate) || selectedDate || '2999-12-31';
  const selectedShift = normalizeShift(shift);
  const selectedMachine = normalizeMachine(machine);
  return prisma.$queryRaw`
    SELECT logical_date AS date, shift_key AS shift, machine_key, weaver_id, article,
      SUM(picks)::float8 AS total_picks, SUM(meters)::float8 AS total_meters,
      AVG(efficiency)::float8 AS avg_efficiency,
      AVG(running_efficiency)::float8 AS avg_running_efficiency,
      AVG(weaver_efficiency)::float8 AS avg_weaver_efficiency,
      AVG(speed)::float8 AS avg_speed, SUM(runningtime)::float8 AS runningtime,
      SUM(stopstime)::float8 AS stopstime, SUM(stops)::float8 AS total_stops,
      SUM(warp)::float8 AS warp_stops, SUM(warptime)::float8 AS warptime,
      SUM(warpcmpx)::float8 AS warpcmpx, SUM(filling)::float8 AS filling_stops,
      SUM(fillingtime)::float8 AS fillingtime, SUM(fillingcmpx)::float8 AS fillingcmpx,
      SUM(other)::float8 AS other_stops, SUM(othertime)::float8 AS othertime,
      SUM(othercmpx)::float8 AS othercmpx, COUNT(*)::integer AS machine_count
    FROM public.daily_shift_summary
    WHERE logical_date BETWEEN ${start}::date AND ${end}::date
      AND (${selectedShift == null} OR shift_key = ${selectedShift})
      AND (${selectedMachine == null} OR machine_key = ${selectedMachine})
      AND (${weaverId == null} OR weaver_id = ${Number(weaverId)})
      AND (${article == null || article === 'all'} OR article = ${String(article)})
    GROUP BY logical_date, shift_key, machine_key, weaver_id, article
    ORDER BY logical_date DESC, shift_key, machine_key
  `;
}

async function getFreshness() {
  const [live, summary, assignments] = await Promise.all([
    prisma.$queryRaw`SELECT MAX(updated_at) AS last_updated_at, COUNT(*)::integer AS row_count FROM public.live_data`,
    prisma.$queryRaw`SELECT MAX(refreshed_at) AS last_refreshed_at, COUNT(*)::integer AS row_count FROM public.daily_shift_summary`,
    prisma.$queryRaw`SELECT MAX(updated_at) AS last_updated_at, COUNT(*)::integer AS row_count FROM public.weaver_assignments WHERE is_active = TRUE`,
  ]);
  const liveUpdatedAt = live[0]?.last_updated_at || null;
  const liveUpdatedMs = liveUpdatedAt ? new Date(liveUpdatedAt).getTime() : NaN;
  const staleAfterMs = Math.max(Number(process.env.LOOM_LIVE_STALE_SECONDS) || 300, 30) * 1000;
  const liveRowCount = Number(live[0]?.row_count || 0);
  return {
    status: liveRowCount > 0 && Number.isFinite(liveUpdatedMs) && Date.now() - liveUpdatedMs <= staleAfterMs ? 'fresh' : 'stale',
    pending_items: null,
    checked_at: new Date().toISOString(),
    read_models: {
      live_data: liveUpdatedAt,
      daily_shift_summary: summary[0]?.last_refreshed_at || null,
      weaver_assignments: assignments[0]?.last_updated_at || null,
    },
    row_counts: {
      live_data: liveRowCount,
      daily_shift_summary: Number(summary[0]?.row_count || 0),
      active_weaver_assignments: Number(assignments[0]?.row_count || 0),
    },
  };
}

async function getAssignments({ machineKey, shiftKey, weaverId, date, startDate, endDate, includeInactive = false, page = 1, limit = 100 } = {}) {
  const machine = normalizeMachine(machineKey);
  const shift = normalizeShift(shiftKey);
  const selectedDate = normalizeDate(date);
  const start = normalizeDate(startDate);
  const end = normalizeDate(endDate);
  const safePage = Math.max(Number(page) || 1, 1);
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);
  const rows = await prisma.$queryRaw`
    SELECT id, machine_key, shift_key, weaver_id, effective_from, effective_to,
      is_active, assigned_by, created_at, updated_at
    FROM public.weaver_assignments
    WHERE (${machine == null} OR machine_key = ${machine})
      AND (${shift == null} OR shift_key = ${shift})
      AND (${weaverId == null} OR weaver_id = ${Number(weaverId)})
      AND (${includeInactive} OR is_active = TRUE)
      AND (${selectedDate == null} OR (effective_from AT TIME ZONE 'UTC')::date <= ${selectedDate}::date
        AND (COALESCE(effective_to, effective_from) AT TIME ZONE 'UTC')::date >= ${selectedDate}::date)
      AND (${start == null} OR (COALESCE(effective_to, effective_from) AT TIME ZONE 'UTC')::date >= ${start}::date)
      AND (${end == null} OR (effective_from AT TIME ZONE 'UTC')::date <= ${end}::date)
    ORDER BY effective_from DESC, id DESC
    LIMIT ${safeLimit} OFFSET ${(safePage - 1) * safeLimit}
  `;
  return rows.map((row) => ({ ...row, effective_to: row.effective_to || row.effective_from }));
}

module.exports = {
  getAssignments,
  getFreshness,
  getLiveRows,
  getSummaryAggregates,
  getSummaryRows,
  jsonSafe,
  mapRow,
  normalizeDate,
  normalizeMachine,
  normalizeShift,
  toNumber,
};
