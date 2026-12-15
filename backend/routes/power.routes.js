const express = require('express');
const router = express.Router();
const { authenticateUser } = require('../middleware/auth.middleware');
const PowerLog = require('../models/PowerLog.model');
const Loom = require('../models/Loom.model');
const Compressor = require('../models/Compressor.model');

router.use(authenticateUser);

const getFactoryId = (user) => user?.factory_id?.id ?? user?.factory_id?._id ?? user?.factory_id ?? null;

// Get total factory power usage
router.get('/factory-total', async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    const hours = req.query.hours === undefined ? 24 : Number(req.query.hours);
    if (!Number.isInteger(hours) || hours < 1 || hours > 720) {
      return res.status(400).json({ error: 'hours must be an integer between 1 and 720' });
    }
    const startTime = new Date(Date.now() - hours * 60 * 60 * 1000);

    const powerData = await PowerLog.aggregate([
      {
        $match: {
          factory_id: factoryId,
          timestamp: { $gte: startTime }
        }
      },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d %H:00', date: '$timestamp' }
          },
          total_kwh: { $sum: '$total_kwh' },
          avg_freq: { $avg: '$frequency' }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    res.json({ power_data: powerData });
  } catch (error) {
    console.error('Factory power error:', error);
    res.status(500).json({ error: 'Failed to fetch power data' });
  }
});

// Get loom-wise power usage
router.get('/loom-wise', async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    const hours = req.query.hours === undefined ? 24 : Number(req.query.hours);
    if (!Number.isInteger(hours) || hours < 1 || hours > 720) {
      return res.status(400).json({ error: 'hours must be an integer between 1 and 720' });
    }
    const startTime = new Date(Date.now() - hours * 60 * 60 * 1000);

    const loomPower = await PowerLog.aggregate([
      {
        $match: {
          factory_id: factoryId,
          timestamp: { $gte: startTime },
          loom_id: { $ne: null }
        }
      },
      {
        $group: {
          _id: '$loom_id',
          total_kwh: { $sum: '$total_kwh' }
        }
      },
      { $sort: { total_kwh: -1 } }
    ]);

    const populated = await Loom.populate(loomPower, { path: '_id', select: 'loom_number' });

    res.json({ loom_power: populated });
  } catch (error) {
    console.error('Loom power error:', error);
    res.status(500).json({ error: 'Failed to fetch loom power data' });
  }
});

// Get phase imbalance alerts
router.get('/phase-imbalance', async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    const threshold = req.query.threshold === undefined ? 10 : Number(req.query.threshold);
    if (!Number.isFinite(threshold) || threshold < 0 || threshold > 100) {
      return res.status(400).json({ error: 'threshold must be between 0 and 100' });
    }

    const recentLogs = await PowerLog.find({ factory_id: factoryId })
      .sort({ timestamp: -1 })
      .limit(100);

    const imbalances = recentLogs.filter(log => {
      if (!log.phase_r || !log.phase_y || !log.phase_b) return false;
      
      const voltages = [
        log.phase_r.voltage || 0,
        log.phase_y.voltage || 0,
        log.phase_b.voltage || 0
      ];
      
      const avg = voltages.reduce((sum, v) => sum + v, 0) / 3;
      const maxDiff = Math.max(...voltages.map(v => Math.abs(v - avg)));
      const imbalance = (maxDiff / avg) * 100;
      
      return imbalance > threshold;
    });

    res.json({ imbalances: imbalances.slice(0, 20) });
  } catch (error) {
    console.error('Phase imbalance error:', error);
    res.status(500).json({ error: 'Failed to fetch phase imbalance data' });
  }
});

// Get compressor power usage
router.get('/compressor-wise', async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    const hours = req.query.hours === undefined ? 24 : Number(req.query.hours);
    if (!Number.isInteger(hours) || hours < 1 || hours > 720) {
      return res.status(400).json({ error: 'hours must be an integer between 1 and 720' });
    }
    const startTime = new Date(Date.now() - hours * 60 * 60 * 1000);

    const compressorPower = await PowerLog.aggregate([
      {
        $match: {
          factory_id: factoryId,
          timestamp: { $gte: startTime },
          compressor_id: { $ne: null }
        }
      },
      {
        $group: {
          _id: '$compressor_id',
          total_kwh: { $sum: '$total_kwh' }
        }
      }
    ]);

    const populated = await Compressor.populate(compressorPower, { path: '_id', select: 'compressor_number' });

    res.json({ compressor_power: populated });
  } catch (error) {
    console.error('Compressor power error:', error);
    res.status(500).json({ error: 'Failed to fetch compressor power data' });
  }
});

module.exports = router;
