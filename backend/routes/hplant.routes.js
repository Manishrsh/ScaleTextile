const express = require('express');
const router = express.Router();
const { authenticateUser } = require('../middleware/auth.middleware');
const rawDataService = require('../services/rawDataService');
const operationalReadModelService = require('../services/operationalReadModelService');

router.use(authenticateUser);

const getCurrentAircon = async () => {
  try {
    return await operationalReadModelService.getCurrentAirconData();
  } catch (error) {
    // Keep the raw-data path as a deployment-safe fallback until the migration
    // has been applied in every environment.
    return rawDataService.getAirconData();
  }
};

// Get current humidity readings from the trigger-maintained current read model.
router.get('/current', async (req, res) => {
  try {
    const airconInfo = await getCurrentAircon();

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
    const trendRows = await operationalReadModelService.getAirconTrends(req.query.hours || 24).catch(() => []);
    if (trendRows.length) {
      return res.json({
        trends: trendRows.map((row) => ({
          timestamp: row.timestamp,
          humidity: Number(row.humidity) || 0,
          temperature: 26.5,
          location: 'Main Weaving Hall',
        })),
        source: 'raw_data_aircon_hourly_summary',
      });
    }

    const airconInfo = await getCurrentAircon();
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
    const airconInfo = await getCurrentAircon();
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
