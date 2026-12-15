const express = require('express');
const router = express.Router();
const { authenticateUser } = require('../middleware/auth.middleware');
const Compressor = require('../models/Compressor.model');
const CompressorLog = require('../models/CompressorLog.model');

router.use(authenticateUser);

const getFactoryId = (user) => user?.factory_id?.id ?? user?.factory_id?._id ?? user?.factory_id ?? null;
const findScopedCompressor = (req) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return null;
  const factoryId = getFactoryId(req.user);
  if (factoryId == null) return null;
  return Compressor.findOne({ _id: id, factory_id: factoryId });
};

// Get all compressors
router.get('/', async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    const compressors = await Compressor.find({ factory_id: factoryId }).sort({ id: 1 });
    res.json({ compressors });
  } catch (error) {
    console.error('Get compressors error:', error);
    res.status(500).json({ error: 'Failed to fetch compressors' });
  }
});

// Get compressor details
router.get('/:id', async (req, res) => {
  try {
    const compressor = await findScopedCompressor(req);
    if (!compressor) return res.status(404).json({ error: 'Compressor not found' });

    const logs = await CompressorLog.find({
      compressor_id: compressor._id,
      factory_id: getFactoryId(req.user),
    }).sort({ timestamp: -1 }).limit(100);

    res.json({ compressor, logs });
  } catch (error) {
    console.error('Compressor detail error:', error);
    res.status(500).json({ error: 'Failed to fetch compressor details' });
  }
});

// Get maintenance alerts
router.get('/:id/maintenance', async (req, res) => {
  try {
    const compressor = await findScopedCompressor(req);
    if (!compressor) return res.status(404).json({ error: 'Compressor not found' });

    const now = new Date();
    const needsMaintenance = compressor.next_maintenance && compressor.next_maintenance < now;

    res.json({
      needs_maintenance: needsMaintenance,
      next_maintenance: compressor.next_maintenance,
      last_maintenance: compressor.last_maintenance,
      runtime_hours: compressor.runtime_hours
    });
  } catch (error) {
    console.error('Maintenance alert error:', error);
    res.status(500).json({ error: 'Failed to fetch maintenance data' });
  }
});

module.exports = router;
