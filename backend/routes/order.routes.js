const express = require('express');
const router = express.Router();
const { authenticateUser, checkRole } = require('../middleware/auth.middleware');
const Order = require('../models/Order.model');
const Beam = require('../models/Beam.model');

router.use(authenticateUser);

// Get all orders
router.get('/', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    const orders = await Order.find({ factory_id: factoryId })
      .populate('article_id')
      .sort({ created_at: -1 });
    res.json({ orders });
  } catch (error) {
    console.error('Get orders error:', error);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

// Create order
router.post('/', checkRole(['SaaS Owner', 'Factory Admin']), async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    const orderData = { ...req.body, factory_id: factoryId };
    orderData.remaining_length = orderData.total_length;
    
    const order = await Order.create(orderData);
    res.status(201).json({ order });
  } catch (error) {
    console.error('Create order error:', error);
    res.status(500).json({ error: 'Failed to create order' });
  }
});

// Get beams
router.get('/beams', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    const beams = await Beam.find({ factory_id: factoryId })
      .populate('order_id')
      .populate('assigned_loom_id')
      .sort({ created_at: -1 });
    
    const beamsWithRemaining = beams.map(beam => ({
      ...beam.toObject(),
      remaining_length: beam.total_length - beam.used_length
    }));

    res.json({ beams: beamsWithRemaining });
  } catch (error) {
    console.error('Get beams error:', error);
    res.status(500).json({ error: 'Failed to fetch beams' });
  }
});

// Create beam
router.post('/beams', checkRole(['SaaS Owner', 'Factory Admin']), async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    const beamData = { ...req.body, factory_id: factoryId };
    beamData.remaining_length = beamData.total_length;
    
    const beam = await Beam.create(beamData);
    res.status(201).json({ beam });
  } catch (error) {
    console.error('Create beam error:', error);
    res.status(500).json({ error: 'Failed to create beam' });
  }
});

// Update beam usage
router.put('/beams/:id/usage', async (req, res) => {
  try {
    const { used_length } = req.body;
    const beam = await Beam.findById(req.params.id);
    
    if (!beam) {
      return res.status(404).json({ error: 'Beam not found' });
    }

    beam.used_length = used_length;
    beam.remaining_length = beam.total_length - used_length;
    
    if (beam.remaining_length <= 0) {
      beam.status = 'exhausted';
    }

    await beam.save();
    res.json({ beam });
  } catch (error) {
    console.error('Update beam error:', error);
    res.status(500).json({ error: 'Failed to update beam' });
  }
});

module.exports = router;
