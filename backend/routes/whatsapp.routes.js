const express = require('express');
const router = express.Router();
const { authenticateUser } = require('../middleware/auth.middleware');
const Settings = require('../models/Settings.model');
const Alert = require('../models/Alert.model');

router.use(authenticateUser);

// WhatsApp service placeholder (to be implemented with Baileys)
// This route will be called by the monitoring system to send alerts

router.post('/send-alert', async (req, res) => {
  try {
    const { alert_type, message, severity } = req.body;
    const factoryId = req.user.factory_id?._id;

    // Get settings
    const settings = await Settings.findOne({ factory_id: factoryId });
    
    if (!settings || !settings.whatsapp.enabled || settings.whatsapp.phone_numbers.length === 0) {
      return res.json({ message: 'WhatsApp not configured', sent: false });
    }

    // TODO: Integrate with Baileys WhatsApp service
    // For now, just log the alert
    console.log(`WhatsApp Alert: ${message} to ${settings.whatsapp.phone_numbers.join(', ')}`);

    // Create alert in database
    await Alert.create({
      factory_id: factoryId,
      type: alert_type,
      severity,
      message
    });

    res.json({ message: 'Alert logged', sent: true });
  } catch (error) {
    console.error('WhatsApp send error:', error);
    res.status(500).json({ error: 'Failed to send alert' });
  }
});

// Get WhatsApp status
router.get('/status', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    const settings = await Settings.findOne({ factory_id: factoryId });
    
    res.json({
      enabled: settings?.whatsapp.enabled || false,
      phone_numbers: settings?.whatsapp.phone_numbers || [],
      configured: (settings?.whatsapp.phone_numbers?.length || 0) > 0
    });
  } catch (error) {
    console.error('WhatsApp status error:', error);
    res.status(500).json({ error: 'Failed to fetch status' });
  }
});

module.exports = router;
