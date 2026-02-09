const express = require('express');
const router = express.Router();
const { authenticateUser, checkRole } = require('../middleware/auth.middleware');
const Employee = require('../models/Employee.model');
const Attendance = require('../models/Attendance.model');
const PunchLog = require('../models/PunchLog.model');
const Loom = require('../models/Loom.model');

router.use(authenticateUser);

// Get all employees
router.get('/employees', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    const employees = await Employee.find({ factory_id: factoryId });
    res.json({ employees });
  } catch (error) {
    console.error('Get employees error:', error);
    res.status(500).json({ error: 'Failed to fetch employees' });
  }
});

// Add employee
router.post('/employees', checkRole(['SaaS Owner', 'Factory Admin']), async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    const employeeData = { ...req.body, factory_id: factoryId };
    
    const employee = await Employee.create(employeeData);
    res.status(201).json({ employee });
  } catch (error) {
    console.error('Add employee error:', error);
    res.status(500).json({ error: 'Failed to add employee' });
  }
});

// Get attendance
router.get('/attendance', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    const roleName = req.user.role_id?.name;
    const date = req.query.date ? new Date(req.query.date) : new Date();
    date.setHours(0, 0, 0, 0);

    let query = {
      factory_id: factoryId,
      date: { $gte: date, $lt: new Date(date.getTime() + 24 * 60 * 60 * 1000) }
    };

    // Weavers see only their own attendance
    if (roleName === 'Weaver') {
      const employee = await Employee.findOne({
        factory_id: factoryId,
        email: req.user.email
      });
      if (employee) {
        query.employee_id = employee._id;
      }
    }

    const attendance = await Attendance.find(query)
      .populate('employee_id', 'name employee_id type')
      .populate('assigned_loom_id', 'loom_number')
      .sort({ punch_in: -1 });

    res.json({ attendance });
  } catch (error) {
    console.error('Get attendance error:', error);
    res.status(500).json({ error: 'Failed to fetch attendance' });
  }
});

// Process punch log (called by biometric machine)
router.post('/punch', async (req, res) => {
  try {
    const { employee_id, punch_type, timestamp, factory_id } = req.body;

    // Create punch log
    await PunchLog.create({
      employee_id,
      factory_id,
      timestamp: timestamp || new Date(),
      punch_type
    });

    // Update attendance record
    const employee = await Employee.findById(employee_id);
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const today = new Date(timestamp || Date.now());
    today.setHours(0, 0, 0, 0);

    let attendance = await Attendance.findOne({
      employee_id,
      date: { $gte: today, $lt: new Date(today.getTime() + 24 * 60 * 60 * 1000) }
    });

    if (!attendance) {
      attendance = await Attendance.create({
        employee_id,
        factory_id,
        date: today,
        punch_in: punch_type === 'IN' ? timestamp : null,
        punch_out: punch_type === 'OUT' ? timestamp : null
      });
    } else {
      if (punch_type === 'IN' && !attendance.punch_in) {
        attendance.punch_in = timestamp;
      } else if (punch_type === 'OUT') {
        attendance.punch_out = timestamp;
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
router.post('/weaver-loom-mapping', checkRole(['SaaS Owner', 'Factory Admin', 'Supervisor']), async (req, res) => {
  try {
    const { weaver_id, loom_id } = req.body;

    // Update loom
    await Loom.findByIdAndUpdate(loom_id, {
      assigned_weaver_id: weaver_id
    });

    res.json({ message: 'Mapping updated successfully' });
  } catch (error) {
    console.error('Mapping error:', error);
    res.status(500).json({ error: 'Failed to update mapping' });
  }
});

// Get current mappings
router.get('/weaver-loom-mapping', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    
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
