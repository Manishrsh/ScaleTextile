const express = require('express');
const router = express.Router();
const { authenticateUser } = require('../middleware/auth.middleware');
const Alert = require('../models/Alert.model');
const Loom = require('../models/Loom.model');
const LoomGroup = require('../models/LoomGroup.model');
const Employee = require('../models/Employee.model');
const operationalReadModelService = require('../services/operationalReadModelService');
const reportAnalyticsService = require('../services/reportAnalyticsService');
const rawDataService = require('../services/rawDataService');
const { normalizeMachine } = require('../services/simplifiedReadModelService');

const sameMachine = (left, right) => {
  const leftKey = normalizeMachine(left);
  return leftKey !== null && leftKey === normalizeMachine(right);
};

router.use(authenticateUser);

// Dashboard Overview
router.get('/overview', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?.id ?? req.user.factory_id?._id ?? req.user.factory_id;

    // Prefer the current read model, but keep the dashboard available while
    // that model is empty or the migration is not fully rolled out.
    let currentLooms;
    try {
      currentLooms = await operationalReadModelService.getLiveLooms(factoryId);
    } catch (error) {
      currentLooms = [];
    }
    if (!currentLooms.length) {
      currentLooms = await rawDataService.getLatestLiveShifts();
    }

    let [dbLooms, groups, longStopsRaw, airconInfo, alerts, freshness, powerSummary, hourlyEfficiency] = await Promise.all([
      factoryId
        ? Loom.find({ factory_id: factoryId }).populate('assigned_weaver_id', 'name employee_id')
        : Promise.resolve([]),
      factoryId
        ? LoomGroup.find({ factory_id: factoryId })
            .populate('assigned_employee_id', 'name employee_id')
            .populate('looms', 'loom_number')
        : Promise.resolve([]),
      reportAnalyticsService.getLongStopSummaryRows(),
      rawDataService.getAirconData(),
      factoryId
        ? Alert.find({ factory_id: factoryId, is_resolved: false })
            .sort({ created_at: -1 })
            .limit(10)
            .populate('loom_id compressor_id')
        : Promise.resolve([]),
      reportAnalyticsService.getFreshness().catch(() => null),
        reportAnalyticsService.getDashboardPowerSummary(factoryId),
        reportAnalyticsService.getHourlyEfficiencyRows(factoryId),
    ]);

    const loomMap = factoryId
      ? currentLooms.filter((loom) => dbLooms.some((dbLoom) => (
        sameMachine(dbLoom.loom_number, loom.machine || loom.loom_number)
      )))
      : currentLooms;

    const totalCount = loomMap.length;
    const runningCount = loomMap.filter(l => l.status === 'running').length;
    const stoppedCount = totalCount - runningCount;

    const totalPicks = loomMap.reduce((sum, log) => sum + (log.picks || 0), 0);
    const totalMeters = loomMap.reduce((sum, log) => sum + (log.meters || 0), 0);
    const totalStops = loomMap.reduce((sum, log) => sum + (log.stops || 0), 0);
    const avgEfficiency = loomMap.length > 0
      ? loomMap.reduce((sum, log) => sum + (log.efficiency || 0), 0) / loomMap.length
      : 0;
    const avgSpeed = loomMap.length > 0
      ? loomMap.reduce((sum, log) => sum + (log.speed || 0), 0) / loomMap.length
      : 0;

    const groupsWithLooms = groups.length ? groups : [...new Set(dbLooms.map((loom) => loom.loom_group).filter(Boolean))]
      .map((name) => ({ name, looms: dbLooms.filter((loom) => loom.loom_group === name) }));
    const loomGroupDetails = groupsWithLooms.map((group) => {
      const memberIds = new Set((group.looms || []).map((loom) => Number(loom.id ?? loom._id)));
      const groupLiveLooms = loomMap.filter((liveLoom) => {
        const dbLoom = dbLooms.find((loom) => sameMachine(loom.loom_number, liveLoom.machine || liveLoom.loom_number));
        return dbLoom && memberIds.has(Number(dbLoom.id ?? dbLoom._id));
      });
      return {
        liveCount: groupLiveLooms.length,
        metrics: {
          group: group.name,
          fabricLength: Math.round(groupLiveLooms.reduce((sum, loom) => sum + (loom.meters || 0), 0) * 10) / 10,
          efficiency: groupLiveLooms.length
            ? Math.round((groupLiveLooms.reduce((sum, loom) => sum + (loom.efficiency || 0), 0) / groupLiveLooms.length) * 10) / 10
            : 0,
        },
      };
    });
    const loomGroupProduction = loomGroupDetails.map((detail) => detail.metrics);
    const groupsWithLiveData = loomGroupDetails.filter((detail) => detail.liveCount > 0).map((detail) => detail.metrics);
    const worstGroup = groupsWithLiveData.length
      ? groupsWithLiveData.reduce((worst, group) => group.efficiency < worst.efficiency ? group : worst).group
      : null;

    // Article insights
    const articleMap = {};
    loomMap.forEach(l => {
      const art = l.article || 'General';
      if (!articleMap[art]) articleMap[art] = { article: art, fabricLength: 0, picks: 0, count: 0 };
      articleMap[art].fabricLength += (l.meters || 0);
      articleMap[art].picks += (l.picks || 0);
      articleMap[art].count += 1;
    });
    const articleInsights = Object.values(articleMap).map(a => ({
      ...a,
      fabricLength: Math.round(a.fabricLength * 10) / 10
    })).sort((a, b) => b.fabricLength - a.fabricLength);

    // Weaver insights
    const liveWeaverIds = [...new Set(loomMap
      .filter((loom) => loom.weaver_id != null)
      .map((loom) => Number(loom.weaver_id))
      .filter(Number.isInteger))];
    const liveWeavers = factoryId && liveWeaverIds.length
      ? await Employee.find({ factory_id: factoryId, id: { $in: liveWeaverIds } })
      : [];
    const liveWeaverById = new Map(liveWeavers.map((weaver) => [Number(weaver.id ?? weaver._id), weaver]));
    const weaverMap = {};
    loomMap.forEach((loom) => {
      const dbLoom = dbLooms.find((item) => sameMachine(item.loom_number, loom.machine || loom.loom_number));
      const weaver = liveWeaverById.get(Number(loom.weaver_id)) || dbLoom?.assigned_weaver_id;
      if (!weaver?.name) return;
      const key = String(weaver.id ?? weaver._id ?? weaver.name);
      if (!weaverMap[key]) weaverMap[key] = { weaver: weaver.name, efficiencySum: 0, count: 0 };
      weaverMap[key].efficiencySum += loom.efficiency || 0;
      weaverMap[key].count += 1;
    });
    const weaverInsights = Object.values(weaverMap).map(w => ({
      weaver: w.weaver,
      efficiency: Math.round((w.efficiencySum / w.count) * 10) / 10
    })).sort((a, b) => b.efficiency - a.efficiency);

    const factoryLongStops = longStopsRaw.filter((stop) => (
      !factoryId || dbLooms.some((loom) => sameMachine(loom.loom_number, stop.machine || stop.loom_number))
    ));
    const topLongStops = factoryLongStops.map(ls => ({
      loomNumber: ls.loom_number,
      loomId: dbLooms.find((loom) => sameMachine(loom.loom_number, ls.machine || ls.loom_number))?._id || null,
      duration: ls.duration_minutes,
      reason: ls.reason,
      weaver: dbLooms.find((loom) => sameMachine(loom.loom_number, ls.machine || ls.loom_number))?.assigned_weaver_id?.name || null,
      date: ls.date
    })).sort((a, b) => b.duration - a.duration).slice(0, 10);

    const activeLongStopsCount = factoryLongStops.length;
    const offlineCount = loomMap.filter(l => l.status === 'offline').length;

    const powerAlerts = alerts.filter((alert) => String(alert.type || '').toLowerCase().includes('power')).length;

    res.json({
      totalFabricProduced: Math.round(totalMeters * 10) / 10,
      avgEfficiency: Math.round(avgEfficiency * 10) / 10,
      totalStops,
      worstGroup,
      totalFactorykWh: powerSummary.totalFactorykWh,
      loomkWh: powerSummary.loomkWh,
      compressorkWh: powerSummary.compressorkWh,
      alertsSummary: {
        longStops: activeLongStopsCount,
        loomOffline: offlineCount,
        powerAlerts
      },
      loomGroupProduction,
      articleInsights,
      weaverInsights,
      hourlyEfficiency,
      topLongStops,
      powerData: powerSummary.powerData,
      looms: loomMap,
      loom_stats: { total: totalCount, running: runningCount, stopped: stoppedCount, offline: offlineCount },
      production: {
        total_picks: totalPicks,
        total_meters: Math.round(totalMeters * 10) / 10,
        avg_efficiency: Math.round(avgEfficiency * 100) / 100,
        avg_speed: Math.round(avgSpeed)
      },
      humidity: { ambient: airconInfo.avg_humidity, aircon: airconInfo.aircon },
      alerts: alerts.map(a => ({
        type: a.type,
        severity: a.severity,
        message: a.message,
        created_at: a.created_at,
        loom: a.loom || a.loom_id?.loom_number
      })),
      data_freshness: freshness
    });
  } catch (error) {
    console.error('Dashboard overview error:', error);
    res.status(500).json({ error: 'Failed to fetch dashboard data' });
  }
});

// Today vs Yesterday Comparison
router.get('/comparison', async (req, res) => {
  try {
    let currentLooms;
    try {
      currentLooms = await operationalReadModelService.getLiveLooms(req.user.factory_id?._id || req.user.factory_id);
    } catch (error) {
      currentLooms = [];
    }

    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    let pastLooms;
    try {
      pastLooms = await operationalReadModelService.getPerformanceRows({ date: yesterday });
    } catch (error) {
      pastLooms = [];
    }

    const todayPicks = currentLooms.reduce((sum, log) => sum + (log.picks || 0), 0);
    const yesterdayPicks = pastLooms.reduce((sum, log) => sum + (log.picks || 0), 0);

    const todayMeters = currentLooms.reduce((sum, log) => sum + (log.meters || 0), 0);
    const yesterdayMeters = pastLooms.reduce((sum, log) => sum + (log.meters || 0), 0);

    const todayEfficiency = currentLooms.length > 0
      ? currentLooms.reduce((sum, log) => sum + (log.efficiency || 0), 0) / currentLooms.length
      : 0;
    const yesterdayEfficiency = pastLooms.length > 0
      ? pastLooms.reduce((sum, log) => sum + (log.efficiency || 0), 0) / pastLooms.length
      : 0;

    const freshness = await reportAnalyticsService.getFreshness().catch(() => null);
    res.json({
      today: {
        picks: todayPicks,
        meters: Math.round(todayMeters * 10) / 10,
        efficiency: Math.round(todayEfficiency * 100) / 100
      },
      yesterday: {
        picks: yesterdayPicks,
        meters: Math.round(yesterdayMeters * 10) / 10,
        efficiency: Math.round(yesterdayEfficiency * 100) / 100
      },
      change: {
        picks: todayPicks - yesterdayPicks,
        meters: Math.round((todayMeters - yesterdayMeters) * 10) / 10,
        efficiency: Math.round((todayEfficiency - yesterdayEfficiency) * 100) / 100
      },
      data_freshness: freshness
    });
  } catch (error) {
    console.error('Comparison error:', error);
    res.status(500).json({ error: 'Failed to fetch comparison data' });
  }
});

// Live Status
router.get('/live', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id || req.user.factory_id;
    let currentLooms;
    try {
      currentLooms = await operationalReadModelService.getLiveLooms(req.user.factory_id?._id || req.user.factory_id);
    } catch (error) {
      currentLooms = [];
    }

    let dbLooms = [];
    if (factoryId) {
      dbLooms = await Loom.find({ factory_id: factoryId }).populate('assigned_weaver_id', 'name');
    }

    const loomData = currentLooms.map(l => {
      const dbMatch = dbLooms.find(dbl => dbl.loom_number === l.loom_number || dbl.loom_number === `L-${l.machine}`);
      return {
        _id: dbMatch?._id || `m-${l.machine}`,
        loom_number: l.loom_number,
        machine: l.machine,
        serial: l.serial,
        status: l.status,
        rpm: l.speed,
        speed: l.speed,
        efficiency: l.efficiency,
        current_picks: l.picks,
        picks: l.picks,
        meters: l.meters,
        _length: l._length,
        article: l.article,
        shift: l.shift,
        stops: l.stops,
        weaver: dbMatch?.assigned_weaver_id?.name || 'Unassigned',
        last_online: new Date()
      };
    });

    res.json({ looms: loomData, data_freshness: await reportAnalyticsService.getFreshness().catch(() => null) });
  } catch (error) {
    console.error('Live data error:', error);
    res.status(500).json({ error: 'Failed to fetch live data' });
  }
});

module.exports = router;
