const express = require('express');
const router = express.Router();
const { authenticateUser } = require('../middleware/auth.middleware');
const Loom = require('../models/Loom.model');
const Employee = require('../models/Employee.model');
const rawDataService = require('../services/rawDataService');

router.use(authenticateUser);

// Production analytics
router.get('/production', async (req, res) => {
  try {
    const { date, start_date, end_date } = req.query;
    const allShifts = await rawDataService.getParsedShifts({ date, start_date, end_date });
    
    // Group by date
    const dateMap = {};
    allShifts.forEach(shift => {
      const dateKey = shift.date;
      if (!dateMap[dateKey]) {
        dateMap[dateKey] = {
          _id: dateKey,
          total_picks: 0,
          total_meters: 0,
          efficiencies: [],
          speeds: [],
          total_stops: 0,
          warp_stops: 0,
          filling_stops: 0,
          other_stops: 0
        };
      }
      dateMap[dateKey].total_picks += shift.picks;
      dateMap[dateKey].total_meters += shift.meters;
      dateMap[dateKey].total_stops += shift.stops;
      dateMap[dateKey].warp_stops += shift.warp;
      dateMap[dateKey].filling_stops += shift.filling;
      dateMap[dateKey].other_stops += shift.other;
      if (shift.efficiency > 0) dateMap[dateKey].efficiencies.push(shift.efficiency);
      if (shift.speed > 0) dateMap[dateKey].speeds.push(shift.speed);
    });

    const dailyProduction = Object.values(dateMap).map(d => ({
      _id: d._id,
      total_picks: d.total_picks,
      total_meters: Math.round(d.total_meters * 10) / 10,
      avg_efficiency: d.efficiencies.length > 0
        ? Math.round((d.efficiencies.reduce((a, b) => a + b, 0) / d.efficiencies.length) * 100) / 100
        : 0,
      avg_rpm: d.speeds.length > 0
        ? Math.round(d.speeds.reduce((a, b) => a + b, 0) / d.speeds.length)
        : 0,
      total_stops: d.total_stops,
      warp_stops: d.warp_stops,
      filling_stops: d.filling_stops,
      other_stops: d.other_stops
    })).sort((a, b) => a._id.localeCompare(b._id));

    res.json({ production: dailyProduction });
  } catch (error) {
    console.error('Production analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch production analytics' });
  }
});

// Group performance analytics
router.get('/group-performance', async (req, res) => {
  try {
    const { date, shift, group } = req.query;
    const currentLooms = await rawDataService.getParsedShifts({ date, shift });

    const factoryId = req.user.factory_id?._id || req.user.factory_id;
    let dbLooms = [];
    if (factoryId) {
      dbLooms = await Loom.find({ factory_id: factoryId }).populate('assigned_weaver_id', 'name');
    }

    const machineData = [];
    const groupMap = {};

    currentLooms.forEach(l => {
      const dbLoom = dbLooms.find(dbl => dbl.loom_number === l.loom_number || dbl.loom_number === `L-${l.machine}`);
      const loomGroup = dbLoom?.loom_group || (l.serial <= 5 ? 'Group 1' : l.serial <= 10 ? 'Group 2' : l.serial <= 15 ? 'Group 3' : 'Group 4');

      if (group && group !== 'all' && loomGroup !== group) return;

      const mData = {
        group: loomGroup,
        machine: l.loom_number,
        weaver: dbLoom?.assigned_weaver_id?.name || 'Unassigned',
        efficiency: l.efficiency,
        stops: l.stops,
        fabric: Math.round(l.meters)
      };

      machineData.push(mData);

      if (!groupMap[loomGroup]) {
        groupMap[loomGroup] = { name: loomGroup, totalEfficiency: 0, count: 0, totalStops: 0, fabricLength: 0 };
      }
      groupMap[loomGroup].totalEfficiency += l.efficiency;
      groupMap[loomGroup].count += 1;
      groupMap[loomGroup].totalStops += l.stops;
      groupMap[loomGroup].fabricLength += Math.round(l.meters);
    });

    const groupData = Object.values(groupMap).map(g => ({
      name: g.name,
      avgEfficiency: g.count > 0 ? Math.round((g.totalEfficiency / g.count) * 10) / 10 : 0,
      totalStops: g.totalStops,
      fabricLength: g.fabricLength
    }));

    res.json({ groups: groupData, machines: machineData });
  } catch (error) {
    console.error('Group performance error:', error);
    res.status(500).json({ error: 'Failed to fetch group performance' });
  }
});

// Long stops analytics
router.get('/long-stops', async (req, res) => {
  try {
    const { date, shift, start_date, end_date } = req.query;
    const longStops = await rawDataService.getLongStopsData({ date, shift, start_date, end_date });
    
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

    res.json({ long_stops: longStops, by_reason: byReason });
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
    const currentLooms = await rawDataService.getParsedShifts({ date, shift });

    let weavers = [];
    if (factoryId) {
      weavers = await Employee.find({ factory_id: factoryId, type: 'weaver', is_active: true });
    }

    if (!weavers.length) {
      // Create fallback list from current machines
      const weaverAnalytics = currentLooms.map((l, i) => ({
        weaver_name: `Weaver ${(i % 5) + 1}`,
        employee_id: `EMP-00${(i % 5) + 1}`,
        shift: l.shift,
        avg_efficiency: l.efficiency,
        total_picks: l.picks,
        total_meters: Math.round(l.meters),
        total_stops: l.stops,
        run_hours: Math.round(l.runningtime / 3600)
      }));

      return res.json({ weaver_analytics: weaverAnalytics });
    }

    const weaverMap = {};
    weavers.forEach(w => {
      weaverMap[w._id.toString()] = {
        weaver_name: w.name,
        employee_id: w.employee_id,
        shift: w.shift || 'A',
        total_picks: 0,
        total_meters: 0,
        efficiencies: [],
        total_stops: 0,
        run_hours: 0
      };
    });

    res.json({ weaver_analytics: Object.values(weaverMap) });
  } catch (error) {
    console.error('Weaver analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch weaver analytics' });
  }
});

module.exports = router;
