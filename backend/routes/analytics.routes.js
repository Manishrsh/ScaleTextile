const express = require('express');
const router = express.Router();
const { authenticateUser } = require('../middleware/auth.middleware');
const Order = require('../models/Order.model');
const LoomLog = require('../models/LoomLog.model');
const Loom = require('../models/Loom.model');
const PowerLog = require('../models/PowerLog.model');
const LongStop = require('../models/LongStop.model');
const Employee = require('../models/Employee.model');

router.use(authenticateUser);

// Order length analytics
router.get('/orders', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    
    const orders = await Order.find({ factory_id: factoryId })
      .populate('article_id')
      .sort({ created_at: -1 });

    const analytics = orders.map(order => ({
      order_number: order.order_number,
      customer: order.customer_name,
      total_length: order.total_length,
      produced_length: order.produced_length,
      remaining_length: order.total_length - order.produced_length,
      progress: ((order.produced_length / order.total_length) * 100).toFixed(2),
      status: order.status
    }));

    res.json({ order_analytics: analytics });
  } catch (error) {
    console.error('Order analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch order analytics' });
  }
});

// Production monitoring
router.get('/production', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    const days = parseInt(req.query.days) || 7;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const dailyProduction = await LoomLog.aggregate([
      {
        $match: {
          factory_id: factoryId,
          timestamp: { $gte: startDate },
          status: 'running'
        }
      },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$timestamp' }
          },
          total_picks: { $sum: '$picks' },
          avg_efficiency: { $avg: '$efficiency' },
          avg_rpm: { $avg: '$rpm' }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    res.json({ production: dailyProduction });
  } catch (error) {
    console.error('Production analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch production analytics' });
  }
});

// Weaver analytics
router.get('/weavers', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    const days = parseInt(req.query.days) || 7;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const weavers = await Employee.find({
      factory_id: factoryId,
      type: 'weaver',
      is_active: true
    });

    const weaverAnalytics = await Promise.all(weavers.map(async (weaver) => {
      const logs = await LoomLog.find({
        factory_id: factoryId,
        timestamp: { $gte: startDate }
      }).populate({ path: 'loom_id', match: { assigned_weaver_id: weaver._id } });

      const validLogs = logs.filter(log => log.loom_id);
      const totalPicks = validLogs.reduce((sum, log) => sum + (log.picks || 0), 0);
      const avgEfficiency = validLogs.length > 0
        ? validLogs.reduce((sum, log) => sum + (log.efficiency || 0), 0) / validLogs.length
        : 0;

      return {
        weaver_name: weaver.name,
        employee_id: weaver.employee_id,
        total_picks: totalPicks,
        avg_efficiency: Math.round(avgEfficiency * 100) / 100
      };
    }));

    res.json({ weaver_analytics: weaverAnalytics });
  } catch (error) {
    console.error('Weaver analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch weaver analytics' });
  }
});

// Energy analytics
router.get('/energy', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    const days = parseInt(req.query.days) || 7;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const energyData = await PowerLog.aggregate([
      {
        $match: {
          factory_id: factoryId,
          timestamp: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$timestamp' }
          },
          total_kwh: { $sum: '$total_kwh' },
          avg_power_factor: {
            $avg: {
              $avg: ['$phase_r.power_factor', '$phase_y.power_factor', '$phase_b.power_factor']
            }
          }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    res.json({ energy: energyData });
  } catch (error) {
    console.error('Energy analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch energy analytics' });
  }
});

// Long stops analytics
router.get('/long-stops', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    const days = parseInt(req.query.days) || 7;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const longStops = await LongStop.find({
      factory_id: factoryId,
      start_time: { $gte: startDate }
    }).populate('loom_id', 'loom_number');

    const byReason = await LongStop.aggregate([
      {
        $match: {
          factory_id: factoryId,
          start_time: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: '$reason',
          count: { $sum: 1 },
          total_duration: { $sum: '$duration_minutes' }
        }
      },
      { $sort: { count: -1 } }
    ]);

    res.json({ long_stops: longStops, by_reason: byReason });
  } catch (error) {
    console.error('Long stops analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch long stops analytics' });
  }
});

// GET /api/analytics/weaver-performance
router.get('/weaver-performance', async (req, res) => {
  try {
    const { date, shift, weaverId } = req.query;

    if (!date || !shift || !weaverId) {
      return res.status(400).json({ error: 'Missing required parameters' });
    }

    // 1. Determine Shift Start and End Times
    const shiftStart = new Date(date);
    let startHour = 6; // Default Shift A (06:00)

    if (shift === 'B') startHour = 14; // Shift B (14:00)
    if (shift === 'C') startHour = 22; // Shift C (22:00)

    shiftStart.setHours(startHour, 0, 0, 0);
    
    const shiftEnd = new Date(shiftStart);
    shiftEnd.setHours(shiftStart.getHours() + 8);

    // 2. Find Looms currently assigned to this Weaver
    const looms = await Loom.find({ assigned_weaver_id: weaverId }).select('_id');
    const loomIds = looms.map(l => l._id);

    if (loomIds.length === 0) {
      return res.json({ data: generateEmptyIntervals(shiftStart) });
    }

    // 3. Aggregate LoomLogs
    const aggregation = [
      {
        $match: {
          loom_id: { $in: loomIds },
          timestamp: { $gte: shiftStart, $lt: shiftEnd }
        }
      },
      {
        $addFields: {
          // Calculate hours elapsed since shift start
          hoursSinceStart: {
            $floor: {
              $divide: [{ $subtract: ["$timestamp", shiftStart] }, 1000 * 60 * 60]
            }
          }
        }
      },
      {
        $addFields: {
          // Bucket into 2-hour intervals (0, 1, 2, 3)
          intervalIndex: { $floor: { $divide: ["$hoursSinceStart", 2] } }
        }
      },
      {
        $group: {
          _id: "$intervalIndex",
          avgEfficiency: { $avg: "$efficiency" },
          totalProduction: { $sum: "$picks" },
          totalStops: { 
            $sum: { 
              $cond: [{ $eq: ["$status", "stopped"] }, 1, 0] 
            } 
          }
        }
      },
      { $sort: { _id: 1 } }
    ];

    const results = await LoomLog.aggregate(aggregation);

    // 4. Format Response
    const responseData = generateEmptyIntervals(shiftStart).map((interval, index) => {
      const match = results.find(r => r._id === index);
      if (match) {
        return {
          ...interval,
          efficiency: Math.round(match.avgEfficiency || 0),
          production: match.totalProduction || 0,
          stops: match.totalStops || 0
        };
      }
      return interval;
    });

    res.json({ data: responseData });

  } catch (error) {
    console.error('Weaver analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch weaver analytics' });
  }
});

function generateEmptyIntervals(shiftStart) {
  const intervals = [];
  for (let i = 0; i < 4; i++) {
    const start = new Date(shiftStart);
    start.setHours(shiftStart.getHours() + (i * 2));
    const end = new Date(start);
    end.setHours(start.getHours() + 2);

    const startStr = start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    const endStr = end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    
    intervals.push({
      interval: `${startStr}-${endStr}`,
      efficiency: 0,
      production: 0,
      stops: 0
    });
  }
  return intervals;
}

// GET /api/analytics/group-performance
router.get('/group-performance', async (req, res) => {
  try {
    const { date, shift, group } = req.query;
    const factoryId = req.user.factory_id?._id;

    // Date filter
    const queryDate = date ? new Date(date) : new Date();
    const startOfDay = new Date(queryDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(queryDate);
    endOfDay.setHours(23, 59, 59, 999);

    const matchStage = {
      factory_id: factoryId,
      timestamp: { $gte: startOfDay, $lte: endOfDay }
    };

    if (shift && shift !== 'all') {
      matchStage.shift = shift;
    }

    // 1. Aggregate Loom Logs
    const loomStats = await LoomLog.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: '$loom_id',
          avgEfficiency: { $avg: '$efficiency' },
          totalStops: { 
            $sum: { $cond: [{ $eq: ['$status', 'stopped'] }, 1, 0] }
          },
          totalPicks: { $sum: '$picks' }
        }
      }
    ]);

    // 2. Get Looms details
    const looms = await Loom.find({ factory_id: factoryId })
      .populate('assigned_weaver_id', 'name');

    // 3. Merge Data
    const machineData = [];
    const groupMap = {};

    looms.forEach(loom => {
      // Filter by group if provided
      if (group && group !== 'all' && loom.loom_group !== group) return;
      if (!loom.loom_group) return; // Skip looms without group

      const stats = loomStats.find(s => s._id.equals(loom._id)) || { avgEfficiency: 0, totalStops: 0, totalPicks: 0 };
      const fabricLength = Math.round(stats.totalPicks / 170); // Approx 170 picks = 1m

      const mData = {
        group: loom.loom_group,
        machine: loom.loom_number,
        weaver: loom.assigned_weaver_id?.name || 'Unassigned',
        efficiency: Math.round(stats.avgEfficiency || 0),
        stops: stats.totalStops,
        fabric: fabricLength
      };

      machineData.push(mData);

      if (!groupMap[loom.loom_group]) {
        groupMap[loom.loom_group] = { name: loom.loom_group, totalEfficiency: 0, count: 0, totalStops: 0, fabricLength: 0 };
      }
      groupMap[loom.loom_group].totalEfficiency += mData.efficiency;
      groupMap[loom.loom_group].count += 1;
      groupMap[loom.loom_group].totalStops += mData.stops;
      groupMap[loom.loom_group].fabricLength += mData.fabric;
    });

    const groupData = Object.values(groupMap).map(g => ({
      name: g.name,
      avgEfficiency: g.count > 0 ? Math.round(g.totalEfficiency / g.count) : 0,
      totalStops: g.totalStops,
      fabricLength: g.fabricLength
    }));

    res.json({ groups: groupData, machines: machineData });
  } catch (error) {
    console.error('Group performance error:', error);
    res.status(500).json({ error: 'Failed to fetch group performance' });
  }
});

module.exports = router;
