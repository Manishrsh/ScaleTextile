const express = require('express');
const router = express.Router();
const { authenticateUser, checkRole } = require('../middleware/auth.middleware');
const Order = require('../models/Order.model');
const Article = require('../models/Article.model');
const Loom = require('../models/Loom.model');
const rawDataService = require('../services/rawDataService');
const operationalReadModelService = require('../services/operationalReadModelService');

const getFactoryId = user => user?.factory_id?.id ?? user?.factory_id?._id ?? user?.factory_id ?? null;
const normalizeMachine = machine => String(machine ?? '').replace(/^L-/, '').replace(/^0+/, '') || '0';
const getPage = query => {
  const page = Number(query.page ?? 1);
  const limit = Number(query.limit ?? 50);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) return null;
  return { page, limit, skip: (page - 1) * limit };
};

async function getScopedOrderFeed(factoryId) {
  const [rawOrders, factoryLooms] = await Promise.all([
    operationalReadModelService.getCurrentOrders().catch(() => rawDataService.getOrderData()),
    Loom.find({ factory_id: factoryId }),
  ]);
  const allowedMachines = new Set(factoryLooms.map(loom => normalizeMachine(loom.loom_number)));
  return rawOrders.filter(order => allowedMachines.has(normalizeMachine(order.machine)));
}

router.use(authenticateUser);

router.get('/', async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    const pagination = getPage(req.query);
    if (factoryId == null) return res.status(403).json({ error: 'Factory access is required' });
    if (!pagination) return res.status(400).json({ error: 'Invalid pagination parameters' });

    const scopedOrders = await getScopedOrderFeed(factoryId);
    const total = scopedOrders.length;
    const orders = scopedOrders.slice(pagination.skip, pagination.skip + pagination.limit).map(order => {
      const setLength = Number(order.setorderlength) || 5000;
      const actualLength = Number(order.actualorderlength) > 0
        ? Number(order.actualorderlength)
        : Math.round(Number(order.setclothlength || 0) * 10);
      const remaining = Math.max(0, setLength - actualLength);

      return {
        _id: `ord-${order.machine}`,
        order_number: `ORD-${order.machine}`,
        customer_name: null,
        article_name: order.article,
        total_length: setLength,
        produced_length: actualLength,
        remaining_length: Math.round(remaining * 10) / 10,
        machine: order.machine,
        setclothlength: order.setclothlength,
        actualclothlength: order.actualclothlength,
        status: actualLength >= setLength ? 'completed' : 'in_progress',
        progress: setLength > 0 ? Math.min(100, Math.max(0, (actualLength / setLength) * 100)).toFixed(1) : '0.0',
      };
    });

    res.json({ orders, pagination: { page: pagination.page, limit: pagination.limit, total, totalPages: Math.ceil(total / pagination.limit) } });
  } catch (error) {
    console.error('Get orders error:', error);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

router.post('/', checkRole(), async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory access is required' });

    const body = req.body || {};
    const allowedFields = ['order_number', 'article_id', 'customer_name', 'total_length', 'start_date', 'target_date'];
    if (Object.keys(body).some(field => !allowedFields.includes(field))) {
      return res.status(400).json({ error: 'Unsupported order fields; customer IDs are not part of this order schema' });
    }

    const orderNumber = typeof body.order_number === 'string' ? body.order_number.trim() : '';
    const articleId = Number(body.article_id);
    const totalLength = Number(body.total_length);
    if (!orderNumber || orderNumber.length > 50 || !Number.isInteger(articleId) || articleId < 1 ||
        !Number.isFinite(totalLength) || totalLength <= 0 || totalLength > 100000000) {
      return res.status(400).json({ error: 'Valid order_number, article_id, and total_length are required' });
    }

    const article = await Article.findOne({ _id: articleId, factory_id: factoryId });
    if (!article) return res.status(400).json({ error: 'Article does not belong to this factory' });

    const parseOptionalDate = value => {
      if (value === undefined || value === null || value === '') return null;
      const date = new Date(value);
      return Number.isNaN(date.getTime()) ? false : date;
    };
    const startDate = parseOptionalDate(body.start_date);
    const targetDate = parseOptionalDate(body.target_date);
    if (startDate === false || targetDate === false || (startDate && targetDate && targetDate < startDate)) {
      return res.status(400).json({ error: 'Invalid order dates' });
    }

    const order = await Order.create({
      order_number: orderNumber,
      article_id: articleId,
      customer_name: body.customer_name == null ? null : String(body.customer_name).trim(),
      total_length: totalLength,
      produced_length: 0,
      remaining_length: totalLength,
      start_date: startDate,
      target_date: targetDate,
      status: 'pending',
      factory_id: factoryId,
    });
    res.status(201).json({ order });
  } catch (error) {
    console.error('Create order error:', error);
    res.status(error.code === 'P2002' ? 409 : 500).json({ error: error.code === 'P2002' ? 'Order number already exists' : 'Failed to create order' });
  }
});

router.get('/beams', async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    const pagination = getPage(req.query);
    if (factoryId == null) return res.status(403).json({ error: 'Factory access is required' });
    if (!pagination) return res.status(400).json({ error: 'Invalid pagination parameters' });

    const scopedOrders = await getScopedOrderFeed(factoryId);
    const total = scopedOrders.length;
    const beams = scopedOrders.slice(pagination.skip, pagination.skip + pagination.limit).map((order, index) => ({
      _id: `bm-${order.machine}`,
      beam_number: `BM-${String(pagination.skip + index + 1).padStart(3, '0')}`,
      total_length: order.setclothlength || 500,
      used_length: order.actualclothlength || 100,
      remaining_length: Math.max(0, (order.setclothlength || 500) - (order.actualclothlength || 100)),
      assigned_loom: `L-${order.machine}`,
      article: order.article,
      status: (order.setclothlength - order.actualclothlength) <= 0 ? 'exhausted' : 'active',
    }));

    res.json({ beams, pagination: { page: pagination.page, limit: pagination.limit, total, totalPages: Math.ceil(total / pagination.limit) } });
  } catch (error) {
    console.error('Get beams error:', error);
    res.status(500).json({ error: 'Failed to fetch beams' });
  }
});

module.exports = router;
