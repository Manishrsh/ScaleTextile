const express = require('express');
const router = express.Router();
const { authenticateUser } = require('../middleware/auth.middleware');
const Employee = require('../models/Employee.model');
const Attendance = require('../models/Attendance.model');
const Loom = require('../models/Loom.model');
const PowerLog = require('../models/PowerLog.model');
const operationalReadModelService = require('../services/operationalReadModelService');
const reportAnalyticsService = require('../services/reportAnalyticsService');
const { getDateRange, normalizeShift } = require('../services/weaverEfficiencyService');
const { getAssignments, getFactoryId: getScopedFactoryId, getWeavers } = require('../services/weaverAssignmentService');

router.use(authenticateUser);

const isValidISODate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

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
    return [];
  }
};

// Production report
router.get('/production', async (req, res) => {
  try {
    const { date, start_date, end_date } = req.query;
    const factoryId = getScopedFactoryId(req.user);
    const allShifts = date || start_date || end_date
      ? await reportAnalyticsService.getDailySummaryRows({ date, startDate: start_date, endDate: end_date })
      : await getOperationalRows({ date, start_date, end_date, factory_id: factoryId });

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

    res.json({ production_report: productionReport, data_freshness: await reportAnalyticsService.getFreshness().catch(() => null) });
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
    const allShifts = date || start_date || end_date
      ? await reportAnalyticsService.getDailySummaryRows({ date, startDate: start_date, endDate: end_date, shift })
      : await getOperationalRows({ date, start_date, end_date, shift, factory_id: factoryId });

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

    res.json({ shift_report: Object.values(shiftsMap), data_freshness: await reportAnalyticsService.getFreshness().catch(() => null) });
  } catch (error) {
    console.error('Shift production report error:', error);
    res.status(500).json({ error: 'Failed to generate shift production report' });
  }
});

// Machine performance report
router.get('/machine', async (req, res) => {
  try {
    const { date, start_date, end_date, shift } = req.query;
    const factoryId = req.user.factory_id?._id || req.user.factory_id;
    const currentLooms = await getOperationalRows({ date, start_date, end_date, shift, factory_id: factoryId });

    let dbLooms = [];
    if (factoryId) {
      dbLooms = await Loom.find({ factory_id: factoryId }).populate('assigned_weaver_id', 'name');
    }

    const machineReport = currentLooms.map(l => {
      const dbMatch = dbLooms.find(dbl => dbl.loom_number === l.loom_number || dbl.loom_number === `L-${l.machine}`);
      return {
        loom_number: l.loom_number,
        machine: l.machine,
        date: l.date,
        shift: l.shift,
        status: l.status,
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
        assigned_weaver: dbMatch?.assigned_weaver_id?.name || 'Unassigned',
        weaver: dbMatch?.assigned_weaver_id?.name || 'Unassigned'
      };
    });

    res.json({ machine_report: machineReport, data_freshness: await reportAnalyticsService.getFreshness().catch(() => null) });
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
    const range = getDateRange({ date, startDate: start_date, endDate: end_date });
    const [summaryRows, weavers, assignments] = await Promise.all([
      reportAnalyticsService.getDailySummaryRows({ date, startDate: start_date, endDate: end_date, shift }),
      getWeavers(factoryId),
      getAssignments({ factoryId, startDate: range.start, endDate: range.end, shiftKey: shift, includeInactive: true, limit: 500 }),
    ]);

    const weaverById = new Map(weavers.map((weaver) => [weaver.id, weaver]));
    const assignmentsByMachineShift = new Map();
    assignments.forEach((assignment) => {
      const key = `${assignment.machine_key}|${assignment.shift_key}`;
      assignmentsByMachineShift.set(key, [...(assignmentsByMachineShift.get(key) || []), assignment]);
    });
    const toDate = (value) => {
      if (value == null || value === '') return null;
      const parsed = new Date(value);
      return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
    };
    const resolveWeaverId = (row) => {
      const match = (assignmentsByMachineShift.get(`${row.machine}|${row.shift}`) || [])
        .filter((assignment) => {
          const from = toDate(assignment.effective_from);
          const to = toDate(assignment.effective_to);
          return from && from <= row.date && (!to || to >= row.date);
        })
        .sort((a, b) => new Date(b.effective_from) - new Date(a.effective_from))[0];
      return match?.weaver_id ?? row.weaver_id ?? null;
    };
    const average = (values) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0);

    const grouped = new Map();
    summaryRows.forEach((row) => {
      const weaverId = resolveWeaverId(row);
      if (weaverId == null) return;
      const key = `${weaverId}|${row.date}|${row.shift}`;
      const bucket = grouped.get(key) || {
        weaver_id: Number(weaverId),
        date: row.date,
        shift: row.shift,
        machines: new Set(),
        total_picks: 0,
        total_meters: 0,
        total_stops: 0,
        warp_stops: 0,
        filling_stops: 0,
        other_stops: 0,
        runningtime: 0,
        stopstime: 0,
        efficiencies: [],
        runningEfficiencies: [],
        weaverEfficiencies: [],
      };
      bucket.machines.add(row.machine);
      bucket.total_picks += Number(row.picks) || 0;
      bucket.total_meters += Number(row.meters) || 0;
      bucket.total_stops += Number(row.stops) || 0;
      bucket.warp_stops += Number(row.warp) || 0;
      bucket.filling_stops += Number(row.filling) || 0;
      bucket.other_stops += Number(row.other) || 0;
      bucket.runningtime += Number(row.runningtime) || 0;
      bucket.stopstime += Number(row.stopstime) || 0;
      if (Number(row.efficiency) > 0) bucket.efficiencies.push(Number(row.efficiency));
      if (Number(row.running_efficiency) > 0) bucket.runningEfficiencies.push(Number(row.running_efficiency));
      if (Number(row.weaver_efficiency) > 0) bucket.weaverEfficiencies.push(Number(row.weaver_efficiency));
      grouped.set(key, bucket);
    });

    const weaverReport = [...grouped.values()].map((bucket) => {
      const weaver = weaverById.get(bucket.weaver_id) || null;
      return {
        name: weaver?.name || 'Unknown Weaver',
        weaver_name: weaver?.name || 'Unknown Weaver',
        employee_id: weaver?.employee_id || bucket.weaver_id,
        weaver_id: bucket.weaver_id,
        total_picks: bucket.total_picks,
        total_meters: Math.round(bucket.total_meters * 10) / 10,
        avg_efficiency: Math.round(average(bucket.efficiencies) * 10) / 10,
        avg_running_efficiency: Math.round(average(bucket.runningEfficiencies) * 10) / 10,
        avg_weaver_efficiency: Math.round(average(bucket.weaverEfficiencies) * 10) / 10,
        total_runningtime: bucket.runningtime,
        total_stopstime: bucket.stopstime,
        total_stops: bucket.total_stops,
        warp_stops: bucket.warp_stops,
        filling_stops: bucket.filling_stops,
        other_stops: bucket.other_stops,
        loom_count: bucket.machines.size,
        date: bucket.date,
        shift: bucket.shift,
      };
    }).sort((a, b) => b.date.localeCompare(a.date) || a.shift.localeCompare(b.shift) || a.weaver_id - b.weaver_id);

    return res.json({
      weaver_report: weaverReport,
      source: 'public.weaver_assignments + public.daily_shift_summary',
      live_status: false,
    });
  } catch (error) {
    console.error('Weaver report error:', error);
    res.status(500).json({ error: 'Failed to generate weaver report' });
  }
});

// Long stops report
router.get('/long-stops', async (req, res) => {
  try {
    const { date, start_date, end_date } = req.query;
    const longStops = await reportAnalyticsService.getLongStopSummaryRows({ date, startDate: start_date, endDate: end_date });
    res.json({ long_stops_report: longStops, data_freshness: await reportAnalyticsService.getFreshness().catch(() => null) });
  } catch (error) {
    console.error('Long stops report error:', error);
    res.status(500).json({ error: 'Failed to generate long stops report' });
  }
});

// Employee report
router.get('/employee', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id || req.user.factory_id;
    const today = new Date().toISOString().slice(0, 10);
    const defaultStart = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const startDate = req.query.start_date || req.query.date || defaultStart;
    const endDate = req.query.end_date || req.query.date || today;
    if (!isValidISODate(startDate) || !isValidISODate(endDate) || startDate > endDate) {
      return res.status(400).json({ error: 'Provide a valid date range with From Date on or before To Date' });
    }

    const [employees, attendanceRows] = factoryId
      ? await Promise.all([
        Employee.find({ factory_id: factoryId }),
        Attendance.find({
          factory_id: factoryId,
          date: { $gte: new Date(`${startDate}T00:00:00.000Z`), $lte: new Date(`${endDate}T23:59:59.999Z`) },
        }),
      ])
      : [[], []];

    const attendanceByEmployee = new Map();
    attendanceRows.forEach((row) => {
      const employeeId = Number(row.employee_id?.id ?? row.employee_id?._id ?? row.employee_id);
      if (!Number.isFinite(employeeId)) return;
      const summary = attendanceByEmployee.get(employeeId) || { days: new Set(), hours: 0 };
      if (String(row.status || '').toLowerCase() !== 'absent') {
        summary.days.add(new Date(row.date).toISOString().slice(0, 10));
        summary.hours += Number(row.total_hours) || 0;
      }
      attendanceByEmployee.set(employeeId, summary);
    });

    const report = employees.map((employee) => {
      const summary = attendanceByEmployee.get(Number(employee._id ?? employee.id)) || { days: new Set(), hours: 0 };
      return {
        name: employee.name,
        employee_id: employee.employee_id,
        type: employee.type,
        present_days: summary.days.size,
        total_hours: Math.round(summary.hours * 10) / 10,
      };
    });

    res.json({ employee_report: report, start_date: startDate, end_date: endDate });
  } catch (error) {
    console.error('Employee report error:', error);
    res.status(500).json({ error: 'Failed to generate employee report' });
  }
});

// Article production report for client-facing production summaries.
router.get('/article-production', async (req, res) => {
  try {
    const { date, start_date, end_date, shift = 'all' } = req.query;
    const startDate = start_date || date;
    const endDate = end_date || date;
    if (!isValidISODate(startDate) || !isValidISODate(endDate) || startDate > endDate) {
      return res.status(400).json({ error: 'Provide a valid date range with From Date on or before To Date' });
    }

    const rows = await reportAnalyticsService.getDailySummaryRows({
      date,
      startDate,
      endDate,
      shift,
    });
    const articles = new Map();

    rows.forEach((row) => {
      const article = String(row.article || '').trim() || 'Unspecified article';
      const summary = articles.get(article) || {
        article,
        total_picks: 0,
        total_meters: 0,
        total_stops: 0,
        efficiencies: [],
        looms: new Set(),
        shifts: new Set(),
      };
      summary.total_picks += Number(row.picks) || 0;
      summary.total_meters += Number(row.meters) || 0;
      summary.total_stops += Number(row.stops) || 0;
      if (Number(row.efficiency) > 0) summary.efficiencies.push(Number(row.efficiency));
      summary.looms.add(row.machine);
      if (row.shift) summary.shifts.add(row.shift);
      articles.set(article, summary);
    });

    const articleReport = [...articles.values()].map((summary) => {
      const avgEfficiency = summary.efficiencies.length
        ? summary.efficiencies.reduce((total, value) => total + value, 0) / summary.efficiencies.length
        : 0;
      return {
        article: summary.article,
        total_picks: Math.round(summary.total_picks),
        total_meters: Math.round(summary.total_meters * 10) / 10,
        total_stops: Math.round(summary.total_stops),
        avg_efficiency: Math.round(avgEfficiency * 10) / 10,
        loom_count: summary.looms.size,
        shifts: [...summary.shifts].sort(),
      };
    }).sort((a, b) => b.total_meters - a.total_meters || a.article.localeCompare(b.article));

    return res.json({
      article_production_report: articleReport,
      start_date: startDate,
      end_date: endDate,
      shift: shift === 'all' ? 'all' : normalizeShift(shift),
      source: 'public.daily_shift_summary',
      data_freshness: await reportAnalyticsService.getFreshness().catch(() => null),
    });
  } catch (error) {
    console.error('Article production report error:', error);
    return res.status(500).json({ error: 'Failed to generate article production report' });
  }
});

// Power report
router.get('/power', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id || req.user.factory_id;
    const today = new Date().toISOString().slice(0, 10);
    const defaultStart = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const startDate = req.query.start_date || req.query.date || defaultStart;
    const endDate = req.query.end_date || req.query.date || today;
    if (!isValidISODate(startDate) || !isValidISODate(endDate) || startDate > endDate) {
      return res.status(400).json({ error: 'Provide a valid date range with From Date on or before To Date' });
    }

    const [powerLogs, productionRows] = factoryId
      ? await Promise.all([
        PowerLog.find({
          factory_id: factoryId,
          timestamp: { $gte: new Date(`${startDate}T00:00:00.000Z`), $lte: new Date(`${endDate}T23:59:59.999Z`) },
        }),
        reportAnalyticsService.getDailySummaryRows({ startDate, endDate }),
      ])
      : [[], []];

    const dailyPower = new Map();
    powerLogs.forEach((log) => {
      const logDate = new Date(log.timestamp).toISOString().slice(0, 10);
      dailyPower.set(logDate, (dailyPower.get(logDate) || 0) + (Number(log.total_kwh) || 0));
    });
    const dailyPicks = new Map();
    productionRows.forEach((row) => {
      dailyPicks.set(row.date, (dailyPicks.get(row.date) || 0) + (Number(row.picks) || 0));
    });

    const powerReport = [...dailyPower.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, totalKwh]) => ({
      date,
      total_kwh: Math.round(totalKwh * 100) / 100,
      unit_cost: 7.5,
      total_cost: Math.round(totalKwh * 7.5 * 100) / 100,
      picks_per_kwh: totalKwh > 0 ? Math.round((dailyPicks.get(date) || 0) / totalKwh) : null,
    }));

    res.json({ power_report: powerReport, start_date: startDate, end_date: endDate });
  } catch (error) {
    console.error('Power report error:', error);
    res.status(500).json({ error: 'Failed to generate power report' });
  }
});

const periodKey = (date, period) => {
  if (period === 'monthly') return String(date).slice(0, 7);
  if (period === 'weekly') {
    const value = new Date(`${date}T00:00:00.000Z`);
    const day = value.getUTCDay() || 7;
    value.setUTCDate(value.getUTCDate() + 4 - day);
    const yearStart = new Date(Date.UTC(value.getUTCFullYear(), 0, 1));
    const week = Math.ceil((((value - yearStart) / 86400000) + 1) / 7);
    return `${value.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
  }
  return String(date);
};

const buildPeriodReport = (rows, period) => {
  const buckets = new Map();
  rows.forEach((row) => {
    const key = periodKey(row.date, period);
    const bucket = buckets.get(key) || {
      _id: { period: key },
      period: key,
      total_picks: 0,
      total_meters: 0,
      efficiencies: [],
      speeds: [],
      total_stops: 0,
      warp_stops: 0,
      filling_stops: 0,
      other_stops: 0,
      running_seconds: 0,
      machines: new Set(),
    };
    bucket.total_picks += Number(row.picks) || 0;
    bucket.total_meters += Number(row.meters) || 0;
    bucket.total_stops += Number(row.stops) || 0;
    bucket.warp_stops += Number(row.warp) || 0;
    bucket.filling_stops += Number(row.filling) || 0;
    bucket.other_stops += Number(row.other) || 0;
    bucket.running_seconds += Number(row.runningtime) || 0;
    bucket.machines.add(row.machine);
    if (Number(row.efficiency) > 0) bucket.efficiencies.push(Number(row.efficiency));
    if (Number(row.speed) > 0) bucket.speeds.push(Number(row.speed));
    buckets.set(key, bucket);
  });
  return [...buckets.values()].map((bucket) => ({
    _id: bucket._id,
    period: bucket.period,
    total_picks: Math.round(bucket.total_picks),
    total_meters: Math.round(bucket.total_meters * 10) / 10,
    avg_efficiency: bucket.efficiencies.length
      ? Math.round(bucket.efficiencies.reduce((sum, value) => sum + value, 0) / bucket.efficiencies.length * 10) / 10
      : 0,
    avg_speed: bucket.speeds.length
      ? Math.round(bucket.speeds.reduce((sum, value) => sum + value, 0) / bucket.speeds.length)
      : 0,
    total_stops: Math.round(bucket.total_stops),
    warp_stops: Math.round(bucket.warp_stops),
    filling_stops: Math.round(bucket.filling_stops),
    other_stops: Math.round(bucket.other_stops),
    run_hours: Math.round(bucket.running_seconds / 3600 * 10) / 10,
    active_machines: bucket.machines.size,
  })).sort((a, b) => b.period.localeCompare(a.period));
};

const periodReport = (period) => async (req, res) => {
  try {
    const { date, start_date, end_date, shift = 'all' } = req.query;
    const rows = await reportAnalyticsService.getDailySummaryRows({ date, startDate: start_date, endDate: end_date, shift });
    res.json({
      production_report: buildPeriodReport(rows, period),
      period,
      source: 'public.daily_shift_summary',
      data_freshness: await reportAnalyticsService.getFreshness().catch(() => null),
    });
  } catch (error) {
    console.error(`${period} production report error:`, error);
    res.status(error.status || 500).json({ error: error.status === 400 ? error.message : `Failed to generate ${period} production report` });
  }
};

router.get('/daily', periodReport('daily'));
router.get('/weekly', periodReport('weekly'));
router.get('/monthly', periodReport('monthly'));

router.get('/aircon-trends', async (req, res) => {
  try {
    const { start_date, end_date, hours = 24 } = req.query;
    const trends = await reportAnalyticsService.getAirconTrendCorrelation({ startDate: start_date, endDate: end_date, hours });
    res.json({ aircon_trends: trends, trends, source: 'public.live_data + public.daily_shift_summary', data_freshness: await reportAnalyticsService.getFreshness().catch(() => null) });
  } catch (error) {
    console.error('Aircon trends report error:', error);
    res.status(500).json({ error: 'Failed to generate aircon trends report' });
  }
});

const csvEscape = (value) => {
  const text = value == null ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

// Strictly bounded drill-down/export endpoint. `format=excel` returns an
// Excel-compatible CSV download so this remains dependency-free and streamable.
router.get('/raw-logs', async (req, res) => {
  try {
    const { start_date, end_date, page = 1, limit = 100, source = 'raw', format = 'json' } = req.query;
    const result = await reportAnalyticsService.getRawLogPage({ startDate: start_date, endDate: end_date, page, limit, source });
    if (format === 'csv' || format === 'excel') {
      const rows = [
        ...result.raw.rows.map((row) => ({ source: 'daily_shift_summary', ...row })),
      ];
      const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
      const csv = [columns.join(','), ...rows.map((row) => columns.map((column) => csvEscape(typeof row[column] === 'object' ? JSON.stringify(row[column]) : row[column])).join(','))].join('\n');
      res.status(200);
      res.set('Content-Type', format === 'excel' ? 'application/vnd.ms-excel; charset=utf-8' : 'text/csv; charset=utf-8');
      res.set('Content-Disposition', `attachment; filename="raw-logs-${start_date}-${end_date}.${format === 'excel' ? 'xls' : 'csv'}"`);
      return res.send(csv);
    }
    return res.json({
      raw_logs: result.raw.rows,
      aircon_readings: result.aircon.rows,
      pagination: {
        page: result.page,
        limit: result.limit,
        source: result.source,
        raw_total: result.raw.total,
        aircon_total: result.aircon.total,
        total: result.raw.total + result.aircon.total,
      },
      date_range: { start_date: result.start_date, end_date: result.end_date },
      source: 'public.daily_shift_summary',
      data_freshness: await reportAnalyticsService.getFreshness().catch(() => null),
    });
  } catch (error) {
    console.error('Raw logs report error:', error);
    res.status(error.status || 500).json({ error: error.status === 400 ? error.message : 'Failed to fetch raw logs' });
  }
});

module.exports = router;
