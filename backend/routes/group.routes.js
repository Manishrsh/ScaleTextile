const express = require('express');
const router = express.Router();
const { authenticateUser, checkRole } = require('../middleware/auth.middleware');
const LoomGroup = require('../models/LoomGroup.model');
const Loom = require('../models/Loom.model');

router.use(authenticateUser);

const getFactoryId = (user) => user?.factory_id?.id ?? user?.factory_id?._id ?? user?.factory_id ?? null;

// Get all groups for a factory
router.get('/', async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });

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
router.post('/', checkRole(), async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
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
      assigned_employee_id: assigned_employee_id || null,
      assigned_employee_name
    });

    const populatedGroup = await LoomGroup.findById(group._id)
      .populate('assigned_employee_id', 'name employee_id')
      .populate('looms', 'loom_number status efficiency');

    res.status(201).json({ group: populatedGroup });
  } catch (error) {
    console.error('Create group error:', error);
    res.status(500).json({ error: 'Failed to create group' });
  }
});

// Update group
router.put('/:id', checkRole(), async (req, res) => {
  try {
    const { name, description, assigned_employee_id, assigned_employee_name } = req.body;
    const hasLoomChanges = Array.isArray(req.body.looms);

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

    const groupUpdate = {};
    if (name !== undefined) groupUpdate.name = name;
    if (description !== undefined) groupUpdate.description = description;
    if (assigned_employee_id !== undefined) groupUpdate.assigned_employee_id = assigned_employee_id || null;
    if (assigned_employee_name !== undefined) groupUpdate.assigned_employee_name = assigned_employee_name;

    if (hasLoomChanges) {
      const parsedLoomIds = req.body.looms.map((loomId) => Number(loomId));
      if (parsedLoomIds.some((loomId) => !Number.isInteger(loomId) || loomId <= 0)) {
        return res.status(400).json({ error: 'One or more loom IDs are invalid' });
      }
      const requestedLoomIds = [...new Set(parsedLoomIds)];
      const requestedLooms = requestedLoomIds.length
        ? await Loom.find({
            _id: { $in: requestedLoomIds },
            factory_id: group.factory_id,
          })
        : [];

      if (requestedLooms.length !== requestedLoomIds.length) {
        return res.status(400).json({ error: 'One or more looms are invalid for this factory' });
      }

      const currentLoomIds = Array.isArray(group.looms) ? group.looms.map(Number) : [];
      const allGroups = await LoomGroup.find({ factory_id: group.factory_id });

      // A loom can belong to only one group. Remove the requested looms from
      // any other group before assigning the complete list to this group.
      for (const otherGroup of allGroups) {
        if (String(otherGroup._id) === String(group._id)) continue;

        const otherLoomIds = Array.isArray(otherGroup.looms) ? otherGroup.looms.map(Number) : [];
        const nextOtherLoomIds = otherLoomIds.filter((loomId) => !requestedLoomIds.includes(loomId));
        if (nextOtherLoomIds.length !== otherLoomIds.length) {
          await LoomGroup.findByIdAndUpdate(otherGroup._id, { looms: nextOtherLoomIds });
        }
      }

      groupUpdate.looms = requestedLoomIds;

      if (currentLoomIds.length) {
        await Loom.updateMany(
          { factory_id: group.factory_id, _id: { $in: currentLoomIds }, loom_group: group.name },
          { $set: { loom_group: null } },
        );
      }
      if (requestedLoomIds.length) {
        await Loom.updateMany(
          { factory_id: group.factory_id, _id: { $in: requestedLoomIds } },
          { $set: { loom_group: group.name } },
        );
      }
    }

    await LoomGroup.findByIdAndUpdate(req.params.id, groupUpdate);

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
router.delete('/:id', checkRole(), async (req, res) => {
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
router.post('/:groupId/add-loom/:loomId', checkRole(), async (req, res) => {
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

    const loomsArray = Array.isArray(group.looms) ? [...group.looms] : [];
    if (!loomsArray.some(id => String(id) === String(loom._id))) {
      loomsArray.push(loom._id);
    }

    await LoomGroup.findByIdAndUpdate(group._id, { looms: loomsArray });
    await Loom.findByIdAndUpdate(loom._id, { loom_group: group.name });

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
router.post('/:groupId/remove-loom/:loomId', checkRole(), async (req, res) => {
  try {
    const group = await LoomGroup.findById(req.params.groupId);
    if (!group) {
      return res.status(404).json({ error: 'Group not found' });
    }

    const loom = await Loom.findById(req.params.loomId);
    if (!loom) {
      return res.status(404).json({ error: 'Loom not found' });
    }

    const loomsArray = (Array.isArray(group.looms) ? group.looms : []).filter(id => String(id) !== String(loom._id));

    await LoomGroup.findByIdAndUpdate(group._id, { looms: loomsArray });
    await Loom.findByIdAndUpdate(loom._id, { loom_group: null });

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
