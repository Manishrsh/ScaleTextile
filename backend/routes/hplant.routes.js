const express = require('express');
const router = express.Router();
const { authenticateUser } = require('../middleware/auth.middleware');
const HumidityLog = require('../models/HumidityLog.model');

router.use(authenticateUser);

// Get current readings
router.get('/current', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    
    const latestLog = await HumidityLog.findOne({
      factory_id: factoryId
    }).sort({ timestamp: -1 });

    res.json({ current: latestLog });
  } catch (error) {
    console.error('Current H-Plant error:', error);
    res.status(500).json({ error: 'Failed to fetch current readings' });
  }
});

// Get historical trends
router.get('/trends', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    const hours = parseInt(req.query.hours) || 24;
    const startTime = new Date(Date.now() - hours * 60 * 60 * 1000);

    const trends = await HumidityLog.find({
      factory_id: factoryId,
      timestamp: { $gte: startTime }
    }).sort({ timestamp: 1 });

    res.json({ trends });
  } catch (error) {
    console.error('H-Plant trends error:', error);
    res.status(500).json({ error: 'Failed to fetch trends' });
  }
});

// Get threshold breaches
router.get('/breaches', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    const humidityMin = parseFloat(req.query.humidity_min) || 50;
    const humidityMax = parseFloat(req.query.humidity_max) || 70;
    const tempMin = parseFloat(req.query.temp_min) || 20;
    const tempMax = parseFloat(req.query.temp_max) || 30;
    
    const hours = 24;
    const startTime = new Date(Date.now() - hours * 60 * 60 * 1000);

    const breaches = await HumidityLog.find({
      factory_id: factoryId,
      timestamp: { $gte: startTime },
      $or: [
        { humidity: { $lt: humidityMin } },
        { humidity: { $gt: humidityMax } },
        { temperature: { $lt: tempMin } },
        { temperature: { $gt: tempMax } }
      ]
    }).sort({ timestamp: -1 }).limit(50);

    res.json({ breaches });
  } catch (error) {
    console.error('Breaches error:', error);
    res.status(500).json({ error: 'Failed to fetch breaches' });
  }
});

module.exports = router;
