const { prisma } = require('../db');
const { getLiveMonitoring } = require('./weaverAssignmentService');

const toNumber = (value) => Number(value || 0);

const mapLoomRow = (row) => {
  const meters = toNumber(row.meters);
  return {
    machine: String(row.machine_key || '01').padStart(2, '0'),
    serial: Number(row.machine_key || 0),
    loom_number: `L-${String(row.machine_key || '01').padStart(2, '0')}`,
    date: row.logical_date || row.snapshot_date || '',
    time: row.snapshot_time || '00:00:00',
    shift: row.shift_key || null,
    nr: row.nr || 'Current',
    efficiency: toNumber(row.efficiency),
    weavereff: toNumber(row.weaver_efficiency || row.efficiency),
    running_efficiency: toNumber(row.running_efficiency || row.efficiency),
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
    status: row.status || 'stopped',
    source_id: Number(row.source_id),
    refreshed_at: row.refreshed_at,
  };
};

const mapPerformanceRow = (row) => mapLoomRow({ ...row, nr: 'Historical' });

async function getLiveLooms(factoryId = null) {
  if (factoryId != null) return getLiveMonitoring(factoryId);
  const rows = await prisma.$queryRaw`
    SELECT machine_key, source_id, snapshot_date, snapshot_time, logical_date,
           shift_key, nr, status, speed, efficiency, running_efficiency,
           weaver_efficiency, runningtime, stopstime, picks, meters, stops,
           warp, warptime, warpcmpx, filling, fillingtime, fillingcmpx,
           other, othertime, othercmpx, article, refreshed_at
    FROM public.raw_data_loom_current
    ORDER BY machine_key
  `;
  return rows.map(mapLoomRow);
}

async function getCurrentAirconData() {
  const rows = await prisma.$queryRaw`
    SELECT machine_key, serial, average, actual, article, warning
    FROM public.raw_data_aircon_current
    ORDER BY machine_key
  `;
  const aircon = rows.map((row) => ({
    machine: String(row.machine_key || '01').padStart(2, '0'),
    serial: Number(row.serial || 0),
    average: toNumber(row.average),
    actual: row.actual == null ? null : toNumber(row.actual),
    article: row.article || 'General',
    warning: row.warning || null,
  }));
  const total = aircon.reduce((sum, row) => sum + row.average, 0);
  return {
    aircon,
    avg_humidity: aircon.length ? Math.round((total / aircon.length) * 10) / 10 : 60,
    source: 'raw_data_aircon_current',
  };
}

async function getCurrentOrders() {
  const rows = await prisma.$queryRaw`
    SELECT machine_key, article, setclothlength, actualclothlength,
           setorderlength, actualorderlength, units, stopmode
    FROM public.raw_data_order_snapshot
    ORDER BY machine_key
  `;
  return rows.map((row) => ({
    machine: String(row.machine_key || '01').padStart(2, '0'),
    serial: Number(row.machine_key || 0),
    article: row.article || 'General',
    setclothlength: toNumber(row.setclothlength),
    actualclothlength: toNumber(row.actualclothlength),
    setorderlength: toNumber(row.setorderlength),
    actualorderlength: toNumber(row.actualorderlength),
    units: row.units || 'Meters',
    stopmode: row.stopmode || null,
  }));
}

async function getLiveSnapshot() {
  const [looms, aircon, orders] = await Promise.all([
    getLiveLooms(),
    getCurrentAirconData(),
    getCurrentOrders(),
  ]);
  return { looms, aircon, orders };
}

async function getPerformanceRows({ date, startDate, endDate, shift = 'all', machine = 'all' } = {}) {
  const selectedShift = !shift || shift === 'all' ? 'all' : String(shift).replace(/^shift\s*/i, '').trim().toUpperCase();
  const selectedMachine = !machine || machine === 'all' ? 'all' : String(machine).replace(/^L-/i, '').padStart(2, '0');
  const normalizeDate = (value, fallback) => {
    const compact = String(value || fallback).replace(/-/g, '');
    return compact.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
  };
  const start = normalizeDate(date || startDate, '1970-01-01');
  const end = normalizeDate(date || endDate, '2099-12-31');
  const rows = await prisma.$queryRaw`
    SELECT snapshot_date, logical_date, machine_key, shift_key, source_id, snapshot_time,
           status, speed, efficiency, running_efficiency, weaver_efficiency,
           runningtime, stopstime, picks, meters, stops, warp, warptime, warpcmpx,
           filling, fillingtime, fillingcmpx, other, othertime, othercmpx, article,
           refreshed_at
    FROM public.raw_data_shift_performance_summary
    WHERE logical_date >= ${start}
      AND logical_date <= ${end}
      AND (${selectedShift === 'all'} OR shift_key = ${selectedShift})
      AND (${selectedMachine === 'all'} OR machine_key = ${selectedMachine})
    ORDER BY logical_date DESC, machine_key, shift_key
  `;
  return rows.map(mapPerformanceRow);
}

async function getAirconTrends(hours = 24) {
  const safeHours = Math.min(Math.max(Number(hours) || 24, 1), 168);
  return prisma.$queryRaw`
    SELECT summary_hour AS timestamp,
           ROUND(AVG(avg_humidity), 1)::float8 AS humidity
    FROM public.raw_data_aircon_hourly_summary
    WHERE summary_hour >= now() - (${safeHours} * interval '1 hour')
    GROUP BY summary_hour
    ORDER BY summary_hour
  `;
}

module.exports = {
  getLiveLooms,
  getCurrentAirconData,
  getCurrentOrders,
  getLiveSnapshot,
  getPerformanceRows,
  getAirconTrends,
};
