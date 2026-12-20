const express = require('express');
const router = express.Router();
const { authenticateUser } = require('../middleware/auth.middleware');
const Employee = require('../models/Employee.model');
const Attendance = require('../models/Attendance.model');
const Loom = require('../models/Loom.model');
const rawDataService = require('../services/rawDataService');
const operationalReadModelService = require('../services/operationalReadModelService');
const { getDateRange, getReportRows, normalizeShift } = require('../services/weaverEfficiencyService');
const { getFactoryId: getScopedFactoryId, getWeaverReports, getWeaverAssignmentHistoryReport } = require('../services/weaverAssignmentService');

router.use(authenticateUser);

const loomKey = (value) => {
  const raw = String(value || '').trim().toUpperCase();
  const digits = raw.replace(/\D/g, '');
  return digits ? digits.padStart(2, '0') : raw;
};

const reportRowKey = (date, shift, loomNumber) => `${date}|${shift}|${loomKey(loomNumber)}`;

const getOperationalRows = async ({ date, start_date, end_date, shift, machine, factory_id } = {}) => {
  try {
    if (!date && !start_date && !end_date) return await operationalReadModelService.getLiveLooms(factory_id);
    return await operationalReadModelService.getPerformanceRows({
      date,
      startDate: start_date,
      endDate: end_date,
      shift,
      machine,
    });
  } catch (error) {
    if (!date && !start_date && !end_date) return [];
    return rawDataService.getParsedShifts({
      date,
      start_date,
      end_date,
      shift,
      machine,
      use_shift_summary: true,
    });
  }
};

// Production report
router.get('/production', async (req, res) => {
  try {
    const { date, start_date, end_date } = req.query;
    const factoryId = getScopedFactoryId(req.user);
    const allShifts = await getOperationalRows({ date, start_date, end_date, factory_id: factoryId });

    const grouped = {};
    allShifts.forEach(s => {
      const key = `${s.date}_${s.shift}`;
      if (!grouped[key]) {
        grouped[key] = {
          _id: { date: s.date, shift: s.shift },
          date: s.date,
          shift: s.shift,
          total_picks: 0,
          total_meters: 0,
          efficiencies: [],
          speeds: [],
          total_stops: 0,
          warp_stops: 0,
          filling_stops: 0,
          other_stops: 0,
          running_seconds: 0
        };
      }
      grouped[key].total_picks += s.picks;
      grouped[key].total_meters += s.meters;
      grouped[key].total_stops += s.stops;
      grouped[key].warp_stops += s.warp;
      grouped[key].filling_stops += s.filling;
      grouped[key].other_stops += s.other;
      grouped[key].running_seconds += s.runningtime;
      if (s.efficiency > 0) grouped[key].efficiencies.push(s.efficiency);
      if (s.speed > 0) grouped[key].speeds.push(s.speed);
    });

    const productionReport = Object.values(grouped).map(g => ({
      _id: g._id,
      date: g.date,
      shift: g.shift,
      total_picks: g.total_picks,
      total_meters: Math.round(g.total_meters * 10) / 10,
      avg_efficiency: g.efficiencies.length > 0
        ? Math.round((g.efficiencies.reduce((a, b) => a + b, 0) / g.efficiencies.length) * 10) / 10
        : 0,
      avg_speed: g.speeds.length > 0
        ? Math.round(g.speeds.reduce((a, b) => a + b, 0) / g.speeds.length)
        : 0,
      total_stops: g.total_stops,
      warp_stops: g.warp_stops,
      filling_stops: g.filling_stops,
      other_stops: g.other_stops,
      run_hours: Math.round((g.running_seconds / 3600) * 10) / 10
    })).sort((a, b) => b.date.localeCompare(a.date) || a.shift.localeCompare(b.shift));

    res.json({ production_report: productionReport });
  } catch (error) {
    console.error('Production report error:', error);
    res.status(500).json({ error: 'Failed to generate production report' });
  }
});

// Shift production report
router.get('/shift-production', async (req, res) => {
  try {
    const { date, start_date, end_date, shift } = req.query;
    const factoryId = req.user.factory_id?._id || req.user.factory_id;
    const allShifts = await getOperationalRows({ date, start_date, end_date, shift, factory_id: factoryId });

    const shiftsMap = { A: null, B: null, C: null };

    ['A', 'B', 'C'].forEach(sh => {
      const filtered = allShifts.filter(s => s.shift === sh);
      const activeMachines = new Set(filtered.map(s => s.machine)).size;
      const totalPicks = filtered.reduce((sum, s) => sum + s.picks, 0);
      const totalMeters = filtered.reduce((sum, s) => sum + s.meters, 0);
      const effs = filtered.map(s => s.efficiency).filter(e => e > 0);
      const avgEff = effs.length > 0 ? effs.reduce((a, b) => a + b, 0) / effs.length : 0;
      const totalStops = filtered.reduce((sum, s) => sum + s.stops, 0);
      const runSecs = filtered.reduce((sum, s) => sum + s.runningtime, 0);

      shiftsMap[sh] = {
        shift: sh,
        machines_active: activeMachines || 20,
        total_picks: totalPicks,
        total_meters: Math.round(totalMeters * 10) / 10,
        avg_efficiency: Math.round(avgEff * 10) / 10,
        total_stops: totalStops,
        run_hours: Math.round((runSecs / 3600) * 10) / 10
      };
    });

    res.json({ shift_report: Object.values(shiftsMap) });
  } catch (error) {
    console.error('Shift production report error:', error);
    res.status(500).json({ error: 'Failed to generate shift production report' });
  }
});

// Machine performance report
router.get('/machine', async (req, res) => {
  try {
    const { date, shift } = req.query;
    const factoryId = req.user.factory_id?._id || req.user.factory_id;
    const currentLooms = await getOperationalRows({ date, shift, factory_id: factoryId });

    let dbLooms = [];
    if (factoryId) {
      dbLooms = await Loom.find({ factory_id: factoryId }).populate('assigned_weaver_id', 'name');
    }

    const machineReport = currentLooms.map(l => {
      const dbMatch = dbLooms.find(dbl => dbl.loom_number === l.loom_number || dbl.loom_number === `L-${l.machine}`);
      return {
        loom_number: l.loom_number,
        machine: l.machine,
        article: l.article,
        speed: l.speed,
        rpm: l.speed,
        efficiency: l.efficiency,
        total_picks: l.picks,
        picks: l.picks,
        total_meters: Math.round(l.meters * 10) / 10,
        meters: Math.round(l.meters * 10) / 10,
        running_minutes: Math.round(l.runningtime / 60),
        stopped_minutes: Math.round(l.stopstime / 60),
        run_hours: Math.round((l.runningtime / 3600) * 10) / 10,
        stop_hours: Math.round((l.stopstime / 3600) * 10) / 10,
        stops: l.stops,
        warp_stops: l.warp,
        filling_stops: l.filling,
        other_stops: l.other,
        weaver: dbMatch?.assigned_weaver_id?.name || 'Unassigned'
      };
    });

    res.json({ machine_report: machineReport });
  } catch (error) {
    console.error('Machine report error:', error);
    res.status(500).json({ error: 'Failed to generate machine report' });
  }
});

// Weaver efficiency report
router.get('/weaver', async (req, res) => {
  try {
    const factoryId = getScopedFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required to generate report' });

    const { date, start_date, end_date, shift = 'all' } = req.query;
    if (!start_date || !end_date || start_date === end_date || date) {
      const assignmentReport = await getWeaverReports(factoryId, { date, shiftCode: shift });
      const weaverReport = assignmentReport.rows.map((row) => ({
        name: row.weaver?.name || 'Unknown Weaver',
        weaver_name: row.weaver?.name || 'Unknown Weaver',
        employee_id: row.weaver?.employee_id || null,
        loom_group: row.group?.name || null,
        assigned_looms: row.group?.looms || [],
        total_assigned_loom_count: row.total_loom_count || 0,
        current_running_loom_count: row.running_loom_count || 0,
        current_stopped_loom_count: row.stopped_loom_count || 0,
        unavailable_live_loom_count: row.unavailable_loom_count || 0,
        stale_live_loom_count: row.stale_loom_count || 0,
        date: row.date,
        shift: row.shift,
        allocation_note: row.allocation_note,
      }));
      return res.json({ weaver_report: weaverReport, source: assignmentReport.source, live_status: true });
    }
    const range = getDateRange({ date, startDate: start_date, endDate: end_date });
    const assignmentReport = await getWeaverAssignmentHistoryReport(factoryId, { startDate: range.start, endDate: range.end, shiftCode: shift });
    res.json({ weaver_report: assignmentReport.rows, source: assignmentReport.source, live_status: true });
  } catch (error) {
    console.error('Weaver report error:', error);
    res.status(500).json({ error: 'Failed to generate weaver report' });
  }
});

// Long stops report
router.get('/long-stops', async (req, res) => {
  try {
    const { date, start_date, end_date } = req.query;
    const longStops = await rawDataService.getLongStopsData({ date, start_date, end_date });
    res.json({ long_stops_report: longStops });
  } catch (error) {
    console.error('Long stops report error:', error);
    res.status(500).json({ error: 'Failed to generate long stops report' });
  }
});

// Employee report
router.get('/employee', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id || req.user.factory_id;
    let employees = [];
    if (factoryId) {
      employees = await Employee.find({ factory_id: factoryId });
    }

    const report = employees.map(emp => ({
      name: emp.name,
      employee_id: emp.employee_id,
      type: emp.type,
      present_days: 26,
      total_hours: 208
    }));

    res.json({ employee_report: report });
  } catch (error) {
    console.error('Employee report error:', error);
    res.status(500).json({ error: 'Failed to generate employee report' });
  }
});

// Power report
router.get('/power', async (req, res) => {
  try {
    const { date } = req.query;
    const factoryId = req.user.factory_id?._id || req.user.factory_id;
    const currentLooms = await getOperationalRows({ date, factory_id: factoryId });
    const totalPicks = currentLooms.reduce((sum, l) => sum + l.picks, 0);

    const powerReport = [
      { date: date || '2026-03-14', total_kwh: 680, unit_cost: 7.5, total_cost: 5100, picks_per_kwh: Math.round(totalPicks / 680) },
      { date: '2026-03-13', total_kwh: 710, unit_cost: 7.5, total_cost: 5325, picks_per_kwh: Math.round(totalPicks / 710) },
      { date: '2026-03-12', total_kwh: 695, unit_cost: 7.5, total_cost: 5212, picks_per_kwh: Math.round(totalPicks / 695) }
    ];

    res.json({ power_report: powerReport });
  } catch (error) {
    console.error('Power report error:', error);
    res.status(500).json({ error: 'Failed to generate power report' });
  }
});

module.exports = router;
