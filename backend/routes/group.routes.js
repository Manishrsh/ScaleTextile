const express = require('express');
const router = express.Router();
const { authenticateUser, checkRole } = require('../middleware/auth.middleware');
const LoomGroup = require('../models/LoomGroup.model');
const Loom = require('../models/Loom.model');

router.use(authenticateUser);

// Get all groups for a factory
router.get('/', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;

    const groups = await LoomGroup.find({ factory_id: factoryId })
      .populate('assigned_employee_id', 'name employee_id')
      .populate('looms', 'loom_number status efficiency')
      .sort({ created_at: -1 });

    res.json({ groups });
  } catch (error) {
    console.error('Get groups error:', error);
    res.status(500).json({ error: 'Failed to fetch groups' });
  }
});

// Get single group
router.get('/:id', async (req, res) => {
  try {
    const group = await LoomGroup.findById(req.params.id)
      .populate('assigned_employee_id', 'name employee_id')
      .populate('looms', 'loom_number status efficiency');

    if (!group) {
      return res.status(404).json({ error: 'Group not found' });
    }

    res.json({ group });
  } catch (error) {
    console.error('Get group error:', error);
    res.status(500).json({ error: 'Failed to fetch group' });
  }
});

// Create new group (Admin only)
router.post('/', checkRole(['SaaS Owner', 'Factory Admin']), async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id;
    const { name, description, assigned_employee_id, assigned_employee_name } = req.body;

    // Check if group name already exists
    const existingGroup = await LoomGroup.findOne({ factory_id: factoryId, name });
    if (existingGroup) {
      return res.status(400).json({ error: 'Group with this name already exists' });
    }

    const group = await LoomGroup.create({
      name,
      factory_id: factoryId,
      description,
      assigned_employee_id,
      assigned_employee_name
    });

    const populatedGroup = await group.populate('assigned_employee_id', 'name employee_id');

    res.status(201).json({ group: populatedGroup });
  } catch (error) {
    console.error('Create group error:', error);
    res.status(500).json({ error: 'Failed to create group' });
  }
});

// Update group
router.put('/:id', checkRole(['SaaS Owner', 'Factory Admin']), async (req, res) => {
  try {
    const { name, description, assigned_employee_id, assigned_employee_name } = req.body;

    const group = await LoomGroup.findById(req.params.id);
    if (!group) {
      return res.status(404).json({ error: 'Group not found' });
    }

    // Check if new name already exists (for other groups)
    if (name && name !== group.name) {
      const existingGroup = await LoomGroup.findOne({
        factory_id: group.factory_id,
        name
      });
      if (existingGroup) {
        return res.status(400).json({ error: 'Group with this name already exists' });
      }
    }

    if (name) group.name = name;
    if (description !== undefined) group.description = description;
    if (assigned_employee_id !== undefined) group.assigned_employee_id = assigned_employee_id;
    if (assigned_employee_name !== undefined) group.assigned_employee_name = assigned_employee_name;
    group.updated_at = new Date();

    await group.save();

    const populatedGroup = await LoomGroup.findById(group._id)
      .populate('assigned_employee_id', 'name employee_id')
      .populate('looms', 'loom_number status efficiency');

    res.json({ group: populatedGroup });
  } catch (error) {
    console.error('Update group error:', error);
    res.status(500).json({ error: 'Failed to update group' });
  }
});

// Delete group
router.delete('/:id', checkRole(['SaaS Owner', 'Factory Admin']), async (req, res) => {
  try {
    const group = await LoomGroup.findById(req.params.id);
    if (!group) {
      return res.status(404).json({ error: 'Group not found' });
    }

    // Remove group reference from looms
    await Loom.updateMany(
      { loom_group: group.name },
      { $set: { loom_group: null } }
    );

    await LoomGroup.findByIdAndDelete(req.params.id);

    res.json({ message: 'Group deleted successfully' });
  } catch (error) {
    console.error('Delete group error:', error);
    res.status(500).json({ error: 'Failed to delete group' });
  }
});

// Add loom to group
router.post('/:groupId/add-loom/:loomId', checkRole(['SaaS Owner', 'Factory Admin']), async (req, res) => {
  try {
    const group = await LoomGroup.findById(req.params.groupId);
    if (!group) {
      return res.status(404).json({ error: 'Group not found' });
    }

    const loom = await Loom.findById(req.params.loomId);
    if (!loom) {
      return res.status(404).json({ error: 'Loom not found' });
    }

    // Remove from other groups and update loom
    await Loom.updateMany(
      { _id: { $ne: loom._id }, loom_group: group.name },
      { $set: { loom_group: null } }
    );

    // Add to this group
    if (!group.looms.includes(loom._id)) {
      group.looms.push(loom._id);
    }
    loom.loom_group = group.name;

    await group.save();
    await loom.save();

    const populatedGroup = await LoomGroup.findById(group._id)
      .populate('assigned_employee_id', 'name employee_id')
      .populate('looms', 'loom_number status efficiency');

    res.json({ group: populatedGroup });
  } catch (error) {
    console.error('Add loom error:', error);
    res.status(500).json({ error: 'Failed to add loom to group' });
  }
});

// Remove loom from group
router.post('/:groupId/remove-loom/:loomId', checkRole(['SaaS Owner', 'Factory Admin']), async (req, res) => {
  try {
    const group = await LoomGroup.findById(req.params.groupId);
    if (!group) {
      return res.status(404).json({ error: 'Group not found' });
    }

    const loom = await Loom.findById(req.params.loomId);
    if (!loom) {
      return res.status(404).json({ error: 'Loom not found' });
    }

    // Remove from group
    group.looms = group.looms.filter(id => !id.equals(loom._id));
    loom.loom_group = null;

    await group.save();
    await loom.save();

    const populatedGroup = await LoomGroup.findById(group._id)
      .populate('assigned_employee_id', 'name employee_id')
      .populate('looms', 'loom_number status efficiency');

    res.json({ group: populatedGroup });
  } catch (error) {
    console.error('Remove loom error:', error);
    res.status(500).json({ error: 'Failed to remove loom from group' });
  }
});

module.exports = router;
