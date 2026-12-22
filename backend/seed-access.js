/**
 * Idempotent access bootstrap for ScaleTextile.
 *
 * Creates the complete menu/permission catalog, standard roles, one factory,
 * and an administrator with access to every active permission.
 *
 * Required for a new administrator:
 *   ADMIN_EMAIL=admin@example.com
 *   ADMIN_PASSWORD=<12-72 character password>
 *
 * Run from the repository root with:
 *   node backend/seed-access.js
 */

require('dotenv').config();

const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { prisma, initSchema, close } = require('./db');

const MENU_CATALOG = [
  { code: 'menu:dashboard', name: 'Dashboard', route: '/dashboard', icon_key: 'House', sort_order: 10 },
  { code: 'menu:loom_monitoring', name: 'Loom Monitoring', route: '/looms', icon_key: 'Factory', sort_order: 20 },
  { code: 'menu:machine_master', name: 'Machine Master', route: '/machine-master', icon_key: 'Cpu', sort_order: 30 },
  { code: 'menu:machine_group', name: 'Machine Group', route: '/machine-group', icon_key: 'Stack', sort_order: 40 },
  { code: 'menu:power_monitoring', name: 'Power Monitoring', route: '/power', icon_key: 'Lightning', sort_order: 50 },
  { code: 'menu:long_stop_monitoring', name: 'Long Stop Monitoring', route: '/long-stops', icon_key: 'Warning', sort_order: 60 },
  { code: 'menu:h_plant_monitoring', name: 'H-Plant Monitoring', route: '/hplant', icon_key: 'Drop', sort_order: 70 },
  { code: 'menu:compressor_monitoring', name: 'Compressor Monitoring', route: '/compressors', icon_key: 'Wind', sort_order: 80 },
  { code: 'menu:analytics', name: 'Analytics', route: '/analytics', icon_key: 'ChartBar', sort_order: 90 },
  { code: 'menu:production_analytics', name: 'Production Analytics', route: '/analytics/production', icon_key: 'ChartBar', sort_order: 91, parent: 'menu:analytics' },
  { code: 'menu:long_stop_analysis', name: 'Long Stop Analysis', route: '/analytics/long-stops', icon_key: 'ChartBar', sort_order: 92, parent: 'menu:analytics' },
  { code: 'menu:group_performance', name: 'Group Performance', route: '/analytics/group-performance', icon_key: 'ChartBar', sort_order: 93, parent: 'menu:analytics' },
  { code: 'menu:weaver_analytics', name: 'Weaver Analytics', route: '/analytics/weaver', icon_key: 'ChartBar', sort_order: 94, parent: 'menu:analytics' },
  { code: 'menu:orders_beams_warp', name: 'Order/Beam/Warp', route: '/orders', icon_key: 'Package', sort_order: 100 },
  { code: 'menu:transactions', name: 'Transactions', route: '/transactions', icon_key: 'Users', sort_order: 110 },
  { code: 'menu:employee_management', name: 'Employee Management', route: '/transactions/employees', icon_key: 'Users', sort_order: 111, parent: 'menu:transactions' },
  { code: 'menu:weaver_assignment', name: 'Weaver Assignment', route: '/transactions/weaver-assignment', icon_key: 'Users', sort_order: 112, parent: 'menu:transactions' },
  { code: 'menu:attendance', name: 'Attendance', route: '/transactions/attendance', icon_key: 'Clock', sort_order: 113, parent: 'menu:transactions' },
  { code: 'menu:reports', name: 'Reports', route: '/reports', icon_key: 'FileText', sort_order: 120 },
  { code: 'menu:production_monitoring_report', name: 'Production Monitoring Report', route: '/reports/production', icon_key: 'FileText', sort_order: 121, parent: 'menu:reports' },
  { code: 'menu:weaver_efficiency_report', name: 'Weaver Efficiency Report', route: '/reports/weaver-efficiency', icon_key: 'FileText', sort_order: 122, parent: 'menu:reports' },
  { code: 'menu:shift_production_report', name: 'Shift Production Report', route: '/reports/shift-production', icon_key: 'FileText', sort_order: 123, parent: 'menu:reports' },
  { code: 'menu:machine_performance_report', name: 'Machine Performance Report', route: '/reports/machine-performance', icon_key: 'FileText', sort_order: 124, parent: 'menu:reports' },
  { code: 'menu:article_production_report', name: 'Article Production Summary', route: '/reports/article-production', icon_key: 'FileText', sort_order: 125, parent: 'menu:reports' },
  { code: 'menu:daily_production_report', name: 'Daily Production Summary', route: '/reports/daily-production', icon_key: 'FileText', sort_order: 126, parent: 'menu:reports' },
  { code: 'menu:weekly_production_report', name: 'Weekly Production Summary', route: '/reports/weekly-production', icon_key: 'FileText', sort_order: 127, parent: 'menu:reports' },
  { code: 'menu:monthly_production_report', name: 'Monthly Production Summary', route: '/reports/monthly-production', icon_key: 'FileText', sort_order: 128, parent: 'menu:reports' },
  { code: 'menu:settings', name: 'Settings', route: '/settings', icon_key: 'Gear', sort_order: 130 },
  { code: 'menu:shift_timings', name: 'Shift Timings', route: '/settings/shifts', icon_key: 'Clock', sort_order: 131, parent: 'menu:settings' },
  { code: 'menu:alert_thresholds', name: 'Alert Thresholds', route: '/settings/thresholds', icon_key: 'Warning', sort_order: 132, parent: 'menu:settings' },
  { code: 'menu:users', name: 'Users', route: '/settings/users', icon_key: 'Users', sort_order: 133, parent: 'menu:settings' },
  { code: 'menu:roles', name: 'Roles', route: '/settings/roles', icon_key: 'ShieldCheck', sort_order: 134, parent: 'menu:settings' },
  { code: 'menu:role_permissions', name: 'Role Permissions', route: '/settings/role-permissions', icon_key: 'ShieldCheck', sort_order: 135, parent: 'menu:settings' },
  { code: 'menu:whatsapp_notifications', name: 'WhatsApp Notifications', route: '/settings/whatsapp', icon_key: 'Bell', sort_order: 136, parent: 'menu:settings' },
];

const API_GRANTS = [
  ['dashboard', 'view'],
  ['looms', 'view'], ['looms', 'create'], ['looms', 'update'], ['looms', 'delete'],
  ['groups', 'view'], ['groups', 'create'], ['groups', 'update'], ['groups', 'delete'],
  ['power', 'view'], ['hplant', 'view'], ['compressors', 'view'],
  ['analytics', 'view'],
  ['orders', 'view'], ['orders', 'create'], ['orders', 'update'], ['orders', 'delete'],
  ['transactions', 'view'], ['transactions', 'create'], ['transactions', 'update'], ['transactions', 'delete'],
  ['reports', 'view'],
  ['settings', 'view'], ['settings', 'update'],
  ['roles', 'view'], ['roles', 'create'], ['roles', 'update'], ['roles', 'delete'],
  ['users', 'view'], ['users', 'create'], ['users', 'update'], ['users', 'delete'], ['users', 'view_all'],
  ['attendance', 'view_all'],
  ['permissions', 'view'], ['permissions', 'create'], ['permissions', 'update'], ['permissions', 'delete'],
  ['menus', 'view'], ['menus', 'create'], ['menus', 'update'], ['menus', 'delete'],
  ['audit', 'view'],
  ['whatsapp', 'view'], ['whatsapp', 'create'],
];

const ALL_MENU_CODES = MENU_CATALOG.map(({ code }) => code);
const ALL_PERMISSION_CODES = [
  ...ALL_MENU_CODES.map((code) => `${code}:view`),
  'api:*',
  ...API_GRANTS.map(([resource, action]) => `api:${resource}.${action}`),
];

const ROLE_DEFINITIONS = [
  {
    name: 'SaaS Owner',
    description: 'Full system access across all factories.',
    allPermissions: true,
  },
  {
    name: 'Factory Admin',
    description: 'Full access to all menus and operations for a factory.',
    allPermissions: true,
  },
  {
    name: 'Supervisor',
    description: 'Supervises factory operations, analytics, transactions, and reports.',
    menus: [
      'menu:dashboard', 'menu:loom_monitoring', 'menu:power_monitoring',
      'menu:h_plant_monitoring', 'menu:compressor_monitoring', 'menu:analytics',
      'menu:production_analytics', 'menu:long_stop_analysis', 'menu:group_performance',
      'menu:weaver_analytics', 'menu:transactions', 'menu:employee_management',
      'menu:weaver_assignment', 'menu:attendance', 'menu:reports',
      'menu:production_monitoring_report', 'menu:weaver_efficiency_report',
      'menu:shift_production_report', 'menu:machine_performance_report',
      'menu:article_production_report', 'menu:daily_production_report',
      'menu:weekly_production_report', 'menu:monthly_production_report',
    ],
    apis: [
      'api:dashboard.view', 'api:looms.view', 'api:looms.update', 'api:power.view',
      'api:hplant.view', 'api:compressors.view', 'api:analytics.view',
      'api:transactions.view', 'api:reports.view',
    ],
  },
  {
    name: 'Weaver',
    description: 'Basic loom monitoring access.',
    menus: ['menu:dashboard', 'menu:loom_monitoring'],
    apis: ['api:dashboard.view', 'api:looms.view'],
  },
];

function permissionDefinition(code) {
  if (code.startsWith('menu:')) {
    const menu = MENU_CATALOG.find(({ code: menuCode }) => menuCode === code.replace(/:view$/, ''));
    return {
      name: code,
      action: 'view',
      description: `View ${menu?.name || code}`,
    };
  }

  const [, resource = '', action = 'legacy'] = code.match(/^api:([^.*]+)\.?([^.]*)$/) || [];
  return {
    name: code,
    action: code === 'api:*' ? 'all' : action || 'legacy',
    description: code === 'api:*' ? 'All API permissions' : `${action || 'Access'} ${resource}`,
  };
}

async function upsertMenu(tx, definition) {
  const existing = await tx.menus.findFirst({ where: { code: definition.code } });
  const data = {
    code: definition.code,
    name: definition.name,
    route: definition.route,
    icon_key: definition.icon_key,
    sort_order: definition.sort_order,
    is_active: true,
  };

  return existing
    ? tx.menus.update({ where: { id: existing.id }, data })
    : tx.menus.create({ data });
}

async function upsertPermission(tx, code) {
  const definition = permissionDefinition(code);
  return tx.permissions.upsert({
    where: { code },
    update: {
      name: definition.name,
      action: definition.action,
      description: definition.description,
      is_active: true,
    },
    create: {
      code,
      name: definition.name,
      action: definition.action,
      description: definition.description,
      is_active: true,
    },
  });
}

async function upsertRole(tx, definition, permissionCodes) {
  const permissions = {
    menus: permissionCodes.filter((code) => code.startsWith('menu:')).map((code) => {
      const menu = MENU_CATALOG.find(({ code: menuCode }) => `${menuCode}:view` === code);
      return menu?.name;
    }).filter(Boolean),
    apis: definition.allPermissions ? ['*'] : permissionCodes.filter((code) => code.startsWith('api:')).map((code) => code.replace(/^api:/, '')),
  };

  const existing = await tx.roles.findFirst({ where: { name: definition.name } });
  const data = {
    name: definition.name,
    description: definition.description,
    permissions,
    is_active: true,
  };
  return existing
    ? tx.roles.update({ where: { id: existing.id }, data })
    : tx.roles.create({ data });
}

async function seedAccess() {
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;
  const adminName = process.env.ADMIN_NAME?.trim() || 'Factory Administrator';
  const factoryCode = process.env.FACTORY_CODE?.trim() || 'DEMO_FACTORY';
  const factoryName = process.env.FACTORY_NAME?.trim() || 'Demo Textile Factory';
  const factoryLocation = process.env.FACTORY_LOCATION?.trim() || 'Demo Location';

  if (!adminEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
    throw new Error('Set a valid ADMIN_EMAIL before running this seed.');
  }

  await initSchema();

  // The catalog is intentionally written in one transaction, but it contains
  // dependent IDs. Catalog rows are inserted in batches so the transaction
  // remains short even on a remote PostgreSQL instance.
  const result = await prisma.$transaction(async (tx) => {
    const menuCodes = MENU_CATALOG.map(({ code }) => code);
    let menuRows = await tx.menus.findMany({
      where: { code: { in: menuCodes } },
    });
    const existingMenuCodes = new Set(menuRows.map(({ code }) => code));
    const missingMenus = MENU_CATALOG
      .filter(({ code }) => !existingMenuCodes.has(code))
      .map(({ code, name, route, icon_key, sort_order }) => ({
        code,
        name,
        route,
        icon_key,
        sort_order,
        parent_id: null,
        is_active: true,
      }));
    if (missingMenus.length) {
      await tx.menus.createMany({ data: missingMenus });
    }

    menuRows = await tx.menus.findMany({ where: { code: { in: menuCodes } } });
    const menusByCode = new Map(menuRows.map((menu) => [menu.code, menu]));
    await tx.menus.updateMany({ where: { code: { in: menuCodes } }, data: { is_active: true } });

    // Set parents after every menu exists, so the seed remains order-independent.
    for (const menuDefinition of MENU_CATALOG) {
      if (menuDefinition.parent) {
        await tx.menus.update({
          where: { id: menusByCode.get(menuDefinition.code).id },
          data: { parent_id: menusByCode.get(menuDefinition.parent).id },
        });
      }
    }

    let permissionRows = await tx.permissions.findMany({
      where: { code: { in: ALL_PERMISSION_CODES } },
    });
    const existingPermissionCodes = new Set(permissionRows.map(({ code }) => code));
    const missingPermissions = ALL_PERMISSION_CODES
      .filter((code) => !existingPermissionCodes.has(code))
      .map((code) => {
        const definition = permissionDefinition(code);
        return {
          code,
          name: definition.name,
          action: definition.action,
          description: definition.description,
          is_active: true,
        };
      });
    if (missingPermissions.length) {
      await tx.permissions.createMany({ data: missingPermissions });
    }
    await tx.permissions.updateMany({ where: { code: { in: ALL_PERMISSION_CODES } }, data: { is_active: true } });
    permissionRows = await tx.permissions.findMany({ where: { code: { in: ALL_PERMISSION_CODES } } });
    const permissionsByCode = new Map(permissionRows.map((permission) => [permission.code, permission]));

    const menuPermissionRows = MENU_CATALOG.map(({ code }) => ({
      menu_id: menusByCode.get(code).id,
      permission_id: permissionsByCode.get(`${code}:view`).id,
    }));
    await tx.menu_permissions.deleteMany({
      where: { menu_id: { in: menuPermissionRows.map(({ menu_id }) => menu_id) } },
    });
    await tx.menu_permissions.createMany({ data: menuPermissionRows, skipDuplicates: true });

    const rolesByName = new Map();
    for (const roleDefinition of ROLE_DEFINITIONS) {
      const permissionCodes = roleDefinition.allPermissions
        ? ALL_PERMISSION_CODES
        : [...new Set([...(roleDefinition.menus || []).map((code) => `${code}:view`), ...(roleDefinition.apis || [])])];
      const role = await upsertRole(tx, roleDefinition, permissionCodes);
      rolesByName.set(roleDefinition.name, { role, permissionCodes });

      await tx.role_permissions.deleteMany({ where: { role_id: role.id } });
      await tx.role_permissions.createMany({
        data: permissionCodes.map((code) => ({
          role_id: role.id,
          permission_id: permissionsByCode.get(code).id,
        })),
        skipDuplicates: true,
      });
    }

    let factory = await tx.factories.findFirst({ where: { code: factoryCode } });
    const factoryData = {
      name: factoryName,
      code: factoryCode,
      location: factoryLocation,
      total_looms: 0,
      total_employees: 0,
      is_active: true,
    };
    factory = factory
      ? await tx.factories.update({ where: { id: factory.id }, data: factoryData })
      : await tx.factories.create({ data: factoryData });

    const adminRole = rolesByName.get('Factory Admin').role;
    let admin = await tx.users.findFirst({ where: { email: adminEmail } });
    if (!admin) {
      if (typeof adminPassword !== 'string' || adminPassword.length < 12 || adminPassword.length > 72) {
        throw new Error('Set ADMIN_PASSWORD to a value between 12 and 72 characters for a new admin account.');
      }
      admin = await tx.users.create({
        data: {
          user_id: `user_${crypto.randomBytes(6).toString('hex')}`,
          email: adminEmail,
          password: await bcrypt.hash(adminPassword, 10),
          name: adminName,
          role_id: adminRole.id,
          factory_id: factory.id,
          is_active: true,
        },
      });
    } else {
      admin = await tx.users.update({
        where: { id: admin.id },
        data: {
          name: adminName,
          role_id: adminRole.id,
          factory_id: factory.id,
          is_active: true,
        },
      });
    }

    await tx.factories.update({ where: { id: factory.id }, data: { owner_id: admin.id } });

    return {
      menuCount: MENU_CATALOG.length,
      permissionCount: ALL_PERMISSION_CODES.length,
      roleCount: ROLE_DEFINITIONS.length,
      factory,
      admin,
    };
  }, { maxWait: 10000, timeout: 120000 });

  console.log(`Access seed complete: ${result.menuCount} menus, ${result.permissionCount} permissions, ${result.roleCount} roles.`);
  console.log(`Factory: ${result.factory.name} (${result.factory.code})`);
  console.log(`Admin: ${result.admin.email} -> Factory Admin (all permissions)`);
}

seedAccess()
  .catch((error) => {
    console.error('Access seed failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await close();
  });
