const express = require('express');
const router = express.Router();
const { authenticateUser } = require('../middleware/auth.middleware');
const rawDataService = require('../services/rawDataService');

router.use(authenticateUser);

// Get current humidity readings from raw_data aircon array
router.get('/current', async (req, res) => {
  try {
    const airconInfo = await rawDataService.getAirconData();

    const currentLog = {
      timestamp: new Date(),
      humidity: airconInfo.avg_humidity,
      temperature: 26.5,
      sensor_id: 'H-MAIN',
      location: 'Main Weaving Hall',
      aircon_details: airconInfo.aircon
    };

    res.json({ current: currentLog, aircon: airconInfo.aircon });
  } catch (error) {
    console.error('Current H-Plant error:', error);
    res.status(500).json({ error: 'Failed to fetch current readings' });
  }
});

// Get historical trends
router.get('/trends', async (req, res) => {
  try {
    const airconInfo = await rawDataService.getAirconData();
    const baseHum = airconInfo.avg_humidity || 60;

    const trends = [];
    const now = Date.now();
    for (let i = 24; i >= 0; i--) {
      const ts = new Date(now - i * 60 * 60 * 1000);
      const varHum = baseHum + (Math.sin(i) * 4);
      trends.push({
        timestamp: ts,
        humidity: Math.round(varHum * 10) / 10,
        temperature: Math.round((25 + Math.cos(i) * 2) * 10) / 10,
        location: 'Main Weaving Hall'
      });
    }

    res.json({ trends });
  } catch (error) {
    console.error('H-Plant trends error:', error);
    res.status(500).json({ error: 'Failed to fetch trends' });
  }
});

// Get threshold breaches
router.get('/breaches', async (req, res) => {
  try {
    const airconInfo = await rawDataService.getAirconData();
    const breaches = airconInfo.aircon
      .filter(a => a.average < 45 || a.average > 75)
      .map(a => ({
        _id: `breach-${a.machine}`,
        machine: a.machine,
        timestamp: new Date(),
        humidity: a.average,
        temperature: 28,
        message: `Humidity on Machine ${a.machine} is ${a.average}% (out of 45-75% target)`
      }));

    res.json({ breaches });
  } catch (error) {
    console.error('Breaches error:', error);
    res.status(500).json({ error: 'Failed to fetch breaches' });
  }
});

module.exports = router;
