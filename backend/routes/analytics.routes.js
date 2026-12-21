const express = require('express');
const router = express.Router();
const { authenticateUser } = require('../middleware/auth.middleware');
const Loom = require('../models/Loom.model');
const Employee = require('../models/Employee.model');
const operationalReadModelService = require('../services/operationalReadModelService');
const reportAnalyticsService = require('../services/reportAnalyticsService');
const { getOverviewRows } = require('../services/weaverEfficiencyService');

router.use(authenticateUser);

const round = (value, digits = 1) => {
  const factor = 10 ** digits;
  return Math.round((Number(value) || 0) * factor) / factor;
};

const normalizeShift = (value) => {
  const shift = String(value || '').replace(/shift\s*/i, '').trim().toUpperCase();
  return ['A', 'B', 'C'].includes(shift) ? shift : 'Unknown';
};

const dateToISO = (date) => {
  const value = new Date(date);
  return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);
};

const getDateRange = (startDate, endDate) => {
  const today = dateToISO(new Date()) || '2026-01-01';
  const defaultStart = dateToISO(new Date(`${today}T00:00:00Z`).getTime() - 6 * 24 * 60 * 60 * 1000) || today;
  const start = dateToISO(startDate) || defaultStart;
  const end = dateToISO(endDate) || today;
  return start <= end ? { start, end } : { start: end, end: start };
};

const getMachineGroup = (loom, serial) => {
  if (loom?.loom_group) return loom.loom_group;
  const machineNumber = Number(serial) || 0;
  if (machineNumber <= 5) return 'Group 1';
  if (machineNumber <= 10) return 'Group 2';
  if (machineNumber <= 15) return 'Group 3';
  return 'Group 4';
};

const getOperationalRows = async ({ date, start_date, end_date, shift, machine, factory_id } = {}) => {
  const liveRequest = !date && !start_date && !end_date;
  try {
    if (liveRequest) return await operationalReadModelService.getLiveLooms(factory_id);
    return await operationalReadModelService.getPerformanceRows({
      date,
      startDate: start_date,
      endDate: end_date,
      shift,
      machine,
    });
  } catch (error) {
    return [];
  }
};

const GROUP_PERFORMANCE_CACHE_TTL_MS = 15 * 1000;
const groupPerformanceCache = new Map();
const groupPerformanceInFlight = new Map();

const getGroupPerformanceLoomKey = (value) => {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  return [raw, raw.toUpperCase(), digits, digits ? digits.padStart(2, '0') : '']
    .filter(Boolean);
};

const getGroupPerformanceLoomMap = (looms) => {
  const loomMap = new Map();
  looms.forEach((loom) => {
    getGroupPerformanceLoomKey(loom.loom_number).forEach((key) => loomMap.set(key, loom));
  });
  return loomMap;
};

const mergeSnapshotRows = (rows) => {
  // raw_data stores periodic snapshots. Keep the newest row for each loom/shift/day
  // so a range report does not count the same cumulative counter repeatedly.
  const latestByKey = new Map();
  rows.forEach((row) => {
    const key = `${row.date || 'unknown'}:${row.machine}:${normalizeShift(row.shift)}`;
    if (!latestByKey.has(key)) latestByKey.set(key, row);
  });
  return [...latestByKey.values()];
};

const buildProductionBucket = (key, label) => ({
  key,
  label,
  total_picks: 0,
  total_meters: 0,
  efficiencies: [],
  speeds: [],
  total_stops: 0,
  warp_stops: 0,
  filling_stops: 0,
  other_stops: 0,
  running_seconds: 0,
  stopped_seconds: 0,
  machines: new Set(),
});

const addProductionRow = (bucket, row) => {
  bucket.total_picks += Number(row.picks) || 0;
  bucket.total_meters += Number(row.meters) || 0;
  bucket.total_stops += Number(row.stops) || 0;
  bucket.warp_stops += Number(row.warp) || 0;
  bucket.filling_stops += Number(row.filling) || 0;
  bucket.other_stops += Number(row.other) || 0;
  bucket.running_seconds += Number(row.runningtime) || 0;
  bucket.stopped_seconds += Number(row.stopstime) || 0;
  bucket.machines.add(row.machine);
  if (Number(row.efficiency) > 0) bucket.efficiencies.push(Number(row.efficiency));
  if (Number(row.speed) > 0) bucket.speeds.push(Number(row.speed));
};

const serializeBucket = (bucket) => {
  const avgEfficiency = bucket.efficiencies.length
    ? bucket.efficiencies.reduce((sum, value) => sum + value, 0) / bucket.efficiencies.length
    : 0;
  const avgRpm = bucket.speeds.length
    ? bucket.speeds.reduce((sum, value) => sum + value, 0) / bucket.speeds.length
    : 0;
  const totalObservedSeconds = bucket.running_seconds + bucket.stopped_seconds;

  return {
    key: bucket.key,
    label: bucket.label,
    total_picks: Math.round(bucket.total_picks),
    total_meters: round(bucket.total_meters),
    avg_efficiency: round(avgEfficiency, 2),
    avg_rpm: Math.round(avgRpm),
    total_stops: Math.round(bucket.total_stops),
    warp_stops: Math.round(bucket.warp_stops),
    filling_stops: Math.round(bucket.filling_stops),
    other_stops: Math.round(bucket.other_stops),
    running_hours: round(bucket.running_seconds / 3600, 2),
    stop_hours: round(bucket.stopped_seconds / 3600, 2),
    availability: totalObservedSeconds > 0 ? round((bucket.running_seconds / totalObservedSeconds) * 100, 2) : 0,
    active_looms: bucket.machines.size,
  };
};

// Production analytics dashboard data
router.get('/production', async (req, res) => {
  try {
    const { date, start_date, end_date, shift = 'all', group = 'all', article = 'all', machine = 'all' } = req.query;
    const range = getDateRange(date || start_date, date || end_date);
    const selectedShift = shift === 'all' ? 'all' : normalizeShift(shift);

    const rawRows = await getOperationalRows({
      start_date: range.start,
      end_date: range.end,
      // Load the full range once so the response can keep filter options stable
      // when a user switches between shifts.
      shift: 'all',
      deduplicate: false,
      use_shift_summary: true,
    });
    const snapshotRows = mergeSnapshotRows(rawRows);
    const factoryId = req.user.factory_id?._id || req.user.factory_id;
    const dbLooms = factoryId ? await Loom.find({ factory_id: factoryId }) : [];
    const loomByNumber = new Map();
    dbLooms.forEach((loom) => {
      loomByNumber.set(String(loom.loom_number), loom);
      const loomDigits = String(loom.loom_number).replace(/\D/g, '');
      loomByNumber.set(loomDigits, loom);
      loomByNumber.set(loomDigits.padStart(2, '0'), loom);
    });

    const enrichedRows = snapshotRows.map((row) => {
      const loom = loomByNumber.get(row.loom_number) || loomByNumber.get(row.machine);
      const warpStops = Number(row.warp) || 0;
      const fillingStops = Number(row.filling) || 0;
      const totalStops = Number(row.stops) || 0;
      return {
        ...row,
        group: getMachineGroup(loom, row.serial),
        shift: normalizeShift(row.shift),
        article: row.article || 'General',
        warp: warpStops,
        filling: fillingStops,
        other: Number(row.other) || Math.max(totalStops - warpStops - fillingStops, 0),
      };
    });

    const options = {
      shifts: [...new Set(enrichedRows.map((row) => row.shift))].filter((value) => value !== 'Unknown').sort(),
      groups: [...new Set(enrichedRows.map((row) => row.group))].sort(),
      articles: [...new Set(enrichedRows.map((row) => row.article))].sort(),
      machines: [...new Set(enrichedRows.map((row) => row.machine))].sort((a, b) => Number(a) - Number(b)),
    };

    const filteredRows = enrichedRows.filter((row) => (
      (selectedShift === 'all' || row.shift === selectedShift)
      && (group === 'all' || row.group === group)
      && (article === 'all' || row.article === article)
      && (machine === 'all' || row.machine === String(machine).padStart(2, '0') || row.loom_number === machine)
    ));

    const trendMap = new Map();
    const shiftMap = new Map();
    const machineMap = new Map();
    const articleMap = new Map();
    const stopReasonMap = new Map([
      ['Warp', 0],
      ['Filling', 0],
      ['Other', 0],
    ]);

    filteredRows.forEach((row) => {
      const dateKey = String(row.date || range.start);
      const dateBucket = trendMap.get(dateKey) || buildProductionBucket(dateKey, dateKey);
      addProductionRow(dateBucket, row);
      trendMap.set(dateKey, dateBucket);

      const shiftBucket = shiftMap.get(row.shift) || buildProductionBucket(row.shift, `Shift ${row.shift}`);
      addProductionRow(shiftBucket, row);
      shiftMap.set(row.shift, shiftBucket);

      const machineBucket = machineMap.get(row.machine) || {
        machine: row.machine,
        loom_number: row.loom_number,
        group: row.group,
        article: row.article,
        total_picks: 0,
        total_meters: 0,
        efficiencies: [],
        speeds: [],
        total_stops: 0,
        warp_stops: 0,
        filling_stops: 0,
        other_stops: 0,
        running_seconds: 0,
        stopped_seconds: 0,
      };
      machineBucket.total_picks += Number(row.picks) || 0;
      machineBucket.total_meters += Number(row.meters) || 0;
      machineBucket.total_stops += Number(row.stops) || 0;
      machineBucket.warp_stops += Number(row.warp) || 0;
      machineBucket.filling_stops += Number(row.filling) || 0;
      machineBucket.other_stops += Number(row.other) || 0;
      machineBucket.running_seconds += Number(row.runningtime) || 0;
      machineBucket.stopped_seconds += Number(row.stopstime) || 0;
      if (Number(row.efficiency) > 0) machineBucket.efficiencies.push(Number(row.efficiency));
      if (Number(row.speed) > 0) machineBucket.speeds.push(Number(row.speed));
      machineMap.set(row.machine, machineBucket);

      const articleBucket = articleMap.get(row.article) || buildProductionBucket(row.article, row.article);
      addProductionRow(articleBucket, row);
      articleMap.set(row.article, articleBucket);

      stopReasonMap.set('Warp', stopReasonMap.get('Warp') + (Number(row.warp) || 0));
      stopReasonMap.set('Filling', stopReasonMap.get('Filling') + (Number(row.filling) || 0));
      stopReasonMap.set('Other', stopReasonMap.get('Other') + (Number(row.other) || 0));
    });

    const machineData = [...machineMap.values()].map((machineRow) => {
      const totalObservedSeconds = machineRow.running_seconds + machineRow.stopped_seconds;
      return {
        machine: machineRow.machine,
        loom_number: machineRow.loom_number,
        group: machineRow.group,
        article: machineRow.article,
        total_picks: Math.round(machineRow.total_picks),
        total_meters: round(machineRow.total_meters),
        avg_efficiency: round(machineRow.efficiencies.length ? machineRow.efficiencies.reduce((sum, value) => sum + value, 0) / machineRow.efficiencies.length : 0, 2),
        avg_rpm: Math.round(machineRow.speeds.length ? machineRow.speeds.reduce((sum, value) => sum + value, 0) / machineRow.speeds.length : 0),
        total_stops: Math.round(machineRow.total_stops),
        warp_stops: Math.round(machineRow.warp_stops),
        filling_stops: Math.round(machineRow.filling_stops),
        other_stops: Math.round(machineRow.other_stops),
        running_hours: round(machineRow.running_seconds / 3600, 2),
        availability: totalObservedSeconds > 0 ? round((machineRow.running_seconds / totalObservedSeconds) * 100, 2) : 0,
      };
    }).sort((a, b) => b.total_meters - a.total_meters);

    const summaryBucket = buildProductionBucket('summary', 'Summary');
    filteredRows.forEach((row) => addProductionRow(summaryBucket, row));
    const summary = serializeBucket(summaryBucket);
    const topMachine = machineData[0];
    const topArticle = [...articleMap.values()].map(serializeBucket).sort((a, b) => b.total_meters - a.total_meters)[0];

    res.json({
      meta: {
        start_date: range.start,
        end_date: range.end,
        shift: selectedShift,
        group,
        article,
        machine,
        record_count: filteredRows.length,
        snapshot_count: rawRows.length,
      },
      filters: options,
      summary: {
        ...summary,
        top_machine: topMachine?.loom_number || null,
        top_article: topArticle?.label || null,
      },
      trend: [...trendMap.values()].map(serializeBucket).sort((a, b) => a.key.localeCompare(b.key)),
      shifts: [...shiftMap.values()].map(serializeBucket).sort((a, b) => a.key.localeCompare(b.key)),
      machines: machineData,
      articles: [...articleMap.values()].map(serializeBucket).sort((a, b) => b.total_meters - a.total_meters),
      stop_reasons: [...stopReasonMap.entries()]
        .map(([name, value]) => ({ name, stops: Math.round(value) }))
        .filter((item) => item.stops > 0),
      data_freshness: await reportAnalyticsService.getFreshness().catch(() => null),
    });
  } catch (error) {
    console.error('Production analytics error:', error);
    res.status(500).json({
      error: 'Failed to fetch production analytics',
      ...(process.env.NODE_ENV !== 'production' ? { details: error.message } : {}),
    });
  }
});

// Group performance analytics
router.get('/group-performance', async (req, res) => {
  const { date, shift = 'all', group = 'all' } = req.query;
  const factoryId = req.user.factory_id?._id || req.user.factory_id;
  const cacheKey = [factoryId || 'global', date || '', shift, group].join('|');
  const cached = groupPerformanceCache.get(cacheKey);

  if (cached && cached.expiresAt > Date.now()) {
    return res.json(cached.value);
  }

  try {
    let performancePromise = groupPerformanceInFlight.get(cacheKey);
    if (!performancePromise) {
      performancePromise = Promise.all([
        getOperationalRows({ date, shift, factory_id: factoryId }),
        factoryId
          ? Loom.find({ factory_id: factoryId }, 'loom_number loom_group assigned_weaver_id')
            .populate('assigned_weaver_id', 'name')
          : Promise.resolve([]),
      ]).then(([currentLooms, dbLooms]) => {
        const loomMap = getGroupPerformanceLoomMap(dbLooms);
        const machineData = [];
        const groupMap = {};

        currentLooms.forEach((loom) => {
          const dbLoom = getGroupPerformanceLoomKey(loom.loom_number)
            .map((key) => loomMap.get(key))
            .find(Boolean);
          const loomGroup = getMachineGroup(dbLoom, loom.serial);

          if (group !== 'all' && loomGroup !== group) return;

          const mData = {
            group: loomGroup,
            machine: loom.loom_number,
            weaver: dbLoom?.assigned_weaver_id?.name || 'Unassigned',
            efficiency: loom.efficiency,
            stops: loom.stops,
            fabric: Math.round(loom.meters)
          };

          machineData.push(mData);

          if (!groupMap[loomGroup]) {
            groupMap[loomGroup] = { name: loomGroup, totalEfficiency: 0, count: 0, totalStops: 0, fabricLength: 0 };
          }
          groupMap[loomGroup].totalEfficiency += Number(loom.efficiency) || 0;
          groupMap[loomGroup].count += 1;
          groupMap[loomGroup].totalStops += Number(loom.stops) || 0;
          groupMap[loomGroup].fabricLength += Math.round(Number(loom.meters) || 0);
        });

        const groups = Object.values(groupMap).map((item) => ({
          name: item.name,
          avgEfficiency: item.count > 0 ? Math.round((item.totalEfficiency / item.count) * 10) / 10 : 0,
          totalStops: item.totalStops,
          fabricLength: item.fabricLength
        }));

        return { groups, machines: machineData };
      });
      groupPerformanceInFlight.set(cacheKey, performancePromise);
    }

    const value = await performancePromise;
    groupPerformanceCache.set(cacheKey, {
      value,
      expiresAt: Date.now() + GROUP_PERFORMANCE_CACHE_TTL_MS,
    });
    res.json({ ...value, data_freshness: await reportAnalyticsService.getFreshness().catch(() => null) });
  } catch (error) {
    console.error('Group performance error:', error);
    res.status(500).json({ error: 'Failed to fetch group performance' });
  } finally {
    groupPerformanceInFlight.delete(cacheKey);
  }
});

// Long stops analytics
router.get('/long-stops', async (req, res) => {
  try {
    const { date, shift, start_date, end_date } = req.query;
    const longStops = await reportAnalyticsService.getLongStopSummaryRows({
      date,
      shift,
      startDate: start_date,
      endDate: end_date,
    });
    
    // Group by reason
    const reasonMap = {};
    longStops.forEach(ls => {
      const reason = ls.reason;
      if (!reasonMap[reason]) {
        reasonMap[reason] = { _id: reason, count: 0, total_duration: 0 };
      }
      reasonMap[reason].count += 1;
      reasonMap[reason].total_duration += ls.duration_minutes;
    });

    const byReason = Object.values(reasonMap);

    const costPerMinute = Math.max(0, Number(req.query.downtime_cost_per_minute || 0));
    byReason.forEach((item) => {
      item.total_cost = Math.round(item.total_duration * costPerMinute * 100) / 100;
    });
    const maintenanceMap = {};
    longStops.forEach((stop) => {
      const key = stop.loom_number;
      maintenanceMap[key] ||= { loom_number: key, event_count: 0, downtime_minutes: 0, top_reasons: {} };
      maintenanceMap[key].event_count += 1;
      maintenanceMap[key].downtime_minutes += Number(stop.duration_minutes) || 0;
      maintenanceMap[key].top_reasons[stop.reason] = (maintenanceMap[key].top_reasons[stop.reason] || 0) + 1;
    });
    const maintenanceAnalytics = Object.values(maintenanceMap).map((item) => ({
      ...item,
      downtime_cost: Math.round(item.downtime_minutes * costPerMinute * 100) / 100,
      top_reason: Object.entries(item.top_reasons).sort((a, b) => b[1] - a[1])[0]?.[0] || null,
    })).sort((a, b) => b.downtime_minutes - a.downtime_minutes);

    res.json({
      long_stops: longStops,
      by_reason: byReason,
      downtime_cost_per_minute: costPerMinute,
      total_downtime_cost: Math.round(longStops.reduce((sum, stop) => sum + (Number(stop.duration_minutes) || 0), 0) * costPerMinute * 100) / 100,
      maintenance_analytics: maintenanceAnalytics,
      data_freshness: await reportAnalyticsService.getFreshness().catch(() => null),
    });
  } catch (error) {
    console.error('Long stops analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch long stops analytics' });
  }
});

// Weaver analytics
router.get('/weavers', async (req, res) => {
  try {
    const { date, shift } = req.query;
    const factoryId = req.user.factory_id?._id || req.user.factory_id;
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required to view analytics' });

    const weaverAnalytics = await getOverviewRows({ factoryId, date, shift });
    res.json({ weaver_analytics: weaverAnalytics, source: 'public.daily_shift_summary', data_freshness: await reportAnalyticsService.getFreshness().catch(() => null) });
  } catch (error) {
    console.error('Weaver analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch weaver analytics' });
  }
});

// Read-model freshness is intentionally lightweight so dashboards can poll it
// without re-running any production aggregation.
router.get('/freshness', async (req, res) => {
  try {
    res.json({ data_freshness: await reportAnalyticsService.getFreshness() });
  } catch (error) {
    console.error('Analytics freshness error:', error);
    res.status(500).json({ error: 'Failed to fetch analytics freshness' });
  }
});

// Hourly environment trend with stoppage correlation. Both sides of the
// response are read from their pre-aggregated tables in one SQL query.
router.get('/aircon-trends', async (req, res) => {
  try {
    const { start_date, end_date, hours = 24 } = req.query;
    const trends = await reportAnalyticsService.getAirconTrendCorrelation({ startDate: start_date, endDate: end_date, hours });
    res.json({ trends, aircon_trends: trends, data_freshness: await reportAnalyticsService.getFreshness().catch(() => null) });
  } catch (error) {
    console.error('Aircon trends analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch aircon trends' });
  }
});

// Current order snapshots are already one row per loom, so the endpoint adds
// client-friendly progress and schedule fields without reading raw order JSON.
router.get('/order-progress', async (req, res) => {
  try {
    const orders = await operationalReadModelService.getCurrentOrders();
    const enriched = orders.map((order) => {
      const target = Number(order.setorderlength) || 0;
      const produced = Number(order.actualorderlength) || 0;
      const completion = target > 0 ? Math.min(100, Math.max(0, (produced / target) * 100)) : 0;
      return {
        ...order,
        completion_percentage: Math.round(completion * 10) / 10,
        remaining_length: Math.max(0, target - produced),
        eta_delay_prediction: {
          status: completion >= 100 ? 'completed' : 'unknown',
          delay_minutes: null,
          reason: 'The current order snapshot does not include a target completion timestamp',
        },
      };
    });
    res.json({
      orders: enriched,
      summary: {
        total_orders: enriched.length,
        completed_orders: enriched.filter((order) => order.completion_percentage >= 100).length,
        average_completion_percentage: enriched.length
          ? Math.round(enriched.reduce((sum, order) => sum + order.completion_percentage, 0) / enriched.length * 10) / 10
          : 0,
      },
      source: 'public.live_data',
      data_freshness: await reportAnalyticsService.getFreshness().catch(() => null),
    });
  } catch (error) {
    console.error('Order progress analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch order progress analytics' });
  }
});

router.get('/shift-comparison', async (req, res) => {
  try {
    const { date, start_date, end_date, shift = 'all' } = req.query;
    const rows = await operationalReadModelService.getPerformanceRows({ date, startDate: start_date, endDate: end_date, shift });
    const shifts = {};
    rows.forEach((row) => {
      const key = normalizeShift(row.shift);
      shifts[key] ||= { shift: key, total_picks: 0, total_meters: 0, total_stops: 0, efficiencies: [], running_seconds: 0, machines: new Set() };
      const target = shifts[key];
      target.total_picks += Number(row.picks) || 0;
      target.total_meters += Number(row.meters) || 0;
      target.total_stops += Number(row.stops) || 0;
      target.running_seconds += Number(row.runningtime) || 0;
      target.machines.add(row.machine);
      if (Number(row.efficiency) > 0) target.efficiencies.push(Number(row.efficiency));
    });
    const comparison = Object.values(shifts).map((item) => ({
      shift: item.shift,
      total_picks: Math.round(item.total_picks),
      total_meters: Math.round(item.total_meters * 10) / 10,
      total_stops: Math.round(item.total_stops),
      avg_efficiency: item.efficiencies.length ? Math.round(item.efficiencies.reduce((sum, value) => sum + value, 0) / item.efficiencies.length * 10) / 10 : 0,
      run_hours: Math.round(item.running_seconds / 3600 * 10) / 10,
      active_machines: item.machines.size,
    })).sort((a, b) => a.shift.localeCompare(b.shift));
    res.json({ shift_comparison: comparison, source: 'public.daily_shift_summary', data_freshness: await reportAnalyticsService.getFreshness().catch(() => null) });
  } catch (error) {
    console.error('Shift comparison analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch shift comparison analytics' });
  }
});

router.get('/operator-efficiency', async (req, res) => {
  try {
    const { date, start_date, end_date, shift = 'all', machine = 'all' } = req.query;
    const rows = await operationalReadModelService.getPerformanceRows({ date, startDate: start_date, endDate: end_date, shift, machine });
    const efficiency = rows.map((row) => ({
      operator: null,
      operator_key: `${normalizeShift(row.shift)}:${row.machine}`,
      shift: normalizeShift(row.shift),
      machine: row.machine,
      loom_number: row.loom_number,
      article: row.article,
      operator_efficiency: Number(row.weavereff) || 0,
      running_efficiency: Number(row.running_efficiency) || 0,
      total_picks: Number(row.picks) || 0,
      total_stops: Number(row.stops) || 0,
    }));
    res.json({ operator_efficiency: efficiency, source: 'public.daily_shift_summary', data_freshness: await reportAnalyticsService.getFreshness().catch(() => null) });
  } catch (error) {
    console.error('Operator efficiency analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch operator efficiency analytics' });
  }
});

module.exports = router;
