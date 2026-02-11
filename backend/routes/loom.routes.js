const express = require('express');
const router = express.Router();
const { authenticateUser, checkRole } = require('../middleware/auth.middleware');
const Loom = require('../models/Loom.model');
const LoomLog = require('../models/LoomLog.model');
const LongStop = require('../models/LongStop.model');

router.use(authenticateUser);

// Get all looms
router.get('/', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    const roleName = req.user.role_id?.name;
    const { group } = req.query;

    let query = { factory_id: factoryId };
    
    // Weavers see only their assigned loom
    if (roleName === 'Weaver') {
      const employeeId = req.user._id;
      query.assigned_weaver_id = employeeId;
    }

    // Filter by group if provided
    if (group && group !== 'all') {
      query.loom_group = group;
    }

    const looms = await Loom.find(query)
      .populate('assigned_weaver_id', 'name employee_id')
      .populate('article_id', 'article_code name')
      .populate('order_id', 'order_number customer_name')
      .sort({ loom_number: 1 });

    res.json({ looms });
  } catch (error) {
    console.error('Get looms error:', error);
    res.status(500).json({ error: 'Failed to fetch looms' });
  }
});

// Get all loom groups for a factory
router.get('/groups/list', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;

    const groups = await Loom.find({ factory_id: factoryId, loom_group: { $ne: null } })
      .distinct('loom_group')
      .sort();

    res.json({ groups: groups || [] });
  } catch (error) {
    console.error('Get groups error:', error);
    res.status(500).json({ error: 'Failed to fetch loom groups' });
  }
});

// Get loom detail
router.get('/:id', async (req, res) => {
  try {
    const loom = await Loom.findById(req.params.id)
      .populate('assigned_weaver_id')
      .populate('article_id')
      .populate('order_id')
      .populate('beam_id');

    if (!loom) {
      return res.status(404).json({ error: 'Loom not found' });
    }

    // Get recent logs (last 24 hours)
    const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const logs = await LoomLog.find({
      loom_id: loom._id,
      timestamp: { $gte: last24h }
    }).sort({ timestamp: 1 }).limit(720); // 2-min intervals = 720 logs per day

    res.json({ loom, logs });
  } catch (error) {
    console.error('Get loom detail error:', error);
    res.status(500).json({ error: 'Failed to fetch loom details' });
  }
});

// Get loom timeline (24h)
router.get('/:id/timeline', async (req, res) => {
  try {
    const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    
    const logs = await LoomLog.find({
      loom_id: req.params.id,
      timestamp: { $gte: last24h }
    }).sort({ timestamp: 1 });

    res.json({ timeline: logs });
  } catch (error) {
    console.error('Timeline error:', error);
    res.status(500).json({ error: 'Failed to fetch timeline' });
  }
});

// Get offline history
router.get('/:id/offline-history', async (req, res) => {
  try {
    const days = parseInt(req.query.days) || 7;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const offlineLogs = await LoomLog.find({
      loom_id: req.params.id,
      timestamp: { $gte: startDate },
      status: 'offline'
    }).sort({ timestamp: -1 });

    res.json({ offline_history: offlineLogs });
  } catch (error) {
    console.error('Offline history error:', error);
    res.status(500).json({ error: 'Failed to fetch offline history' });
  }
});

// Get stop reason breakdown
router.get('/:id/stop-reasons', async (req, res) => {
  try {
    const days = parseInt(req.query.days) || 7;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const stopReasons = await LoomLog.aggregate([
      {
        $match: {
          loom_id: req.params.id,
          timestamp: { $gte: startDate },
          status: 'stopped',
          stop_reason: { $ne: null }
        }
      },
      {
        $group: {
          _id: '$stop_reason',
          count: { $sum: 1 }
        }
      },
      {
        $sort: { count: -1 }
      }
    ]);

    res.json({ stop_reasons: stopReasons });
  } catch (error) {
    console.error('Stop reasons error:', error);
    res.status(500).json({ error: 'Failed to fetch stop reasons' });
  }
});

// Create loom (Admin only)
router.post('/', checkRole(['SaaS Owner', 'Factory Admin']), async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    const { loom_number, target_picks } = req.body;

    const loom = await Loom.create({
      loom_number,
      factory_id: factoryId,
      target_picks,
      status: 'offline'
    });

    res.status(201).json({ loom });
  } catch (error) {
    console.error('Create loom error:', error);
    res.status(500).json({ error: 'Failed to create loom' });
  }
});

// Update loom
router.put('/:id', checkRole(['SaaS Owner', 'Factory Admin', 'Supervisor']), async (req, res) => {
  try {
    const loom = await Loom.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );

    if (!loom) {
      return res.status(404).json({ error: 'Loom not found' });
    }

    res.json({ loom });
  } catch (error) {
    console.error('Update loom error:', error);
    res.status(500).json({ error: 'Failed to update loom' });
  }
});

// Get long stops
router.get('/:id/long-stops', async (req, res) => {
  try {
    const days = parseInt(req.query.days) || 7;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const longStops = await LongStop.find({
      loom_id: req.params.id,
      start_time: { $gte: startDate }
    }).sort({ start_time: -1 });

    res.json({ long_stops: longStops });
  } catch (error) {
    console.error('Long stops error:', error);
    res.status(500).json({ error: 'Failed to fetch long stops' });
  }
});

module.exports = router;