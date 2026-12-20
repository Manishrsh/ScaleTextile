const express = require('express');
const router = express.Router();
const { authenticateUser } = require('../middleware/auth.middleware');
const { getAssignments, getGroups, getLiveMonitoring, getShifts } = require('../services/weaverAssignmentService');

router.use(authenticateUser);

const getFactoryId = (user) => user?.factory_id?.id ?? user?.factory_id?._id ?? user?.factory_id ?? null;

// GET /api/analytics/weaver-performance
router.get('/weaver-performance', async (req, res) => {
  try {
    const { date, shift, weaverId: requestedWeaverId } = req.query;
    const factoryId = getFactoryId(req.user);
    const weaverId = Number(requestedWeaverId);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) || !['A', 'B', 'C'].includes(shift) || !Number.isInteger(weaverId) || weaverId < 1) {
      return res.status(400).json({ error: 'Valid date, shift, and weaverId are required' });
    }
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required to view analytics' });

    const shifts = await getShifts(factoryId);
    const shiftId = shifts.find((item) => item.shift_code === shift)?.id;
    if (!shiftId) return res.status(404).json({ error: 'Shift not found in this factory' });
    const assignments = await getAssignments({ factoryId, date, shiftId, weaverId, includeInactive: false, limit: 500 });
    const live = await getLiveMonitoring(factoryId);
    const rows = assignments.map((assignment) => {
      const groupRows = live.filter((loom) => loom.loom_group?.id === assignment.loom_group_id);
      const efficiencyRows = groupRows.filter((loom) => loom.efficiency > 0);
      return {
        interval: 'Current group snapshot',
        efficiency: efficiencyRows.length ? Math.round(efficiencyRows.reduce((sum, loom) => sum + loom.efficiency, 0) / efficiencyRows.length) : 0,
        production: groupRows.reduce((sum, loom) => sum + loom.picks, 0),
        stops: groupRows.reduce((sum, loom) => sum + loom.stops, 0),
        weaver_id: assignment.weaver_id,
        weaver_name: assignment.weaver?.name || null,
        group_id: assignment.loom_group_id,
        group_name: assignment.loom_group?.name || null,
        allocation_note: 'Group-level snapshot only. No individual Loom allocation or Weaver production attribution is assumed.',
      };
    });
    res.json({ data: rows, source: 'tbl_loom_group_weaver_assignment + raw_data_loom_current' });

  } catch (error) {
    console.error('Weaver analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch weaver analytics' });
  }
});

function generateEmptyIntervals(shiftWindow) {
  const intervals = [];
  for (let i = 0; i < 4; i++) {
    const start = new Date(shiftWindow.start.getTime() + i * 2 * 60 * 60 * 1000);
    const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
    const startStr = start.toISOString().slice(11, 16);
    const endStr = end.toISOString().slice(11, 16);

    intervals.push({
      label: `${startStr}-${endStr}`,
      start,
      efficiency: 0,
      production: 0,
      stops: 0
    });
  }
  return intervals;
}

module.exports = router;
