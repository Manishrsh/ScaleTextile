const express = require('express');
const router = express.Router();
const { randomUUID } = require('node:crypto');
const { authenticateUser, checkRole, hasExplicitPermission } = require('../middleware/auth.middleware');
const { prisma } = require('../db');
const Employee = require('../models/Employee.model');
const Attendance = require('../models/Attendance.model');
const PunchLog = require('../models/PunchLog.model');
const Loom = require('../models/Loom.model');
const { addDays, getDailyRows } = require('../services/weaverEfficiencyService');
const weaverAssignmentRoutes = require('./weaver-assignment.routes');

router.use(authenticateUser);
router.use('/weaver-assignments', weaverAssignmentRoutes);

const getFactoryId = (user) => user?.factory_id?.id ?? user?.factory_id?._id ?? user?.factory_id ?? null;
const parsePagination = (query) => {
  const page = Number.isInteger(Number(query.page)) && Number(query.page) > 0 ? Number(query.page) : 1;
  const requestedLimit = Number(query.limit);
  const limit = Number.isInteger(requestedLimit) && requestedLimit > 0 ? Math.min(requestedLimit, 100) : 50;
  return { page, limit, skip: (page - 1) * limit };
};

router.get('/employee-roles', async (req, res) => {
  try {
    const roles = await prisma.roles.findMany({
      where: { is_active: true },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
    res.json({ roles });
  } catch (error) {
    console.error('Get employee roles error:', error);
    res.status(500).json({ error: 'Failed to fetch employee roles' });
  }
});

// Get all employees
router.get('/employees', async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required to view employees' });
    const { page, limit, skip } = parsePagination(req.query);
    const [employees, total] = await Promise.all([
      Employee.find({ factory_id: factoryId }).populate('role_id', 'name').sort({ id: 1 }).skip(skip).limit(limit),
      Employee.countDocuments({ factory_id: factoryId }),
    ]);
    res.json({ employees, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) {
    console.error('Get employees error:', error);
    res.status(500).json({ error: 'Failed to fetch employees' });
  }
});

// Add employee
router.post('/employees', checkRole(), async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required to add employees' });
    const { name, role_id, type, phone, email, shift, is_active, hired_date } = req.body;
    if (typeof name !== 'string' || !name.trim()) return res.status(400).json({ error: 'Employee name is required' });
    const roleId = Number(role_id);
    if (!Number.isInteger(roleId) || roleId < 1) return res.status(400).json({ error: 'A valid system role is required' });
    const role = await prisma.roles.findFirst({ where: { id: roleId, is_active: true }, select: { id: true } });
    if (!role) return res.status(400).json({ error: 'Selected system role is not active' });
    const employeeData = Object.fromEntries(
      Object.entries({ name: name.trim(), role_id: role.id, type, phone, email, shift, is_active, hired_date, factory_id: factoryId })
        .filter(([, value]) => value !== undefined),
    );
    const employee = await prisma.$transaction(async (tx) => {
      const created = await tx.employees.create({
        data: { ...employeeData, employee_id: `pending-${randomUUID()}` },
      });
      return tx.employees.update({
        where: { id: created.id },
        data: { employee_id: String(created.id) },
      });
    });
    res.status(201).json({ employee: { ...employee, _id: employee.id } });
  } catch (error) {
    console.error('Add employee error:', error);
    res.status(500).json({ error: 'Failed to add employee' });
  }
});

// Update employee
router.put('/employees/:id', checkRole(), async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    const employeeId = Number(req.params.id);
    if (!Number.isInteger(employeeId) || employeeId < 1) return res.status(400).json({ error: 'Invalid employee id' });
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required to update employees' });
    const { name, role_id, type, phone, email, shift, is_active, hired_date } = req.body;
    const updates = Object.fromEntries(Object.entries({ name, type, phone, email, shift, is_active, hired_date }).filter(([, value]) => value !== undefined));
    if (role_id !== undefined) {
      const roleId = Number(role_id);
      if (!Number.isInteger(roleId) || roleId < 1) return res.status(400).json({ error: 'A valid system role is required' });
      const role = await prisma.roles.findFirst({ where: { id: roleId, is_active: true }, select: { id: true } });
      if (!role) return res.status(400).json({ error: 'Selected system role is not active' });
      updates.role_id = role.id;
    }
    const employee = await Employee.findOneAndUpdate(
      { _id: employeeId, factory_id: factoryId },
      updates,
      { new: true }
    );
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    res.json({ employee });
  } catch (error) {
    console.error('Update employee error:', error);
    res.status(500).json({ error: 'Failed to update employee' });
  }
});

// Delete employee
router.delete('/employees/:id', checkRole(), async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    const employeeId = Number(req.params.id);
    if (!Number.isInteger(employeeId) || employeeId < 1) return res.status(400).json({ error: 'Invalid employee id' });
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required to delete employees' });
    const employee = await Employee.findOneAndDelete({ _id: employeeId, factory_id: factoryId });
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    res.json({ message: 'Employee deleted successfully' });
  } catch (error) {
    console.error('Delete employee error:', error);
    res.status(500).json({ error: 'Failed to delete employee' });
  }
});

// Get daily weaver efficiency for a week
// Query: GET /api/transactions/weaver-daily-efficiency?weaver_id=xxx&startDate=2026-02-10&endDate=2026-02-16
router.get('/weaver-daily-efficiency', async (req, res) => {
  try {
    const { weaver_id, startDate, endDate } = req.query;
    const factoryId = getFactoryId(req.user);
    const weaverId = Number(weaver_id);
    if (!Number.isInteger(weaverId) || weaverId < 1 || !/^\d{4}-\d{2}-\d{2}$/.test(String(startDate || '')) || !/^\d{4}-\d{2}-\d{2}$/.test(String(endDate || '')) || startDate > endDate) {
      return res.status(400).json({ error: 'Valid weaver_id, startDate, and endDate are required' });
    }
    const dayCount = Math.round((Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86400000) + 1;
    if (dayCount > 31) return res.status(400).json({ error: 'Date range cannot exceed 31 days' });
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required to view efficiency' });

    const weaver = await Employee.findOne({ _id: weaverId, factory_id: factoryId, type: { $in: ['weaver', 'Weaver'] } });
    if (!weaver) return res.status(404).json({ error: 'Weaver not found in this factory' });
    const dailyValues = await getDailyRows({ factoryId, weaverId, startDate, endDate });
    const valuesByDate = new Map(dailyValues.map((row) => [row.date, row]));
    const dailyEfficiency = [];
    for (let date = startDate; date <= endDate; date = addDays(date, 1)) {
      const row = valuesByDate.get(date);
      const sampleCount = Number(row?.sample_count) || 0;
      const efficiency = sampleCount ? (Number(row.efficiency_sum) || 0) / sampleCount : 0;
      dailyEfficiency.push({
        date,
        efficiency: Math.round(efficiency * 10) / 10,
      });
    }

    res.json({ daily_efficiency: dailyEfficiency, source: 'public.daily_shift_summary' });
  } catch (error) {
    console.error('Get weaver daily efficiency error:', error);
    res.status(500).json({ error: 'Failed to fetch weaver efficiency data' });
  }
});

// Get attendance
router.get('/attendance', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?.id ?? req.user.factory_id?._id ?? req.user.factory_id;
    const canViewAll = await hasExplicitPermission(req.user, 'api:attendance.view_all');
    const date = req.query.date ? new Date(req.query.date) : new Date();
    if (Number.isNaN(date.getTime())) return res.status(400).json({ error: 'Invalid attendance date' });
    date.setHours(0, 0, 0, 0);

    const query = { date: { $gte: date, $lt: new Date(date.getTime() + 24 * 60 * 60 * 1000) } };
    if (!canViewAll) {
      if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required to view attendance' });
      query.factory_id = factoryId;
      const employee = await Employee.findOne({ factory_id: factoryId, email: req.user.email });
      query.employee_id = employee?._id ?? -1;
    }

    const { page, limit, skip } = parsePagination(req.query);
    const [attendance, total] = await Promise.all([
      Attendance.find(query)
        .populate('employee_id', 'name employee_id type')
        .populate('assigned_loom_id', 'loom_number')
        .sort({ punch_in: -1 })
        .skip(skip)
        .limit(limit),
      Attendance.countDocuments(query),
    ]);

    res.json({ attendance, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) {
    console.error('Get attendance error:', error);
    res.status(500).json({ error: 'Failed to fetch attendance' });
  }
});

// Process punch log (called by biometric machine)
router.post('/punch', async (req, res) => {
  try {
    const { employee_id, punch_type, timestamp } = req.body;
    const factoryId = getFactoryId(req.user);
    const employeeId = Number(employee_id);
    const punchAt = timestamp ? new Date(timestamp) : new Date();
    if (!Number.isInteger(employeeId) || employeeId < 1 || !['IN', 'OUT'].includes(punch_type) || Number.isNaN(punchAt.getTime())) {
      return res.status(400).json({ error: 'Valid employee_id, punch_type, and timestamp are required' });
    }
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required to record punches' });

    // The authenticated user controls the factory boundary, not the request body.
    const employee = await Employee.findOne({ _id: employeeId, factory_id: factoryId });
    if (!employee) return res.status(404).json({ error: 'Employee not found' });
    const employeeFactoryId = employee.factory_id?.id ?? employee.factory_id?._id ?? employee.factory_id;
    if (Number(employeeFactoryId) !== Number(factoryId)) return res.status(403).json({ error: 'Employee is outside the authorized factory' });

    await PunchLog.create({
      employee_id: employeeId,
      factory_id: factoryId,
      timestamp: punchAt,
      punch_type
    });
    const today = new Date(punchAt);
    today.setHours(0, 0, 0, 0);

    let attendance = await Attendance.findOne({
      employee_id: employeeId,
      factory_id: factoryId,
      date: { $gte: today, $lt: new Date(today.getTime() + 24 * 60 * 60 * 1000) }
    });

    if (!attendance) {
      attendance = await Attendance.create({
        employee_id: employeeId,
        factory_id: factoryId,
        date: today,
        punch_in: punch_type === 'IN' ? punchAt : null,
        punch_out: punch_type === 'OUT' ? punchAt : null
      });
    } else {
      if (punch_type === 'IN' && !attendance.punch_in) {
        attendance.punch_in = punchAt;
      } else if (punch_type === 'OUT') {
        attendance.punch_out = punchAt;
      }

      // Calculate total hours
      if (attendance.punch_in && attendance.punch_out) {
        const diff = new Date(attendance.punch_out) - new Date(attendance.punch_in);
        attendance.total_hours = diff / (1000 * 60 * 60);
      }

      await attendance.save();
    }

    res.json({ message: 'Punch recorded', attendance });
  } catch (error) {
    console.error('Punch error:', error);
    res.status(500).json({ error: 'Failed to process punch' });
  }
});

// Weaver-Loom mapping
router.post('/weaver-loom-mapping', checkRole(), async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    const weaverId = Number(req.body.weaver_id);
    const loomId = Number(req.body.loom_id);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required to update mappings' });
    if (!Number.isInteger(weaverId) || weaverId < 1 || !Number.isInteger(loomId) || loomId < 1) {
      return res.status(400).json({ error: 'Valid weaver_id and loom_id are required' });
    }

    const [loom, weaver] = await Promise.all([
      Loom.findOne({ _id: loomId, factory_id: factoryId }),
      // Employee records use the lowercase value "weaver". Resolve by id and
      // factory first so older records using "Weaver" remain compatible too.
      Employee.findOne({ _id: weaverId, factory_id: factoryId }),
    ]);
    if (!loom || !weaver || String(weaver.type || '').trim().toLowerCase() !== 'weaver') {
      return res.status(404).json({ error: 'Loom or weaver not found in this factory' });
    }
    await Loom.findOneAndUpdate(
      { _id: loomId, factory_id: factoryId },
      { assigned_weaver_id: weaverId },
      { new: true }
    );

    res.json({ message: 'Mapping updated successfully' });
  } catch (error) {
    console.error('Mapping error:', error);
    res.status(500).json({ error: 'Failed to update mapping' });
  }
});

// Get current mappings
router.get('/weaver-loom-mapping', async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required to view mappings' });

    const looms = await Loom.find({
      factory_id: factoryId,
      assigned_weaver_id: { $ne: null }
    }).populate('assigned_weaver_id', 'name employee_id');

    res.json({ mappings: looms });
  } catch (error) {
    console.error('Get mappings error:', error);
    res.status(500).json({ error: 'Failed to fetch mappings' });
  }
});

module.exports = router;
