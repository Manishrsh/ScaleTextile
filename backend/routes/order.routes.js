const express = require('express');
const router = express.Router();
const { authenticateUser, checkRole } = require('../middleware/auth.middleware');
const Order = require('../models/Order.model');
const Beam = require('../models/Beam.model');
const rawDataService = require('../services/rawDataService');

router.use(authenticateUser);

// Get all orders
router.get('/', async (req, res) => {
  try {
    const rawOrders = await rawDataService.getOrderData();
    const currentLooms = await rawDataService.getParsedShifts({ nr: 'Current' });

    const orders = rawOrders.map(o => {
      const loom = currentLooms.find(l => l.machine === o.machine);
      const setLength = o.setorderlength || 5000;
      const actualLength = o.actualorderlength > 0 ? o.actualorderlength : Math.round(o.setclothlength * 10);
      const remaining = Math.max(0, setLength - actualLength);

      return {
        _id: `ord-${o.machine}`,
        order_number: `ORD-${o.machine}`,
        customer_name: `Customer ${o.machine}`,
        article_name: o.article,
        total_length: setLength,
        produced_length: actualLength,
        remaining_length: Math.round(remaining * 10) / 10,
        machine: o.machine,
        setclothlength: o.setclothlength,
        actualclothlength: o.actualclothlength,
        status: actualLength >= setLength ? 'completed' : 'in_progress',
        progress: setLength > 0 ? Math.min(100, Math.max(0, ((actualLength / setLength) * 100))).toFixed(1) : '0.0',
        created_at: new Date()
      };
    });

    res.json({ orders });
  } catch (error) {
    console.error('Get orders error:', error);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

// Create order
router.post('/', checkRole(['SaaS Owner', 'Factory Admin']), async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id || req.user.factory_id;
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
    const rawOrders = await rawDataService.getOrderData();

    const beams = rawOrders.map((o, idx) => ({
      _id: `bm-${o.machine}`,
      beam_number: `BM-${String(idx + 1).padStart(3, '0')}`,
      total_length: o.setclothlength || 500,
      used_length: o.actualclothlength || 100,
      remaining_length: Math.max(0, (o.setclothlength || 500) - (o.actualclothlength || 100)),
      assigned_loom: `L-${o.machine}`,
      article: o.article,
      status: (o.setclothlength - o.actualclothlength) <= 0 ? 'exhausted' : 'active'
    }));

    res.json({ beams });
  } catch (error) {
    console.error('Get beams error:', error);
    res.status(500).json({ error: 'Failed to fetch beams' });
  }
});

module.exports = router;
