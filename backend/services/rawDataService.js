const Loom = require('../models/Loom.model');
const Settings = require('../models/Settings.model');
const { prisma } = require('../db');
const readModels = require('./simplifiedReadModelService');

const DEFAULT_SHIFT_TIMINGS = {
  shift_a: { name: 'Shift A', start: '06:00', end: '14:00' },
  shift_b: { name: 'Shift B', start: '14:00', end: '22:00' },
  shift_c: { name: 'Shift C', start: '22:00', end: '06:00' },
};
const shiftSettingsCache = new Map();

const parseJSON = (value) => {
  if (Array.isArray(value)) return value;
  if (!value) return [];
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
};

const cleanArticle = (value) => {
  if (!value) return 'General';
  try { return decodeURIComponent(String(value)).trim() || 'General'; } catch (_) { return String(value).trim() || 'General'; }
};

const getshifttime = async (_shift, factoryId) => {
  const key = String(factoryId || 'global');
  if (shiftSettingsCache.has(key)) return shiftSettingsCache.get(key);
  let timings = DEFAULT_SHIFT_TIMINGS;
  if (factoryId != null) {
    try {
      const settings = await Settings.findOne({ factory_id: factoryId });
      if (settings?.shift_timings) timings = { ...DEFAULT_SHIFT_TIMINGS, ...settings.shift_timings };
    } catch (_) { /* defaults keep the read path available */ }
  }
  shiftSettingsCache.set(key, timings);
  return timings;
};

const clearShiftSettingsCache = (factoryId) => {
  if (factoryId == null) shiftSettingsCache.clear();
  else shiftSettingsCache.delete(String(factoryId));
};

async function getLatestDocument(fields = { aircon: true, order_data: true }) {
  return prisma.raw_data.findFirst({ orderBy: { id: 'desc' }, select: { id: true, ...fields } });
}

const mapLegacyShift = (item, row = {}) => {
  const machine = readModels.normalizeMachine(item.machine || item.serial) || '01';
  return readModels.mapRow({
    machine_key: machine,
    source_id: row.id,
    snapshot_date: row.date,
    logical_date: item.date || row.date,
    snapshot_time: item.time || row.time,
    shift_key: item.shift,
    status: Number(item.speed || 0) > 0 ? 'running' : 'stopped',
    ...item,
    meters: item.meters ?? item._length ?? item.length,
    weaver_efficiency: item.weavereff,
  });
};

const normalizeSummaryRows = (rows) => rows.flatMap((row) => {
  if (!row?.shifts) return [row];
  return parseJSON(row.shifts).map((item) => mapLegacyShift(item, row));
});

async function getParsedShifts(filters = {}) {
  let rows;
  try {
    rows = await readModels.getSummaryRows({
      date: filters.date,
      startDate: filters.start_date,
      endDate: filters.end_date,
      shift: filters.shift,
      machine: filters.machine,
      weaverId: filters.weaverId || filters.weaver_id,
      article: filters.article,
    });
  } catch (_) {
    const where = filters.date
      ? { date: { in: [String(filters.date), String(filters.date).replace(/-/g, '')] } }
      : undefined;
    rows = await prisma.raw_data.findMany({ orderBy: { id: 'desc' }, take: filters.__longStops ? 50 : (filters.date || filters.start_date || filters.end_date ? 200 : 1), ...(where ? { where } : {}), select: filters.__longStops ? { id: true, date: true, time: true, long_stops: true } : { id: true, date: true, time: true, shifts: true } });
  }
  return normalizeSummaryRows(rows).map((row) => ({ ...row, article: cleanArticle(row.article) }));
}

async function getLatestLiveShifts() {
  const row = await prisma.raw_data.findFirst({
    orderBy: { id: 'desc' },
    select: { id: true, date: true, time: true, shifts: true },
  });
  return parseJSON(row?.shifts).map((item) => ({
    ...mapLegacyShift(item, row),
    article: cleanArticle(item.article),
  }));
}

async function getAirconData(latestDocument) {
  const document = latestDocument || await getLatestDocument({ aircon: true });
  const aircon = parseJSON(document?.aircon).map((item) => ({
    machine: readModels.normalizeMachine(item.machine || item.serial) || '01',
    serial: Number(item.serial || item.machine || 0),
    average: Number(item.average || 0),
    actual: item.actual == null ? null : Number(item.actual),
    article: cleanArticle(item.article),
    warning: item.warning || null,
  }));
  return { aircon, avg_humidity: aircon.length ? aircon.reduce((sum, item) => sum + item.average, 0) / aircon.length : null, source: 'raw_data' };
}

async function getOrderData(latestDocument) {
  const document = latestDocument || await getLatestDocument({ order_data: true });
  return parseJSON(document?.order_data).map((item) => ({
    machine: readModels.normalizeMachine(item.machine || item.serial) || '01',
    serial: Number(item.serial || item.machine || 0),
    article: cleanArticle(item.article),
    setclothlength: Number(item.setclothlength || 0),
    actualclothlength: Number(item.actualclothlength || 0),
    setorderlength: Number(item.setorderlength || 0),
    actualorderlength: Number(item.actualorderlength || 0),
    units: item.units || 'Meters',
    stopmode: item.stopmode || null,
  }));
}

async function getLongStopsData(filters = {}) {
  let rows = [];
  try { rows = normalizeSummaryRows(await readModels.getSummaryRows(filters)); } catch (_) { /* compatibility parser below reads the base ingest row */ }
  const sourceRows = rows.some((row) => row.long_stops) ? rows : await getParsedShifts({ ...filters, __longStops: true });
  if (sourceRows.some((row) => row.long_stops)) {
    return sourceRows.flatMap((row) => parseJSON(row.long_stops).map((stop, index) => ({
      _id: `ls-${stop.serial || stop.machine || 0}-${index}`,
      serial: Number(stop.serial || stop.machine || 0),
      machine: readModels.normalizeMachine(stop.machine || stop.serial) || '01',
      loom_number: `L-${readModels.normalizeMachine(stop.machine || stop.serial) || '01'}`,
      date: readModels.normalizeDate(stop.date || row.date) || stop.date || row.date || '', shift: stop.shift || row.shift || null,
      start_time: stop.start_time || stop.startTime || row.time || '', end_time: stop.end_time || '',
      duration_minutes: Number(stop.duration_minutes || stop.duration || stop.minutes || 0),
      reason: stop.reason || stop.stop_reason || 'Unknown',
    })));
  }
  const filtered = sourceRows;
  return filtered.filter((row) => row.stops > 0 || row.stopstime > 0).map((row) => ({
    _id: `ls-${row.machine}-${row.date}-${row.shift}`,
    serial: row.serial,
    machine: row.machine,
    loom_number: row.loom_number,
    date: row.date,
    shift: row.shift,
    start_time: row.time,
    end_time: '',
    duration_minutes: Math.round(row.stopstime / 60 * 10) / 10,
    reason: row.warp > 0 ? 'Warp' : row.filling > 0 ? 'Filling' : 'Other',
  }));
}

async function syncLoomsTable(factoryId) {
  const currentShifts = await readModels.getLiveRows();
  if (!factoryId || !currentShifts.length) return currentShifts;
  await Promise.all(currentShifts.map((shift) => Loom.findOneAndUpdate(
    { loom_number: shift.loom_number, factory_id: factoryId },
    {
      loom_number: shift.loom_number,
      factory_id: factoryId,
      status: shift.status,
      rpm: shift.speed,
      efficiency: shift.efficiency,
      current_picks: shift.picks,
      is_active: true,
      last_online: new Date(),
    },
    { upsert: true, new: true },
  )));
  return currentShifts;
}

module.exports = {
  parseJSON,
  cleanArticle,
  getshifttime,
  clearShiftSettingsCache,
  getLatestDocument,
  getLatestLiveShifts,
  getParsedShifts,
  getAirconData,
  getOrderData,
  getLongStopsData,
  syncLoomsTable,
};
