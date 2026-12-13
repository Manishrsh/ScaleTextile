const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { authenticateUser, checkRole } = require('../middleware/auth.middleware');
const Settings = require('../models/Settings.model');
const Role = require('../models/Role.model');
const User = require('../models/User.model');
const Permission = require('../models/Permission.model');
const Factory = require('../models/Factory.model');

const generateUserId = () => `user_${crypto.randomBytes(6).toString('hex')}`;

const DEFAULT_MENU_PERMISSIONS = [
  'Dashboard', 'Loom Monitoring', 'Power Monitoring', 'H-Plant Monitoring',
  'Compressor Monitoring', 'Analytics', 'Order/Beam/Warp', 'Transactions',
  'Reports', 'Settings'
];

router.use(authenticateUser);

// Get settings
router.get('/', async (req, res) => {
  try {
    let factoryId = req.user.factory_id?._id || req.user.factory_id;
    if (!factoryId) {
      const factory = await Factory.findOne({ code: 'DEMO_FACTORY' });
      if (factory) factoryId = factory._id;
    }

    let settings = await Settings.findOne({ factory_id: factoryId });
    if (!settings && factoryId) {
      settings = await Settings.create({
        factory_id: factoryId,
        shift_timings: {
          shift_a: { name: 'Shift A', start: '06:00', end: '14:00' },
          shift_b: { name: 'Shift B', start: '14:00', end: '22:00' },
          shift_c: { name: 'Shift C', start: '22:00', end: '06:00' }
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
router.put('/', checkRole(['SaaS Owner', 'Factory Admin', 'Supervisor']), async (req, res) => {
  try {
    let factoryId = req.user.factory_id?._id || req.user.factory_id;
    if (!factoryId) {
      const factory = await Factory.findOne({ code: 'DEMO_FACTORY' });
      if (factory) factoryId = factory._id;
    }
    
    let settings = await Settings.findOne({ factory_id: factoryId });

    if (!settings) {
      settings = new Settings({
        factory_id: factoryId,
        shift_timings: {
          shift_a: { name: 'Shift A', start: '06:00', end: '14:00' },
          shift_b: { name: 'Shift B', start: '14:00', end: '22:00' },
          shift_c: { name: 'Shift C', start: '22:00', end: '06:00' }
        }
      });
    }

    if (req.body.shift_timings) {
      settings.shift_timings = { ...settings.shift_timings, ...req.body.shift_timings };
      settings.markModified('shift_timings');
    }
    if (req.body.thresholds) {
      settings.thresholds = { ...settings.thresholds, ...req.body.thresholds };
      settings.markModified('thresholds');
    }
    if (req.body.whatsapp) {
      settings.whatsapp = { ...settings.whatsapp, ...req.body.whatsapp };
      settings.markModified('whatsapp');
    }
    if (req.body.color_coding) {
      settings.color_coding = { ...settings.color_coding, ...req.body.color_coding };
      settings.markModified('color_coding');
    }
    settings.updated_at = new Date();

    const savedSettings = await settings.save();
    res.json({ settings: savedSettings });
  } catch (error) {
    console.error('Update settings error:', error);
    res.status(500).json({ error: 'Failed to update settings' });
  }
});

const DEFAULT_ROLES = [
  {
    name: 'SaaS Owner',
    description: 'Full system access',
    permissions: {
      menus: ['Dashboard', 'Loom Monitoring', 'Power Monitoring', 'H-Plant Monitoring', 'Compressor Monitoring', 'Analytics', 'Order/Beam/Warp', 'Transactions', 'Reports', 'Settings', 'Machine Master', 'Machine Group', 'Role Permissions'],
      apis: ['*']
    }
  },
  {
    name: 'Factory Admin',
    description: 'Factory-level admin access',
    permissions: {
      menus: ['Dashboard', 'Loom Monitoring', 'Power Monitoring', 'H-Plant Monitoring', 'Compressor Monitoring', 'Analytics', 'Order/Beam/Warp', 'Transactions', 'Reports', 'Settings', 'Machine Master', 'Machine Group', 'Role Permissions'],
      apis: ['*']
    }
  },
  {
    name: 'Supervisor',
    description: 'Supervisor access',
    permissions: {
      menus: ['Dashboard', 'Loom Monitoring', 'Power Monitoring', 'H-Plant Monitoring', 'Compressor Monitoring', 'Analytics', 'Transactions', 'Reports', 'Machine Master', 'Machine Group'],
      apis: ['*']
    }
  },
  {
    name: 'Weaver',
    description: 'Weaver access - own loom only',
    permissions: {
      menus: ['Dashboard', 'Loom Monitoring'],
      apis: ['dashboard.view', 'looms.view']
    }
  }
];

// Get roles
router.get('/roles', checkRole(['SaaS Owner', 'Factory Admin', 'Supervisor']), async (req, res) => {
  try {
    for (const defaultRole of DEFAULT_ROLES) {
      await Role.updateOne(
        { name: defaultRole.name },
        { $setOnInsert: defaultRole },
        { upsert: true }
      );
    }
    const roles = await Role.find().sort({ created_at: 1 });
    res.json({ roles });
  } catch (error) {
    console.error('Get roles error:', error);
    res.status(500).json({ error: 'Failed to fetch roles' });
  }
});

// Update role permissions & details
router.put('/roles/:id', checkRole(['SaaS Owner', 'Factory Admin']), async (req, res) => {
  try {
    const updateData = {};
    if (req.body.name) updateData.name = req.body.name.trim();
    if (req.body.description !== undefined) updateData.description = req.body.description.trim();
    if (req.body.permissions) updateData.permissions = req.body.permissions;

    const role = await Role.findByIdAndUpdate(
      req.params.id,
      updateData,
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

// Delete a role
router.delete('/roles/:id', checkRole(['SaaS Owner', 'Factory Admin']), async (req, res) => {
  try {
    const role = await Role.findById(req.params.id);
    if (!role) {
      return res.status(404).json({ error: 'Role not found' });
    }

    await Role.findByIdAndDelete(req.params.id);
    res.json({ message: 'Role deleted successfully' });
  } catch (error) {
    console.error('Delete role error:', error);
    res.status(500).json({ error: 'Failed to delete role' });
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

// Permission options are stored in PostgreSQL so the frontend never owns this list.
router.get('/permissions', checkRole(['SaaS Owner', 'Factory Admin']), async (req, res) => {
  try {
    await Permission.bulkWrite(DEFAULT_MENU_PERMISSIONS.map((name) => ({
      updateOne: {
        filter: { name },
        update: { $setOnInsert: { name, description: `Access to ${name}` } },
        upsert: true
      }
    })));

    const permissions = await Permission.find({ is_active: true })
      .sort({ name: 1 })
      .select('name description');
    res.json({ permissions });
  } catch (error) {
    console.error('Get permissions error:', error);
    res.status(500).json({ error: 'Failed to fetch permissions' });
  }
});

// Create a custom role.
router.post('/roles', checkRole(['SaaS Owner', 'Factory Admin']), async (req, res) => {
  try {
    const { name, description = '', permissions } = req.body;
    const roleName = typeof name === 'string' ? name.trim() : '';

    if (!roleName) {
      return res.status(400).json({ error: 'Role name is required' });
    }

    const existingRole = await Role.findOne({ name: roleName });
    if (existingRole) {
      return res.status(400).json({ error: 'A role with this name already exists' });
    }

    const menuList = Array.isArray(permissions?.menus) ? permissions.menus : [];
    const role = await Role.create({
      name: roleName,
      description: typeof description === 'string' ? description.trim() : '',
      permissions: { menus: menuList, apis: permissions?.apis || [] }
    });

    res.status(201).json({ role });
  } catch (error) {
    console.error('Create role error:', error);
    res.status(500).json({ error: 'Failed to create role' });
  }
});

// Create a user without replacing the current administrator's login session.
router.post('/users', checkRole(['SaaS Owner', 'Factory Admin']), async (req, res) => {
  try {
    const { name, email, password, role_id: roleId } = req.body;

    if (!name?.trim() || !email?.trim() || !password || !roleId) {
      return res.status(400).json({ error: 'Name, email, password, and role are required' });
    }

    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long' });
    }

    const existingUser = await User.findOne({ email: email.trim().toLowerCase() });
    if (existingUser) {
      return res.status(400).json({ error: 'Email already registered' });
    }

    const role = await Role.findById(roleId);
    if (!role) {
      return res.status(400).json({ error: 'Selected role does not exist' });
    }

    const user = await User.create({
      user_id: generateUserId(),
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password: await bcrypt.hash(password, 10),
      role_id: role._id,
      factory_id: req.user.factory_id?._id
    });

    const userResponse = await User.findById(user._id, { password: 0, _id: 0 })
      .populate('role_id')
      .populate('factory_id');

    res.status(201).json({ user: userResponse });
  } catch (error) {
    console.error('Create user error:', error);
    res.status(500).json({ error: 'Failed to create user' });
  }
});

// Update user role
router.put('/users/:user_id/role', checkRole(['SaaS Owner', 'Factory Admin']), async (req, res) => {
  try {
    const { role_id } = req.body;
    
    let user = await User.findOneAndUpdate(
      { user_id: req.params.user_id },
      { role_id },
      { new: true }
    );
    if (user) user = await User.findById(user.id).populate('role_id');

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
