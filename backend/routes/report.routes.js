const express = require('express');
const router = express.Router();
const { authenticateUser } = require('../middleware/auth.middleware');
const Employee = require('../models/Employee.model');
const Attendance = require('../models/Attendance.model');
const Loom = require('../models/Loom.model');
const LoomLog = require('../models/LoomLog.model');
const PowerLog = require('../models/PowerLog.model');
const LongStop = require('../models/LongStop.model');

router.use(authenticateUser);

// Employee report
router.get('/employee', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    const startDate = req.query.start_date ? new Date(req.query.start_date) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const endDate = req.query.end_date ? new Date(req.query.end_date) : new Date();

    const employees = await Employee.find({ factory_id: factoryId });
    
    const report = await Promise.all(employees.map(async (emp) => {
      const attendance = await Attendance.find({
        employee_id: emp._id,
        date: { $gte: startDate, $lte: endDate }
      });

      const presentDays = attendance.filter(a => a.status === 'present').length;
      const totalHours = attendance.reduce((sum, a) => sum + (a.total_hours || 0), 0);

      return {
        name: emp.name,
        employee_id: emp.employee_id,
        type: emp.type,
        present_days: presentDays,
        total_hours: Math.round(totalHours * 100) / 100
      };
    }));

    res.json({ employee_report: report });
  } catch (error) {
    console.error('Employee report error:', error);
    res.status(500).json({ error: 'Failed to generate employee report' });
  }
});

// Machine report
router.get('/machine', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    const startDate = req.query.start_date ? new Date(req.query.start_date) : new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const endDate = req.query.end_date ? new Date(req.query.end_date) : new Date();

    const looms = await Loom.find({ factory_id: factoryId });
    
    const report = await Promise.all(looms.map(async (loom) => {
      const logs = await LoomLog.find({
        loom_id: loom._id,
        timestamp: { $gte: startDate, $lte: endDate }
      });

      const runningMinutes = logs.filter(l => l.status === 'running').length * 2;
      const stoppedMinutes = logs.filter(l => l.status === 'stopped').length * 2;
      const totalMinutes = logs.length * 2;
      const efficiency = totalMinutes > 0 ? (runningMinutes / totalMinutes) * 100 : 0;
      const totalPicks = logs.reduce((sum, l) => sum + (l.picks || 0), 0);

      return {
        loom_number: loom.loom_number,
        running_minutes: runningMinutes,
        stopped_minutes: stoppedMinutes,
        efficiency: Math.round(efficiency * 100) / 100,
        total_picks: totalPicks
      };
    }));

    res.json({ machine_report: report });
  } catch (error) {
    console.error('Machine report error:', error);
    res.status(500).json({ error: 'Failed to generate machine report' });
  }
});

// Power report
router.get('/power', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    const startDate = req.query.start_date ? new Date(req.query.start_date) : new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const endDate = req.query.end_date ? new Date(req.query.end_date) : new Date();

    const powerData = await PowerLog.aggregate([
      {
        $match: {
          factory_id: factoryId,
          timestamp: { $gte: startDate, $lte: endDate }
        }
      },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$timestamp' }
          },
          total_kwh: { $sum: '$total_kwh' }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    res.json({ power_report: powerData });
  } catch (error) {
    console.error('Power report error:', error);
    res.status(500).json({ error: 'Failed to generate power report' });
  }
});

// Production report
router.get('/production', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    const startDate = req.query.start_date ? new Date(req.query.start_date) : new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const endDate = req.query.end_date ? new Date(req.query.end_date) : new Date();

    const productionData = await LoomLog.aggregate([
      {
        $match: {
          factory_id: factoryId,
          timestamp: { $gte: startDate, $lte: endDate },
          status: 'running'
        }
      },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: '%Y-%m-%d', date: '$timestamp' } },
            shift: '$shift'
          },
          total_picks: { $sum: '$picks' },
          avg_efficiency: { $avg: '$efficiency' }
        }
      },
      { $sort: { '_id.date': 1, '_id.shift': 1 } }
    ]);

    res.json({ production_report: productionData });
  } catch (error) {
    console.error('Production report error:', error);
    res.status(500).json({ error: 'Failed to generate production report' });
  }
});

// Long stops report
router.get('/long-stops', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    const startDate = req.query.start_date ? new Date(req.query.start_date) : new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const endDate = req.query.end_date ? new Date(req.query.end_date) : new Date();

    const longStops = await LongStop.find({
      factory_id: factoryId,
      start_time: { $gte: startDate, $lte: endDate }
    }).populate('loom_id', 'loom_number').sort({ start_time: -1 });

    res.json({ long_stops_report: longStops });
  } catch (error) {
    console.error('Long stops report error:', error);
    res.status(500).json({ error: 'Failed to generate long stops report' });
  }
});

module.exports = router;
