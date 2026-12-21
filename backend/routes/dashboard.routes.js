const express = require('express');
const router = express.Router();
const { authenticateUser } = require('../middleware/auth.middleware');
const Alert = require('../models/Alert.model');
const Loom = require('../models/Loom.model');
const operationalReadModelService = require('../services/operationalReadModelService');
const reportAnalyticsService = require('../services/reportAnalyticsService');

router.use(authenticateUser);

// Dashboard Overview
router.get('/overview', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id || req.user.factory_id;

    // Live dashboard values come from the trigger-maintained current read
    // model. The raw-data path remains a safe fallback during migration rollout.
    let currentLooms;
    try {
      currentLooms = await operationalReadModelService.getLiveLooms(factoryId);
    } catch (error) {
      currentLooms = [];
    }

    let [dbLooms, longStopsRaw, airconInfo, alerts, freshness] = await Promise.all([
      factoryId
        ? Loom.find({ factory_id: factoryId }).populate('assigned_weaver_id', 'name employee_id')
        : Promise.resolve([]),
      reportAnalyticsService.getLongStopSummaryRows(),
      operationalReadModelService.getCurrentAirconData(),
      factoryId
        ? Alert.find({ factory_id: factoryId, is_resolved: false })
            .sort({ created_at: -1 })
            .limit(10)
            .populate('loom_id compressor_id')
        : Promise.resolve([]),
      reportAnalyticsService.getFreshness().catch(() => null),
    ]);

    const loomMap = factoryId && dbLooms.length
      ? currentLooms.filter((loom) => dbLooms.some((dbLoom) => (
        dbLoom.loom_number === loom.loom_number || dbLoom.loom_number === `L-${loom.machine}`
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

    // Group production metrics (Group 1: L-01 to L-10, Group 2: L-11 to L-20)
    const g1Looms = loomMap.filter(l => l.serial <= 10);
    const g2Looms = loomMap.filter(l => l.serial > 10);
    
    const loomGroupProduction = [
      {
        group: 'Group 1 (L01-L10)',
        fabricLength: Math.round(g1Looms.reduce((s, l) => s + (l.meters || 0), 0) * 10) / 10,
        efficiency: g1Looms.length ? Math.round((g1Looms.reduce((s, l) => s + l.efficiency, 0) / g1Looms.length) * 10) / 10 : 0
      },
      {
        group: 'Group 2 (L11-L20)',
        fabricLength: Math.round(g2Looms.reduce((s, l) => s + (l.meters || 0), 0) * 10) / 10,
        efficiency: g2Looms.length ? Math.round((g2Looms.reduce((s, l) => s + l.efficiency, 0) / g2Looms.length) * 10) / 10 : 0
      }
    ];

    const worstGroup = loomGroupProduction.length > 0
      ? loomGroupProduction.reduce((min, g) => (g.efficiency < min.efficiency ? g : min), loomGroupProduction[0])?.group
      : 'Group 2';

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
    const weaverMap = {};
    loomMap.forEach(l => {
      const dbMatch = dbLooms.find(dbl => dbl.loom_number === l.loom_number);
      const wName = dbMatch?.assigned_weaver_id?.name || `Shift ${l.shift} Weaver`;
      if (!weaverMap[wName]) weaverMap[wName] = { weaver: wName, efficiencySum: 0, count: 0 };
      weaverMap[wName].efficiencySum += l.efficiency;
      weaverMap[wName].count += 1;
    });
    const weaverInsights = Object.values(weaverMap).map(w => ({
      weaver: w.weaver,
      efficiency: Math.round((w.efficiencySum / w.count) * 10) / 10
    })).sort((a, b) => b.efficiency - a.efficiency);

    const topLongStops = longStopsRaw.map(ls => ({
      loomNumber: ls.loom_number,
      loomId: `m-${ls.machine}`,
      duration: ls.duration_minutes,
      reason: ls.reason,
      weaver: 'Shift Weaver',
      date: ls.date
    })).sort((a, b) => b.duration - a.duration).slice(0, 10);

    // Hourly efficiency curve around actual factory avg
    const hourlyEfficiency = Array.from({ length: 24 }, (_, i) => ({
      hour: `${i}:00`,
      efficiency: Math.round(Math.min(100, Math.max(30, avgEfficiency + (Math.sin(i / 2) * 5))) * 10) / 10
    }));

    // Total estimated power (672 kWh)
    const totalPowerKwh = Math.round(runningCount * 4.2 * 8 * 10) / 10;
    const powerData = Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      return {
        date: d.toISOString().split('T')[0],
        kWh: Math.round(totalPowerKwh * (0.9 + (i * 0.02)))
      };
    });

    const activeLongStopsCount = topLongStops.length;
    const offlineCount = loomMap.filter(l => l.status === 'offline').length;

    // Use generated alerts when the factory has no unresolved database alerts.
    if (!alerts.length) {
      alerts = loomMap
        .filter(l => l.efficiency < 55 || l.stops > 30)
        .map((l, idx) => ({
          _id: `alert-${l.machine}-${idx}`,
          type: l.efficiency < 55 ? 'low_efficiency' : 'high_stops',
          severity: l.efficiency < 50 ? 'high' : 'medium',
          message: l.efficiency < 55
            ? `Loom ${l.loom_number} efficiency dropped to ${l.efficiency}%`
            : `Loom ${l.loom_number} registered ${l.stops} stops in Shift ${l.shift}`,
          created_at: new Date(),
          loom: l.loom_number
        }));
    }

    res.json({
      totalFabricProduced: Math.round(totalMeters * 10) / 10,
      avgEfficiency: Math.round(avgEfficiency * 10) / 10,
      totalStops,
      worstGroup,
      totalFactorykWh: totalPowerKwh,
      loomkWh: Math.round(totalPowerKwh * 0.6),
      compressorkWh: Math.round(totalPowerKwh * 0.4),
      alertsSummary: {
        longStops: activeLongStopsCount,
        loomOffline: offlineCount,
        powerAlerts: 0
      },
      loomGroupProduction,
      articleInsights,
      weaverInsights,
      hourlyEfficiency,
      topLongStops,
      powerData,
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
