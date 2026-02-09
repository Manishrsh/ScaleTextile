const express = require('express');
const router = express.Router();
const { authenticateUser } = require('../middleware/auth.middleware');
const Order = require('../models/Order.model');
const LoomLog = require('../models/LoomLog.model');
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

module.exports = router;
