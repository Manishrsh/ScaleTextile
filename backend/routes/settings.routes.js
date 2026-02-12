const express = require('express');
const router = express.Router();
const { authenticateUser, checkRole } = require('../middleware/auth.middleware');
const Settings = require('../models/Settings.model');
const Role = require('../models/Role.model');
const User = require('../models/User.model');

router.use(authenticateUser);

// Get settings
router.get('/', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    let settings = await Settings.findOne({ factory_id: factoryId });
    
    if (!settings) {
      // Create default settings
      settings = await Settings.create({
        factory_id: factoryId,
        shift_timings: {
          shift_a: { start: '06:00', end: '14:00' },
          shift_b: { start: '14:00', end: '22:00' },
          shift_c: { start: '22:00', end: '06:00' }
        },
        thresholds: {
          humidity: { min: 50, max: 70 },
          temperature: { min: 20, max: 30 },
          power_imbalance: 10,
          long_stop_minutes: 30,
          efficiency_target: 85
        },
        color_coding: {
          efficiency: {
            green: { min: 95, max: 100 },
            orange: { min: 90, max: 94 },
            red: { min: 0, max: 89 }
          },
          stops: {
            green: { min: 0, max: 14 },
            orange: { min: 15, max: 20 },
            red: { min: 21, max: 999 }
          }
        },
        whatsapp: {
          enabled: false,
          phone_numbers: []
        }
      });
    }

    res.json({ settings });
  } catch (error) {
    console.error('Get settings error:', error);
    res.status(500).json({ error: 'Failed to fetch settings' });
  }
});

// Update settings
router.put('/', checkRole(['SaaS Owner', 'Factory Admin']), async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    
    const settings = await Settings.findOneAndUpdate(
      { factory_id: factoryId },
      { ...req.body, updated_at: new Date() },
      { new: true, upsert: true }
    );

    res.json({ settings });
  } catch (error) {
    console.error('Update settings error:', error);
    res.status(500).json({ error: 'Failed to update settings' });
  }
});

// Get roles
router.get('/roles', checkRole(['SaaS Owner', 'Factory Admin']), async (req, res) => {
  try {
    const roles = await Role.find();
    res.json({ roles });
  } catch (error) {
    console.error('Get roles error:', error);
    res.status(500).json({ error: 'Failed to fetch roles' });
  }
});

// Update role permissions
router.put('/roles/:id', checkRole(['SaaS Owner']), async (req, res) => {
  try {
    const role = await Role.findByIdAndUpdate(
      req.params.id,
      { permissions: req.body.permissions },
      { new: true }
    );

    if (!role) {
      return res.status(404).json({ error: 'Role not found' });
    }

    res.json({ role });
  } catch (error) {
    console.error('Update role error:', error);
    res.status(500).json({ error: 'Failed to update role' });
  }
});

// Get users
router.get('/users', checkRole(['SaaS Owner', 'Factory Admin']), async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    const roleName = req.user.role_id?.name;

    let query = {};
    if (roleName === 'Factory Admin') {
      query.factory_id = factoryId;
    }

    const users = await User.find(query, { password: 0, _id: 0 })
      .populate('role_id')
      .populate('factory_id');

    res.json({ users });
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// Update user role
router.put('/users/:user_id/role', checkRole(['SaaS Owner', 'Factory Admin']), async (req, res) => {
  try {
    const { role_id } = req.body;
    
    const user = await User.findOneAndUpdate(
      { user_id: req.params.user_id },
      { role_id },
      { new: true }
    ).populate('role_id');

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ user });
  } catch (error) {
    console.error('Update user role error:', error);
    res.status(500).json({ error: 'Failed to update user role' });
  }
});

module.exports = router;
