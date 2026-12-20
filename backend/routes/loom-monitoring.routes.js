const express = require('express');
const { getFactoryId, getLiveMonitoring, getMonitoringSummary, jsonSafe } = require('../services/weaverAssignmentService');

const router = express.Router();

const parsePagination = (query) => {
  const page = Math.max(Number(query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(query.limit) || 50, 1), 200);
  return { page, limit };
};

router.get('/', async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    const rows = await getLiveMonitoring(factoryId, {
      groupId: req.query.group_id,
      loom: req.query.loom,
      status: req.query.status,
    });
    const { page, limit } = parsePagination(req.query);
    const start = (page - 1) * limit;
    res.json(jsonSafe({
      monitoring: rows.slice(start, start + limit),
      pagination: { page, limit, total: rows.length, totalPages: Math.ceil(rows.length / limit) },
      source: 'public.raw_data_loom_current',
      stale_after_seconds: Number(process.env.LOOM_LIVE_STALE_SECONDS) || 300,
    }));
  } catch (error) {
    console.error('Live loom monitoring error:', error);
    res.status(error.status || 500).json({ error: error.message || 'Failed to fetch live loom monitoring' });
  }
});

router.get('/summary/group', async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    res.json(jsonSafe({ summary: await getMonitoringSummary(factoryId, { groupId: req.query.group_id }), source: 'public.raw_data_loom_current' }));
  } catch (error) {
    console.error('Group loom monitoring summary error:', error);
    res.status(error.status || 500).json({ error: error.message || 'Failed to fetch group monitoring summary' });
  }
});

router.get('/summary/factory', async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    res.json(jsonSafe({ summary: await getMonitoringSummary(factoryId), source: 'public.raw_data_loom_current' }));
  } catch (error) {
    console.error('Factory loom monitoring summary error:', error);
    res.status(error.status || 500).json({ error: error.message || 'Failed to fetch factory monitoring summary' });
  }
});

router.get('/:loom', async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    const rows = await getLiveMonitoring(factoryId, { loom: req.params.loom });
    if (!rows[0]) return res.status(404).json({ error: 'Loom not found in this factory' });
    res.json(jsonSafe({ monitoring: rows[0], source: 'public.raw_data_loom_current' }));
  } catch (error) {
    console.error('Single loom monitoring error:', error);
    res.status(error.status || 500).json({ error: error.message || 'Failed to fetch loom monitoring' });
  }
});

module.exports = router;
