const express = require('express');
const router = express.Router();
const { authenticateUser } = require('../middleware/auth.middleware');
const Loom = require('../models/Loom.model');
const LoomLog = require('../models/LoomLog.model');
const PowerLog = require('../models/PowerLog.model');
const HumidityLog = require('../models/HumidityLog.model');
const CompressorLog = require('../models/CompressorLog.model');
const Alert = require('../models/Alert.model');
const LongStop = require('../models/LongStop.model');

router.use(authenticateUser);

// Dashboard Overview
router.get('/overview', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    
    // Get loom statistics
    const looms = await Loom.find({ factory_id: factoryId });
    const loomStats = {
      total: looms.length,
      running: looms.filter(l => l.status === 'running').length,
      stopped: looms.filter(l => l.status === 'stopped').length,
      offline: looms.filter(l => l.status === 'offline').length,
      maintenance: looms.filter(l => l.status === 'maintenance').length
    };

    // Get today's production
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayLogs = await LoomLog.find({
      factory_id: factoryId,
      timestamp: { $gte: today },
      status: 'running'
    });

    const totalPicks = todayLogs.reduce((sum, log) => sum + (log.picks || 0), 0);
    const avgEfficiency = todayLogs.length > 0
      ? todayLogs.reduce((sum, log) => sum + (log.efficiency || 0), 0) / todayLogs.length
      : 0;

    // Get active alerts
    const alerts = await Alert.find({
      factory_id: factoryId,
      is_resolved: false
    }).sort({ created_at: -1 }).limit(10).populate('loom_id compressor_id');

    // Get power consumption today
    const powerToday = await PowerLog.aggregate([
      {
        $match: {
          factory_id: factoryId,
          timestamp: { $gte: today }
        }
      },
      {
        $group: {
          _id: null,
          total_kwh: { $sum: '$total_kwh' }
        }
      }
    ]);

    const totalPower = powerToday.length > 0 ? powerToday[0].total_kwh : 0;

    res.json({
      loom_stats: loomStats,
      production: {
        total_picks: totalPicks,
        avg_efficiency: Math.round(avgEfficiency * 100) / 100
      },
      alerts: alerts.map(a => ({
        type: a.type,
        severity: a.severity,
        message: a.message,
        created_at: a.created_at,
        loom: a.loom_id?.loom_number,
        compressor: a.compressor_id?.compressor_number
      })),
      power_consumption: Math.round(totalPower * 100) / 100
    });
  } catch (error) {
    console.error('Dashboard overview error:', error);
    res.status(500).json({ error: 'Failed to fetch dashboard data' });
  }
});

// Today vs Yesterday
router.get('/comparison', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    // Today's data
    const todayLogs = await LoomLog.find({
      factory_id: factoryId,
      timestamp: { $gte: today },
      status: 'running'
    });

    // Yesterday's data
    const yesterdayLogs = await LoomLog.find({
      factory_id: factoryId,
      timestamp: { $gte: yesterday, $lt: today },
      status: 'running'
    });

    const todayPicks = todayLogs.reduce((sum, log) => sum + (log.picks || 0), 0);
    const yesterdayPicks = yesterdayLogs.reduce((sum, log) => sum + (log.picks || 0), 0);

    const todayEfficiency = todayLogs.length > 0
      ? todayLogs.reduce((sum, log) => sum + (log.efficiency || 0), 0) / todayLogs.length
      : 0;
    const yesterdayEfficiency = yesterdayLogs.length > 0
      ? yesterdayLogs.reduce((sum, log) => sum + (log.efficiency || 0), 0) / yesterdayLogs.length
      : 0;

    res.json({
      today: {
        picks: todayPicks,
        efficiency: Math.round(todayEfficiency * 100) / 100
      },
      yesterday: {
        picks: yesterdayPicks,
        efficiency: Math.round(yesterdayEfficiency * 100) / 100
      },
      change: {
        picks: todayPicks - yesterdayPicks,
        efficiency: Math.round((todayEfficiency - yesterdayEfficiency) * 100) / 100
      }
    });
  } catch (error) {
    console.error('Comparison error:', error);
    res.status(500).json({ error: 'Failed to fetch comparison data' });
  }
});

// Live Status (for real-time updates)
router.get('/live', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    
    const looms = await Loom.find({ factory_id: factoryId })
      .populate('assigned_weaver_id')
      .select('-__v');

    const loomData = looms.map(loom => ({
      loom_number: loom.loom_number,
      status: loom.status,
      rpm: loom.rpm,
      efficiency: loom.efficiency,
      weaver: loom.assigned_weaver_id?.name,
      last_online: loom.last_online
    }));

    res.json({ looms: loomData });
  } catch (error) {
    console.error('Live data error:', error);
    res.status(500).json({ error: 'Failed to fetch live data' });
  }
});

module.exports = router;