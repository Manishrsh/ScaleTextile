const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { authenticateUser, checkRole, hasExplicitPermission } = require('../middleware/auth.middleware');
const Settings = require('../models/Settings.model');
const Role = require('../models/Role.model');
const User = require('../models/User.model');
const Factory = require('../models/Factory.model');
const { prisma } = require('../db');
const rawDataService = require('../services/rawDataService');

const generateUserId = () => `user_${crypto.randomBytes(6).toString('hex')}`;

router.use(authenticateUser);

async function getRoleGrantSet(role) {
  const roleId = Number(role?.id ?? role?._id);
  if (!Number.isInteger(roleId) || role?.is_active === false) return null;
  const grants = await prisma.role_permissions.findMany({
    where: { role_id: roleId, permission: { is_active: true } },
    select: { permission: { select: { code: true } } },
  });
  const codes = new Set(grants.map(({ permission }) => permission.code));
  const legacyApis = Array.isArray(role.permissions?.apis) ? role.permissions.apis : [];
  let wildcard = codes.delete('api:*') || legacyApis.includes('*');
  for (const legacyCode of legacyApis) {
    if (legacyCode === '*') continue;
    codes.add(legacyCode.startsWith('api:') ? legacyCode : `api:${legacyCode}`);
  }
  return { codes, wildcard };
}

async function canGrantPermissionCodes(user, permissionCodes) {
  const actorGrants = await getRoleGrantSet(user?.role_id);
  if (!actorGrants) return false;
  const targetCodes = new Set(permissionCodes.map(code => code.startsWith('api:') ? code : `api:${code}`));
  if (targetCodes.has('api:*')) return actorGrants.wildcard;
  return actorGrants.wildcard || [...targetCodes].every(code => actorGrants.codes.has(code));
}

async function canAssignRole(user, targetRole) {
  const actorGrants = await getRoleGrantSet(user?.role_id);
  const targetGrants = await getRoleGrantSet(targetRole);
  if (!actorGrants || !targetGrants) return false;
  if (targetGrants.wildcard) return actorGrants.wildcard;
  return actorGrants.wildcard || [...targetGrants.codes].every(code => actorGrants.codes.has(code));
}

// Get settings
router.get('/', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?.id ?? req.user.factory_id?._id ?? req.user.factory_id;
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });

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
router.put('/', checkRole(), async (req, res) => {
  try {
    const factoryId = req.user.factory_id?.id ?? req.user.factory_id?._id ?? req.user.factory_id;
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    const numericFactoryId = Number(factoryId);
    if (!Number.isInteger(numericFactoryId) || numericFactoryId < 1) return res.status(403).json({ error: 'Factory scope is invalid' });

    const savedSettings = await prisma.$transaction(async (tx) => {
      const current = await tx.settings.findUnique({ where: { factory_id: numericFactoryId } });
      const shiftTimings = req.body.shift_timings
        ? { ...(current?.shift_timings || {}), ...req.body.shift_timings }
        : current?.shift_timings;
      const data = {
        shift_timings: shiftTimings,
        thresholds: req.body.thresholds ? { ...(current?.thresholds || {}), ...req.body.thresholds } : current?.thresholds,
        whatsapp: req.body.whatsapp ? { ...(current?.whatsapp || {}), ...req.body.whatsapp } : current?.whatsapp,
        updated_at: new Date(),
      };
      const saved = await tx.settings.upsert({
        where: { factory_id: numericFactoryId },
        create: { factory_id: numericFactoryId, ...data },
        update: data,
      });

      if (req.body.shift_timings) {
        const shifts = Object.entries(shiftTimings || {}).map(([key, timing]) => {
          const shiftCode = key.replace(/^shift[_\s]*/i, '').trim().toUpperCase();
          const timePattern = /^(?:[01]?\d|2[0-3]):[0-5]\d$/;
          if (!shiftCode || !timing?.start || !timing?.end || !timePattern.test(timing.start) || !timePattern.test(timing.end)) {
            throw Object.assign(new Error(`Invalid timing for ${key}`), { status: 400 });
          }
          return {
            shift_code: shiftCode,
            shift_name: timing.name || `Shift ${shiftCode}`,
            start_time: new Date(`1970-01-01T${timing.start}:00.000Z`),
            end_time: new Date(`1970-01-01T${timing.end}:00.000Z`),
            description: timing.notes || null,
          };
        });
        const existing = await tx.tbl_shift_master.findMany({ where: { factory_id: BigInt(numericFactoryId) } });
        const savedCodes = new Set(shifts.map((shift) => shift.shift_code));
        for (const shift of shifts) {
          const match = existing.find((row) => row.shift_code.toUpperCase() === shift.shift_code);
          if (match) {
            await tx.tbl_shift_master.update({
              where: { id: match.id },
              data: { ...shift, is_active: true, updated_at: new Date() },
            });
          } else {
            await tx.tbl_shift_master.create({
              data: { ...shift, factory_id: BigInt(numericFactoryId) },
            });
          }
        }
        const removedIds = existing.filter((row) => row.is_active && !savedCodes.has(row.shift_code.toUpperCase())).map((row) => row.id);
        if (removedIds.length) {
          await tx.tbl_shift_master.updateMany({
            where: { id: { in: removedIds } },
            data: { is_active: false, updated_at: new Date() },
          });
        }
      }

      return saved;
    });
    rawDataService.clearShiftSettingsCache(factoryId);
    res.json({ settings: savedSettings });
  } catch (error) {
    console.error('Update settings error:', error);
    res.status(error.status || 500).json({ error: error.status ? error.message : 'Failed to update settings' });
  }
});

// Get the existing roles without mutating the database during a read.
router.get('/roles', checkRole(), async (req, res) => {
  try {
    const roles = await prisma.roles.findMany({
      orderBy: { created_at: 'asc' },
      include: { permission_grants: { include: { permission: { select: { code: true } } } } },
    });
    res.json({ roles: roles.map((role) => ({
      ...role,
      _id: role.id,
      permissionCodes: role.permission_grants.map(({ permission }) => permission.code),
    })) });
  } catch (error) {
    console.error('Get roles error:', error);
    res.status(500).json({ error: 'Failed to fetch roles' });
  }
});

router.get('/navigation', async (req, res) => {
  try {
    const roleId = Number(req.user.role_id?.id ?? req.user.role_id?._id);
    const grants = await prisma.role_permissions.findMany({
      where: { role_id: roleId, permission: { is_active: true } },
      select: { permission: { select: { code: true } } },
    });
    const allowedCodes = new Set(grants.map(({ permission }) => permission.code));
    const legacyMenus = req.user.role_id?.permissions?.menus || [];
    const menus = await prisma.menus.findMany({
      where: { is_active: true },
      orderBy: [{ sort_order: 'asc' }, { id: 'asc' }],
    });
    const visibleIds = new Set();
    for (const menu of menus) {
      if (allowedCodes.has(`${menu.code}:view`) || legacyMenus.includes(menu.name) || allowedCodes.has('api:*')) {
        visibleIds.add(menu.id);
        let parentId = menu.parent_id;
        while (parentId) {
          visibleIds.add(parentId);
          parentId = menus.find((candidate) => candidate.id === parentId)?.parent_id;
        }
      }
    }
    const legacyApis = req.user.role_id?.permissions?.apis || [];
    const visibleMenus = menus.filter((menu) => visibleIds.has(menu.id)).map((menu) => {
      const canOpen = allowedCodes.has(`${menu.code}:view`) || legacyMenus.includes(menu.name) || allowedCodes.has('api:*');
      return canOpen ? menu : { ...menu, route: null };
    });
    const reportsMenu = visibleMenus.find((menu) => menu.code === 'menu:reports' && menu.route);
    if (reportsMenu) {
      const reportShortcuts = [
        ['menu:article_production_report', 'Article Production Summary', '/reports/article-production', 125],
        ['menu:daily_production_report', 'Daily Production Summary', '/reports/daily-production', 126],
        ['menu:weekly_production_report', 'Weekly Production Summary', '/reports/weekly-production', 127],
        ['menu:monthly_production_report', 'Monthly Production Summary', '/reports/monthly-production', 128],
      ].map(([code, name, route, sort_order], index) => ({
        id: `report-shortcut-${index + 1}`,
        code,
        name,
        route,
        icon_key: 'FileText',
        sort_order,
        parent_id: reportsMenu.id,
        is_active: true,
      }));
      visibleMenus.push(...reportShortcuts);
    }

    res.json({
      menus: visibleMenus,
      permissionCodes: [...new Set([...allowedCodes, ...legacyApis.map((code) => `api:${code}`)])],
    });
  } catch (error) {
    console.error('Get navigation error:', error);
    res.status(500).json({ error: 'Failed to fetch navigation' });
  }
});

// Saving explicit grants replaces legacy JSON access with the normalized permission set.
router.put('/roles/:id', checkRole(), async (req, res) => {
  try {
    const roleId = Number(req.params.id);
    if (!Number.isInteger(roleId) || roleId < 1) return res.status(400).json({ error: 'Invalid role id' });
    const currentRole = await prisma.roles.findUnique({ where: { id: roleId } });
    if (!currentRole) return res.status(404).json({ error: 'Role not found' });

    const updateData = {};
    if (req.body.name !== undefined) {
      if (typeof req.body.name !== 'string' || !req.body.name.trim() || req.body.name.trim().length > 50) {
        return res.status(400).json({ error: 'Role name must be between 1 and 50 characters' });
      }
      updateData.name = req.body.name.trim();
    }
    if (req.body.description !== undefined) {
      if (typeof req.body.description !== 'string' || req.body.description.length > 500) {
        return res.status(400).json({ error: 'Role description must be 500 characters or fewer' });
      }
      updateData.description = req.body.description.trim();
    }

    let role;
    if (Array.isArray(req.body.permissionCodes)) {
      if (req.body.permissionCodes.length > 250 || req.body.permissionCodes.some((code) => typeof code !== 'string' || code.length > 150)) {
        return res.status(400).json({ error: 'Invalid permission list' });
      }
      const permissionCodes = [...new Set(req.body.permissionCodes)];
      const permissions = await prisma.permissions.findMany({
        where: { code: { in: permissionCodes }, is_active: true },
        select: { id: true, code: true },
      });
      if (permissions.length !== permissionCodes.length) return res.status(400).json({ error: 'Unknown or inactive permission code' });
      if (!(await canGrantPermissionCodes(req.user, permissions.map(({ code }) => code)))) {
        return res.status(403).json({ error: 'You cannot grant permissions you do not hold' });
      }
      role = await prisma.$transaction(async (tx) => {
        updateData.permissions = { menus: [], apis: [] };
        await tx.roles.update({ where: { id: roleId }, data: updateData });
        await tx.role_permissions.deleteMany({ where: { role_id: roleId } });
        if (permissions.length) await tx.role_permissions.createMany({
          data: permissions.map(({ id }) => ({ role_id: roleId, permission_id: id })),
          skipDuplicates: true,
        });
        return tx.roles.findUnique({ where: { id: roleId } });
      });
    } else {
      role = await prisma.roles.update({ where: { id: roleId }, data: updateData });
    }
    res.json({ role });
  } catch (error) {
    console.error('Update role error:', error);
    res.status(500).json({ error: 'Failed to update role' });
  }
});

// Delete a role
router.delete('/roles/:id', checkRole(), async (req, res) => {
  try {
    const role = await Role.findById(req.params.id);
    if (!role) {
      return res.status(404).json({ error: 'Role not found' });
    }

    const assignedUsers = await User.countDocuments({ role_id: role._id });
    if (assignedUsers > 0) return res.status(409).json({ error: 'This role is assigned to users and cannot be deleted' });
    await Role.findByIdAndDelete(req.params.id);
    res.json({ message: 'Role deleted successfully' });
  } catch (error) {
    console.error('Delete role error:', error);
    res.status(500).json({ error: 'Failed to delete role' });
  }
});

// Get users
router.get('/users', checkRole(), async (req, res) => {
  try {
    const factoryId = req.user.factory_id?.id ?? req.user.factory_id?._id ?? req.user.factory_id;
    const query = {};
    if (factoryId != null) {
      query.factory_id = factoryId;
    } else if (!(await hasExplicitPermission(req.user, 'api:users.view_all'))) {
      return res.status(403).json({ error: 'Factory scope is required to list users' });
    }

    const requestedPage = Number(req.query.page);
    const requestedLimit = Number(req.query.limit);
    const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
    const limit = Number.isInteger(requestedLimit) && requestedLimit > 0 ? Math.min(requestedLimit, 100) : 50;
    const skip = (page - 1) * limit;
    const [users, total] = await Promise.all([
      // Return only columns from the users table. Do not populate role_id or
      // factory_id here because those relations can contain permissions/menu data.
      User.find(query, { password: 0, _id: 0 })
        .sort({ user_id: 1 })
        .skip(skip)
        .limit(limit),
      User.countDocuments(query),
    ]);

    res.json({ users, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// Available grants are read-only catalog data; reads never seed or repair permissions.
router.get('/permissions', checkRole(), async (req, res) => {
  try {
    const permissions = await prisma.permissions.findMany({
      where: { is_active: true },
      orderBy: [{ action: 'asc' }, { code: 'asc' }],
      select: { id: true, name: true, code: true, action: true, description: true },
    });
    res.json({ permissions });
  } catch (error) {
    console.error('Get permissions error:', error);
    res.status(500).json({ error: 'Failed to fetch permissions' });
  }
});

router.get('/menus', async (req, res) => {
  try {
    const menus = await prisma.menus.findMany({ orderBy: [{ sort_order: 'asc' }, { id: 'asc' }] });
    res.json({ menus });
  } catch (error) {
    console.error('Get menu catalog error:', error);
    res.status(500).json({ error: 'Failed to fetch menu catalog' });
  }
});

router.post('/menus', async (req, res) => {
  try {
    const slug = typeof req.body.code === 'string' ? req.body.code.trim().toLowerCase() : '';
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const route = req.body.route ?? null;
    const iconKey = req.body.icon_key ?? null;
    const parentId = req.body.parent_id ?? null;
    const sortOrder = req.body.sort_order ?? 0;
    if (!/^[a-z0-9]+(?:[_-][a-z0-9]+)*$/.test(slug) || slug.length > 88 || !name || name.length > 100) {
      return res.status(400).json({ error: 'Menu code and name are required and must be valid' });
    }
    if (route !== null && (typeof route !== 'string' || !/^\/[A-Za-z0-9/_-]*$/.test(route) || route.length > 255)) {
      return res.status(400).json({ error: 'Menu route must be a local path' });
    }
    if (iconKey !== null && (typeof iconKey !== 'string' || !/^[A-Za-z][A-Za-z0-9]*$/.test(iconKey) || iconKey.length > 60)) {
      return res.status(400).json({ error: 'Invalid icon identifier' });
    }
    if (parentId !== null && (!Number.isInteger(Number(parentId)) || !(await prisma.menus.findUnique({ where: { id: Number(parentId) } })))) {
      return res.status(400).json({ error: 'Parent menu does not exist' });
    }
    if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 10000) return res.status(400).json({ error: 'Invalid menu sort order' });
    const menuCode = `menu:${slug}`;
    const permissionCode = `${menuCode}:view`;
    const menu = await prisma.$transaction(async (tx) => {
      const created = await tx.menus.create({ data: { code: menuCode, name, route, icon_key: iconKey, parent_id: parentId === null ? null : Number(parentId), sort_order: sortOrder } });
      const permission = await tx.permissions.upsert({
        where: { code: permissionCode },
        create: { name: permissionCode, code: permissionCode, action: 'view', description: `View ${name}` },
        update: { is_active: true },
      });
      await tx.menu_permissions.create({ data: { menu_id: created.id, permission_id: permission.id } });
      return created;
    });
    res.status(201).json({ menu });
  } catch (error) {
    console.error('Create menu error:', error);
    res.status(error.code === 'P2002' ? 409 : 500).json({ error: error.code === 'P2002' ? 'Menu code already exists' : 'Failed to create menu' });
  }
});

router.put('/menus/:id', async (req, res) => {
  try {
    const menuId = Number(req.params.id);
    if (!Number.isInteger(menuId) || menuId < 1) return res.status(400).json({ error: 'Invalid menu id' });
    const existing = await prisma.menus.findUnique({ where: { id: menuId } });
    if (!existing) return res.status(404).json({ error: 'Menu not found' });
    const data = {};
    if (req.body.name !== undefined) {
      if (typeof req.body.name !== 'string' || !req.body.name.trim() || req.body.name.trim().length > 100) return res.status(400).json({ error: 'Invalid menu name' });
      data.name = req.body.name.trim();
    }
    if (req.body.route !== undefined) {
      if (req.body.route !== null && (typeof req.body.route !== 'string' || !/^\/[A-Za-z0-9/_-]*$/.test(req.body.route) || req.body.route.length > 255)) return res.status(400).json({ error: 'Menu route must be a local path' });
      data.route = req.body.route;
    }
    if (req.body.icon_key !== undefined) {
      if (req.body.icon_key !== null && (typeof req.body.icon_key !== 'string' || !/^[A-Za-z][A-Za-z0-9]*$/.test(req.body.icon_key) || req.body.icon_key.length > 60)) return res.status(400).json({ error: 'Invalid icon identifier' });
      data.icon_key = req.body.icon_key;
    }
    if (req.body.sort_order !== undefined) {
      if (!Number.isInteger(req.body.sort_order) || req.body.sort_order < 0 || req.body.sort_order > 10000) return res.status(400).json({ error: 'Invalid menu sort order' });
      data.sort_order = req.body.sort_order;
    }
    if (req.body.is_active !== undefined) {
      if (typeof req.body.is_active !== 'boolean') return res.status(400).json({ error: 'is_active must be boolean' });
      data.is_active = req.body.is_active;
    }
    if (req.body.parent_id !== undefined) {
      const parentId = req.body.parent_id === null ? null : Number(req.body.parent_id);
      if (parentId !== null && (!Number.isInteger(parentId) || parentId === menuId)) return res.status(400).json({ error: 'Invalid parent menu' });
      let current = parentId;
      while (current !== null) {
        if (current === menuId) return res.status(400).json({ error: 'Menu hierarchy cannot contain a cycle' });
        const parent = await prisma.menus.findUnique({ where: { id: current }, select: { id: true, parent_id: true } });
        if (!parent) return res.status(400).json({ error: 'Parent menu does not exist' });
        current = parent.parent_id;
      }
      data.parent_id = parentId;
    }
    const menu = await prisma.menus.update({ where: { id: menuId }, data });
    res.json({ menu });
  } catch (error) {
    console.error('Update menu error:', error);
    res.status(500).json({ error: 'Failed to update menu' });
  }
});

router.delete('/menus/:id', async (req, res) => {
  try {
    const menuId = Number(req.params.id);
    if (!Number.isInteger(menuId) || menuId < 1) return res.status(400).json({ error: 'Invalid menu id' });
    const menu = await prisma.menus.update({ where: { id: menuId }, data: { is_active: false } });
    res.json({ menu, message: 'Menu disabled' });
  } catch (error) {
    console.error('Disable menu error:', error);
    res.status(error.code === 'P2025' ? 404 : 500).json({ error: error.code === 'P2025' ? 'Menu not found' : 'Failed to disable menu' });
  }
});

router.post('/permissions', async (req, res) => {
  try {
    const code = typeof req.body.code === 'string' ? req.body.code.trim() : '';
    const action = typeof req.body.action === 'string' ? req.body.action.trim() : '';
    const description = typeof req.body.description === 'string' ? req.body.description.trim() : '';
    if (code.length > 100 || !/^api:[a-z0-9_]+\.(view|create|update|delete|view_all)$/.test(code) || !['view','create','update','delete','view_all'].includes(action)) {
      return res.status(400).json({ error: 'Permission code or action is invalid' });
    }
    if (description.length > 300) return res.status(400).json({ error: 'Description must be 300 characters or fewer' });
    const permission = await prisma.permissions.create({ data: { name: code, code, action, description, is_active: true } });
    res.status(201).json({ permission });
  } catch (error) {
    console.error('Create permission error:', error);
    res.status(error.code === 'P2002' ? 409 : 500).json({ error: error.code === 'P2002' ? 'Permission code already exists' : 'Failed to create permission' });
  }
});

router.put('/permissions/:id', async (req, res) => {
  try {
    const permissionId = Number(req.params.id);
    if (!Number.isInteger(permissionId) || permissionId < 1) return res.status(400).json({ error: 'Invalid permission id' });
    const data = {};
    if (req.body.description !== undefined) {
      if (typeof req.body.description !== 'string' || req.body.description.length > 300) return res.status(400).json({ error: 'Invalid permission description' });
      data.description = req.body.description.trim();
    }
    if (req.body.is_active !== undefined) {
      if (typeof req.body.is_active !== 'boolean') return res.status(400).json({ error: 'is_active must be boolean' });
      data.is_active = req.body.is_active;
    }
    const permission = await prisma.permissions.update({ where: { id: permissionId }, data });
    res.json({ permission });
  } catch (error) {
    console.error('Update permission error:', error);
    res.status(error.code === 'P2025' ? 404 : 500).json({ error: error.code === 'P2025' ? 'Permission not found' : 'Failed to update permission' });
  }
});

router.delete('/permissions/:id', async (req, res) => {
  try {
    const permissionId = Number(req.params.id);
    if (!Number.isInteger(permissionId) || permissionId < 1) return res.status(400).json({ error: 'Invalid permission id' });
    const permission = await prisma.permissions.update({ where: { id: permissionId }, data: { is_active: false } });
    res.json({ permission, message: 'Permission disabled' });
  } catch (error) {
    console.error('Disable permission error:', error);
    res.status(error.code === 'P2025' ? 404 : 500).json({ error: error.code === 'P2025' ? 'Permission not found' : 'Failed to disable permission' });
  }
});

router.get('/audit', async (req, res) => {
  try {
    const [roles, permissions, menus, roleGrants, menuGrants, inactiveRoles, inactiveMenus, invalidIcons] = await Promise.all([
      prisma.roles.count(), prisma.permissions.count(), prisma.menus.count(),
      prisma.role_permissions.count(), prisma.menu_permissions.count(),
      prisma.roles.count({ where: { is_active: false } }), prisma.menus.count({ where: { is_active: false } }),
      prisma.menus.findMany({ where: { icon_key: { not: null } }, select: { id: true, icon_key: true } }),
    ]);
    res.json({ counts: { roles, permissions, menus, roleGrants, menuGrants }, inactiveRoles, inactiveMenus,
      invalidIconIdentifiers: invalidIcons.filter(({ icon_key }) => !/^[A-Za-z][A-Za-z0-9]*$/.test(icon_key)),
      mode: 'read-only',
    });
  } catch (error) {
    console.error('RBAC audit endpoint error:', error);
    res.status(500).json({ error: 'Failed to audit RBAC configuration' });
  }
});

// Create a role with explicit normalized grants; an omitted grant list grants nothing.
router.post('/roles', checkRole(), async (req, res) => {
  try {
    const roleName = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const description = typeof req.body.description === 'string' ? req.body.description.trim() : '';
    const permissionCodes = req.body.permissionCodes ?? [];
    if (!roleName || roleName.length > 50) return res.status(400).json({ error: 'Role name must be between 1 and 50 characters' });
    if (description.length > 500) return res.status(400).json({ error: 'Role description must be 500 characters or fewer' });
    if (!Array.isArray(permissionCodes) || permissionCodes.length > 250 || permissionCodes.some((code) => typeof code !== 'string' || code.length > 150)) {
      return res.status(400).json({ error: 'Invalid permission list' });
    }
    if (await prisma.roles.findUnique({ where: { name: roleName } })) return res.status(409).json({ error: 'A role with this name already exists' });

    const uniqueCodes = [...new Set(permissionCodes)];
    const grants = await prisma.permissions.findMany({ where: { code: { in: uniqueCodes }, is_active: true }, select: { id: true, code: true } });
    if (grants.length !== uniqueCodes.length) return res.status(400).json({ error: 'Unknown or inactive permission code' });
    if (!(await canGrantPermissionCodes(req.user, grants.map(({ code }) => code)))) {
      return res.status(403).json({ error: 'You cannot grant permissions you do not hold' });
    }
    const role = await prisma.$transaction(async (tx) => {
      const created = await tx.roles.create({ data: { name: roleName, description, permissions: { menus: [], apis: [] } } });
      if (grants.length) await tx.role_permissions.createMany({
        data: grants.map(({ id }) => ({ role_id: created.id, permission_id: id })),
        skipDuplicates: true,
      });
      return { ...created, _id: created.id, permissionCodes: grants.map(({ code }) => code) };
    });
    res.status(201).json({ role });
  } catch (error) {
    console.error('Create role error:', error);
    res.status(500).json({ error: 'Failed to create role' });
  }
});

// Create a user without replacing the current administrator's login session.
router.post('/users', checkRole(), async (req, res) => {
  try {
    const body = req.body || {};
    const { name, email, password, role_id: roleId } = body;
    const actorFactoryId = req.user.factory_id?.id ?? req.user.factory_id?._id ?? req.user.factory_id ?? null;
    const canViewAll = await hasExplicitPermission(req.user, 'api:users.view_all');
    let assignedFactoryId = actorFactoryId;
    if (actorFactoryId == null) {
      if (!canViewAll) return res.status(403).json({ error: 'Factory scope is required to create users' });
      assignedFactoryId = Number(body.factory_id);
      if (!Number.isInteger(assignedFactoryId) || assignedFactoryId < 1 || !(await prisma.factories.findUnique({ where: { id: assignedFactoryId } }))) {
        return res.status(400).json({ error: 'A valid factory_id is required for cross-factory user creation' });
      }
    } else if (body.factory_id !== undefined && Number(body.factory_id) !== Number(actorFactoryId)) {
      return res.status(403).json({ error: 'Users can only be created inside your factory' });
    }
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 100 || typeof email !== 'string' || email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || typeof password !== 'string' || password.length < 8 || password.length > 72 || !Number.isInteger(Number(roleId)) || Number(roleId) < 1) {
      return res.status(400).json({ error: 'Valid name, email, password, and role are required' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) return res.status(409).json({ error: 'Email already registered' });

    const role = await prisma.roles.findUnique({ where: { id: Number(roleId) } });
    if (!role || !role.is_active) return res.status(400).json({ error: 'Selected role does not exist or is inactive' });
    if (!(await canAssignRole(req.user, role))) {
      return res.status(403).json({ error: 'You cannot assign a role with permissions you do not hold' });
    }

    const user = await User.create({
      user_id: generateUserId(),
      name: name.trim(),
      email: normalizedEmail,
      password: await bcrypt.hash(password, 10),
      role_id: role.id,
      factory_id: assignedFactoryId == null ? null : Number(assignedFactoryId)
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

// Change a user's assigned role only within the caller's authorized factory scope.
router.put('/users/:user_id/role', checkRole(), async (req, res) => {
  try {
    const roleId = Number(req.body.role_id);
    const factoryId = req.user.factory_id?.id ?? req.user.factory_id?._id ?? req.user.factory_id;
    const canViewAll = await hasExplicitPermission(req.user, 'api:users.view_all');
    if (!Number.isInteger(roleId) || roleId < 1) return res.status(400).json({ error: 'Valid role_id is required' });
    if (factoryId == null && !canViewAll) return res.status(403).json({ error: 'Factory scope is required to update users' });
    const role = await prisma.roles.findUnique({ where: { id: roleId } });
    if (!role || !role.is_active) return res.status(400).json({ error: 'Selected role does not exist or is inactive' });
    if (!(await canAssignRole(req.user, role))) {
      return res.status(403).json({ error: 'You cannot assign a role with permissions you do not hold' });
    }
    const userFilter = { user_id: req.params.user_id, ...(canViewAll ? {} : { factory_id: factoryId }) };
    const targetUser = await User.findOne(userFilter);
    if (!targetUser) return res.status(404).json({ error: 'User not found' });
    await User.findOneAndUpdate(userFilter, { role_id: roleId });
    const user = await User.findById(targetUser._id).populate('role_id');
    res.json({ user });
  } catch (error) {
    console.error('Update user role error:', error);
    res.status(500).json({ error: 'Failed to update user role' });
  }
});

module.exports = router;
