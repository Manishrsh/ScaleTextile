const fs = require('node:fs');
const path = require('node:path');
const { prisma } = require('../db');

const migrationPath = path.join(__dirname, '../prisma/migrations/20261213_normalized_rbac/migration.sql');
const apply = process.argv.includes('--apply');
const supportedIconKeys = new Set([
  'House','Factory','Lightning','Drop','Wind','ChartBar','Package','Users','FileText','Gear',
  'Target','Warning','CaretDown','CaretRight','Cpu','Stack','Table','SquaresFour','TextT','Clock','Bell','ShieldCheck',
]);

async function audit() {
  const tables = await prisma.$queryRawUnsafe(`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = current_schema()
      AND table_name IN ('roles','permissions','menus','role_permissions','menu_permissions')
    ORDER BY table_name
  `);
  const present = new Set(tables.map(({ table_name: name }) => name));
  const report = { mode: apply ? 'apply' : 'read-only', tables: [...present], missingTables: [], counts: {}, issues: [] };
  for (const name of ['roles','permissions','menus','role_permissions','menu_permissions']) {
    if (!present.has(name)) report.missingTables.push(name);
  }
  if (report.missingTables.length) {
    report.issues.push(`RBAC migration missing tables: ${report.missingTables.join(', ')}`);
    return report;
  }

  const [counts] = await prisma.$queryRawUnsafe(`
    SELECT
      (SELECT count(*)::int FROM roles) AS roles,
      (SELECT count(*)::int FROM permissions) AS permissions,
      (SELECT count(*)::int FROM menus) AS menus,
      (SELECT count(*)::int FROM role_permissions) AS role_permissions,
      (SELECT count(*)::int FROM menu_permissions) AS menu_permissions
  `);
  report.counts = counts;
  const inactiveRoles = await prisma.$queryRawUnsafe('SELECT id, name FROM roles WHERE is_active = FALSE ORDER BY id');
  const inactiveMenus = await prisma.$queryRawUnsafe('SELECT id, code, name FROM menus WHERE is_active = FALSE ORDER BY id');
  const missingMenuGrants = await prisma.$queryRawUnsafe(`
    SELECT m.code, m.name FROM menus m
    JOIN menu_permissions mp ON mp.menu_id = m.id
    JOIN permissions p ON p.id = mp.permission_id
    LEFT JOIN role_permissions rp ON rp.permission_id = p.id
    WHERE m.is_active = TRUE AND rp.permission_id IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM role_permissions wildcard_grant
        JOIN permissions wildcard_permission ON wildcard_permission.id = wildcard_grant.permission_id
        WHERE wildcard_permission.code = 'api:*'
      )
    ORDER BY m.sort_order, m.id
  `);
  const iconRows = await prisma.$queryRawUnsafe(`
    SELECT id, code, name, icon_key FROM menus
    WHERE icon_key IS NOT NULL
    ORDER BY id
  `);
  const badIcons = iconRows.filter(({ icon_key }) => !supportedIconKeys.has(icon_key));
  const missingRoutes = await prisma.$queryRawUnsafe(`
    SELECT id, code, name FROM menus WHERE is_active = TRUE AND route IS NULL ORDER BY sort_order, id
  `);
  const missingBackfills = await prisma.$queryRawUnsafe(`
    WITH intended AS (
      SELECT r.id AS role_id,
        CASE WHEN trim(m.value)='Order/Beam/Warp' THEN 'menu:orders_beams_warp' ELSE 'menu:' || trim(both '_' from regexp_replace(lower(m.value), '[^a-z0-9]+', '_', 'g')) END || ':view' AS code
      FROM roles r
      CROSS JOIN LATERAL jsonb_array_elements_text(CASE WHEN jsonb_typeof(r.permissions->'menus')='array' THEN r.permissions->'menus' ELSE '[]'::jsonb END) AS m(value)
      UNION
      SELECT r.id AS role_id, 'api:' || left(trim(a.value),145) AS code
      FROM roles r
      CROSS JOIN LATERAL jsonb_array_elements_text(CASE WHEN jsonb_typeof(r.permissions->'apis')='array' THEN r.permissions->'apis' ELSE '[]'::jsonb END) AS a(value)
    )
    SELECT i.role_id, r.name AS role_name, i.code
    FROM intended i
    JOIN roles r ON r.id = i.role_id
    LEFT JOIN permissions p ON p.code = i.code
    LEFT JOIN role_permissions rp ON rp.role_id = i.role_id AND rp.permission_id = p.id
    WHERE rp.role_id IS NULL
    ORDER BY r.name, i.code
  `);
  report.inactiveRoles = inactiveRoles;
  report.inactiveMenus = inactiveMenus;
  report.menusWithoutAssignedRole = missingMenuGrants;
  report.missingLegacyGrantBackfills = missingBackfills;
  report.menusWithoutRoute = missingRoutes;
  report.invalidIconKeys = badIcons;
  if (missingMenuGrants.length) report.issues.push('Some active catalog menus are not assigned to any role; this is not automatically repaired.');
  if (missingBackfills.length) report.issues.push('Some legacy grants were not normalized; review before relying on database-backed grants.');
  if (missingRoutes.length) report.issues.push('Some active menu entries have no route and need catalog review.');
  if (badIcons.length) report.issues.push('Some menu icon identifiers need review.');
  return report;
}

async function main() {
  try {
    if (apply) {
      const sql = fs.readFileSync(migrationPath, 'utf8');
      const statements = sql.split(/;\s*(?:\r?\n|$)/).map((statement) => statement.trim()).filter((statement) => statement && !/^(BEGIN|COMMIT)$/i.test(statement));
      await prisma.$transaction(async (tx) => {
        for (const statement of statements) await tx.$executeRawUnsafe(statement);
      }, { timeout: 120000 });
    }
    const report = await audit();
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    if (report.missingTables.length) process.exitCode = 2;
    if (report.invalidIconKeys?.length || report.missingLegacyGrantBackfills?.length) process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(async (error) => {
  console.error('RBAC audit failed:', error.message);
  await prisma.$disconnect();
  process.exitCode = 1;
});
