const express = require('express');
const { checkRole } = require('../middleware/auth.middleware');
const {
  createAssignments,
  endAssignment,
  getAssignments,
  getCurrentShift,
  getFactoryId,
  getGroups,
  jsonSafe,
  getShifts,
  getWeaverReports,
  getWeavers,
  updateAssignment,
} = require('../services/weaverAssignmentService');

const router = express.Router();

router.get('/shifts', async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    const current = await getCurrentShift(factoryId);
    res.json(jsonSafe({ shifts: await getShifts(factoryId), current_shift: current }));
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message || 'Failed to fetch shifts' });
  }
});

router.get('/groups', async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    res.json(jsonSafe({ groups: await getGroups(factoryId) }));
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message || 'Failed to fetch loom groups' });
  }
});

router.get('/weavers', async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    res.json(jsonSafe({ weavers: await getWeavers(factoryId) }));
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message || 'Failed to fetch weavers' });
  }
});

router.get('/assignments', async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    res.json(jsonSafe({ assignments: await getAssignments({ factoryId, date: req.query.date, shiftKey: req.query.shift_key || req.query.shift_id, machineKey: req.query.machine_key, weaverId: req.query.weaver_id, includeInactive: req.query.include_inactive === 'true', startDate: req.query.start_date, endDate: req.query.end_date, page: req.query.page, limit: req.query.limit }) }));
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message || 'Failed to fetch assignments' });
  }
});

router.post('/assignments', checkRole(), async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    const weaverIds = Array.isArray(req.body.weaver_ids) ? req.body.weaver_ids : [req.body.weaver_id];
    const result = await createAssignments({
      factoryId,
      groupId: req.body.loom_group_id ?? req.body.group_id,
      machineKeys: Array.isArray(req.body.machine_keys) ? req.body.machine_keys : (req.body.machine_key ? [req.body.machine_key] : []),
      weaverIds,
      shiftId: req.body.shift_id,
      shiftKey: req.body.shift_key,
      assignmentDate: req.body.assignment_date,
      assignedAt: req.body.assigned_at,
      isActive: req.body.is_active,
      endedAt: req.body.ended_at,
      user: req.user,
    });
    res.status(201).json(jsonSafe({ ...result, message: 'Weaver assignment(s) saved without creating duplicates.' }));
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message || 'Failed to create assignments' });
  }
});

router.patch('/assignments/:id', checkRole(), async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    res.json(jsonSafe({ assignment: await updateAssignment({ factoryId, assignmentId: req.params.id, changes: req.body, user: req.user }) }));
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message || 'Failed to update assignment' });
  }
});

router.post('/assignments/:id/end', checkRole(), async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    res.json(jsonSafe({ assignment: await endAssignment(factoryId, req.params.id), message: 'Assignment ended. History was preserved.' }));
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message || 'Failed to end assignment' });
  }
});

router.get('/weavers/:weaverId/history', async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    res.json(jsonSafe({ assignments: await getAssignments({ factoryId, weaverId: req.params.weaverId, includeInactive: true, startDate: req.query.start_date, endDate: req.query.end_date, page: req.query.page, limit: req.query.limit }) }));
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message || 'Failed to fetch Weaver assignment history' });
  }
});

router.get('/groups/:groupId/history', async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    res.json(jsonSafe({ assignments: await getAssignments({ factoryId, groupId: req.params.groupId, includeInactive: true, startDate: req.query.start_date, endDate: req.query.end_date, page: req.query.page, limit: req.query.limit }) }));
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message || 'Failed to fetch Loom Group assignment history' });
  }
});

router.get('/reports/daily', async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    const report = await getWeaverReports(factoryId, { date: req.query.date, shiftId: req.query.shift_id });
    res.json(jsonSafe({ report: report.rows, date: report.date, shift: report.shift, source: report.source }));
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message || 'Failed to generate daily Weaver report' });
  }
});

router.get('/reports/shift', async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    const report = await getWeaverReports(factoryId, { date: req.query.date, shiftId: req.query.shift_id });
    res.json(jsonSafe({ report: report.rows, date: report.date, shift: report.shift, source: report.source }));
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message || 'Failed to generate shift Weaver report' });
  }
});

module.exports = router;
