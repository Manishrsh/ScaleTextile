const express = require('express');
const router = express.Router();
const { authenticateUser } = require('../middleware/auth.middleware');
const { getAssignments, getLiveMonitoring, getShifts, getWeavers } = require('../services/weaverAssignmentService');
const readModels = require('../services/simplifiedReadModelService');

router.use(authenticateUser);

const getFactoryId = (user) => user?.factory_id?.id ?? user?.factory_id?._id ?? user?.factory_id ?? null;

const averageEfficiency = (rows) => {
  const values = rows.map((row) => Number(row.efficiency)).filter((value) => value > 0);
  return values.length ? Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10 : 0;
};
const sumField = (rows, field) => rows.reduce((sum, row) => sum + (Number(row[field]) || 0), 0);
const snapshotTimeLabel = (value) => {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? 'Shift snapshot' : parsed.toISOString().slice(11, 16);
};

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
    const shiftTiming = shifts.find((item) => item.shift_code === shift);
    if (!shiftTiming) return res.status(404).json({ error: 'Shift not found in this factory' });

    const [assignments, weavers] = await Promise.all([
      getAssignments({ factoryId, date, shiftKey: shift, weaverId, includeInactive: false, limit: 500 }),
      getWeavers(factoryId),
    ]);
    const weaver = weavers.find((item) => item.id === weaverId) || null;
    const weaverMeta = {
      weaver_id: weaverId,
      weaver_name: weaver?.name || null,
      employee_id: weaver?.employee_id || null,
    };
    const assignedMachines = [...new Set(assignments.map((assignment) => assignment.machine_key).filter(Boolean))].sort();
    const base = { date, shift, assigned_machine_keys: assignedMachines, ...weaverMeta };

    if (!assignedMachines.length) {
      return res.json({ data: [], source: 'public.weaver_assignments', ...base });
    }

    const assignedSet = new Set(assignedMachines);
    const summaryRows = (await readModels.getSummaryRows({ date, shift }))
      .filter((row) => assignedSet.has(row.machine));
    if (summaryRows.length) {
      const bySnapshot = new Map();
      summaryRows.forEach((row) => {
        const snapshot = row.snapshot_time || row.time;
        const parsed = snapshot ? new Date(snapshot) : null;
        const key = parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString() : 'shift';
        bySnapshot.set(key, [...(bySnapshot.get(key) || []), row]);
      });
      const windowLabel = `${String(shiftTiming.start_time).slice(0, 5)}–${String(shiftTiming.end_time).slice(0, 5)}`;
      const rows = [...bySnapshot.entries()]
        .sort(([a], [b]) => String(a).localeCompare(String(b)))
        .map(([snapshot, bucket]) => ({
          interval: bySnapshot.size === 1 ? `Shift ${shift} (${windowLabel})` : `Snapshot ${snapshotTimeLabel(snapshot)}`,
          efficiency: averageEfficiency(bucket),
          production: sumField(bucket, 'picks'),
          stops: sumField(bucket, 'stops'),
          machine_count: bucket.length,
          source: 'public.daily_shift_summary',
          ...base,
        }));
      return res.json({ data: rows, source: 'public.weaver_assignments + public.daily_shift_summary', ...base });
    }

    const liveRows = (await getLiveMonitoring(factoryId)).filter((loom) => assignedSet.has(loom.machine));
    const rows = liveRows.length
      ? [{
        interval: 'Current snapshot',
        efficiency: averageEfficiency(liveRows),
        production: sumField(liveRows, 'picks'),
        stops: sumField(liveRows, 'stops'),
        machine_count: liveRows.length,
        source: 'public.live_data',
        ...base,
      }]
      : [];
    return res.json({ data: rows, source: 'public.weaver_assignments + public.live_data', ...base });
  } catch (error) {
    console.error('Weaver analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch weaver analytics' });
  }
});

module.exports = router;
