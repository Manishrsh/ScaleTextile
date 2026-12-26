BEGIN;

ALTER TABLE permissions ADD COLUMN IF NOT EXISTS code VARCHAR(150);
ALTER TABLE permissions ADD COLUMN IF NOT EXISTS action VARCHAR(30) NOT NULL DEFAULT 'legacy';
UPDATE permissions SET code = 'legacy:' || id::text WHERE code IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS permissions_code_key ON permissions(code);
CREATE UNIQUE INDEX IF NOT EXISTS permissions_name_key ON permissions(name);
ALTER TABLE permissions ALTER COLUMN code SET NOT NULL;
ALTER TABLE roles ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS menus (
  id SERIAL PRIMARY KEY,
  code VARCHAR(120) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  route VARCHAR(255),
  icon_key VARCHAR(60),
  parent_id INTEGER REFERENCES menus(id) ON DELETE SET NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_menus_parent_order ON menus(parent_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_menus_active_order ON menus(is_active, sort_order);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id INTEGER NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (role_id, permission_id)
);
CREATE INDEX IF NOT EXISTS idx_role_permissions_permission ON role_permissions(permission_id);

CREATE TABLE IF NOT EXISTS menu_permissions (
  menu_id INTEGER NOT NULL REFERENCES menus(id) ON DELETE CASCADE,
  permission_id INTEGER NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (menu_id, permission_id)
);
CREATE INDEX IF NOT EXISTS idx_menu_permissions_permission ON menu_permissions(permission_id);

WITH catalog(code, name, route, icon_key, sort_order) AS (VALUES
  ('dashboard','Dashboard','/dashboard','House',10),
  ('loom_monitoring','Loom Monitoring','/looms','Factory',20),
  ('machine_master','Machine Master','/machine-master','Cpu',30),
  ('machine_group','Machine Group','/machine-group','Stack',40),
  ('power_monitoring','Power Monitoring','/power','Lightning',50),
  ('long_stop_monitoring','Long Stop Monitoring','/long-stops','Warning',60),
  ('h_plant_monitoring','H-Plant Monitoring','/hplant','Drop',70),
  ('compressor_monitoring','Compressor Monitoring','/compressors','Wind',80),
  ('analytics','Analytics','/analytics','ChartBar',90),
  ('production_analytics','Production Analytics','/analytics/production','ChartBar',91),
  ('long_stop_analysis','Long Stop Analysis','/analytics/long-stops','ChartBar',92),
  ('group_performance','Group Performance','/analytics/group-performance','ChartBar',93),
  ('weaver_analytics','Weaver Analytics','/analytics/weaver','ChartBar',94),
  ('orders_beams_warp','Order/Beam/Warp','/orders','Package',100),
  ('transactions','Transactions','/transactions','Users',110),
  ('employee_management','Employee Management','/transactions/employees','Users',111),
  ('weaver_assignment','Weaver Assignment','/transactions/weaver-assignment','Users',112),
  ('attendance','Attendance','/transactions/attendance','Clock',113),
  ('reports','Reports','/reports','FileText',120),
  ('production_monitoring_report','Production Monitoring Report','/reports/production','FileText',121),
  ('weaver_efficiency_report','Weaver Efficiency Report','/reports/weaver-efficiency','FileText',122),
  ('shift_production_report','Shift Production Report','/reports/shift-production','FileText',123),
  ('machine_performance_report','Machine Performance Report','/reports/machine-performance','FileText',124),
  ('settings','Settings','/settings','Gear',130),
  ('shift_timings','Shift Timings','/settings/shifts','Clock',131),
  ('alert_thresholds','Alert Thresholds','/settings/thresholds','Warning',132),
  ('users','Users','/settings/users','Users',133),
  ('roles','Roles','/settings/roles','ShieldCheck',134),
  ('role_permissions','Role Permissions','/settings/role-permissions','ShieldCheck',135),
  ('whatsapp_notifications','WhatsApp Notifications','/settings/whatsapp','Bell',136)
)
INSERT INTO menus(code,name,route,icon_key,sort_order)
SELECT 'menu:' || code,name,route,icon_key,sort_order FROM catalog
ON CONFLICT(code) DO NOTHING;

UPDATE menus child SET parent_id = parent.id
FROM (VALUES
  ('menu:production_analytics','menu:analytics'),
  ('menu:long_stop_analysis','menu:analytics'),
  ('menu:group_performance','menu:analytics'),
  ('menu:weaver_analytics','menu:analytics'),
  ('menu:employee_management','menu:transactions'),
  ('menu:weaver_assignment','menu:transactions'),
  ('menu:attendance','menu:transactions'),
  ('menu:production_monitoring_report','menu:reports'),
  ('menu:weaver_efficiency_report','menu:reports'),
  ('menu:shift_production_report','menu:reports'),
  ('menu:machine_performance_report','menu:reports'),
  ('menu:shift_timings','menu:settings'),
  ('menu:alert_thresholds','menu:settings'),
  ('menu:users','menu:settings'),
  ('menu:roles','menu:settings'),
  ('menu:role_permissions','menu:settings'),
  ('menu:whatsapp_notifications','menu:settings')
) AS hierarchy(child_code,parent_code)
JOIN menus parent ON parent.code = hierarchy.parent_code
WHERE child.code = hierarchy.child_code AND child.parent_id IS DISTINCT FROM parent.id;

INSERT INTO menus(code,name,route,sort_order)
SELECT DISTINCT CASE WHEN trim(m.value)='Order/Beam/Warp' THEN 'menu:orders_beams_warp'
       ELSE 'menu:' || trim(both '_' from regexp_replace(lower(m.value), '[^a-z0-9]+', '_', 'g')) END,
       left(m.value,100), NULL, 1000
FROM roles r
CROSS JOIN LATERAL jsonb_array_elements_text(CASE WHEN jsonb_typeof(r.permissions->'menus')='array' THEN r.permissions->'menus' ELSE '[]'::jsonb END) AS m(value)
WHERE trim(m.value) <> ''
ON CONFLICT(code) DO NOTHING;

INSERT INTO permissions(name,code,action,description,is_active)
SELECT left(CASE WHEN trim(m.value)='Order/Beam/Warp' THEN 'menu:orders_beams_warp' ELSE 'menu:' || trim(both '_' from regexp_replace(lower(m.value), '[^a-z0-9]+', '_', 'g')) END || ':view',100),
       CASE WHEN trim(m.value)='Order/Beam/Warp' THEN 'menu:orders_beams_warp' ELSE 'menu:' || trim(both '_' from regexp_replace(lower(m.value), '[^a-z0-9]+', '_', 'g')) END || ':view',
       'view', 'View ' || left(m.value,80), TRUE
FROM roles r
CROSS JOIN LATERAL jsonb_array_elements_text(CASE WHEN jsonb_typeof(r.permissions->'menus')='array' THEN r.permissions->'menus' ELSE '[]'::jsonb END) AS m(value)
WHERE trim(m.value) <> ''
ON CONFLICT(name) DO NOTHING;

INSERT INTO permissions(name,code,action,description,is_active)
SELECT left('api:' || trim(a.value),100), 'api:' || left(trim(a.value),145),
       CASE WHEN trim(a.value)='*' THEN 'all' ELSE COALESCE(NULLIF(split_part(trim(a.value),'.',2),''),'legacy') END,
       'Preserved role API grant', TRUE
FROM roles r
CROSS JOIN LATERAL jsonb_array_elements_text(CASE WHEN jsonb_typeof(r.permissions->'apis')='array' THEN r.permissions->'apis' ELSE '[]'::jsonb END) AS a(value)
WHERE trim(a.value) <> ''
ON CONFLICT(name) DO NOTHING;

INSERT INTO permissions(name,code,action,description,is_active)
SELECT 'api:' || resource || '.' || action,
       'api:' || resource || '.' || action,
       action,
       initcap(action) || ' ' || resource,
       TRUE
FROM (VALUES
  ('dashboard','view'),('looms','view'),('looms','create'),('looms','update'),('looms','delete'),
  ('groups','view'),('groups','create'),('groups','update'),('groups','delete'),
  ('power','view'),('hplant','view'),('compressors','view'),
  ('analytics','view'),('orders','view'),('orders','create'),('orders','update'),('orders','delete'),
  ('transactions','view'),('transactions','create'),('transactions','update'),('transactions','delete'),
  ('reports','view'),('settings','view'),('settings','update'),('roles','view'),('roles','create'),('roles','update'),('roles','delete'),
  ('users','view'),('users','create'),('users','update'),('users','delete'),('users','view_all'),('attendance','view_all'),
  ('permissions','view'),('permissions','create'),('permissions','update'),('permissions','delete'),
  ('menus','view'),('menus','create'),('menus','update'),('menus','delete'),('audit','view'),('whatsapp','view'),('whatsapp','create')
) AS grants(resource,action)
ON CONFLICT(name) DO NOTHING;

INSERT INTO permissions(name,code,action,description,is_active)
SELECT left(m.code || ':view',100), m.code || ':view', 'view', 'View ' || left(m.name,80), TRUE
FROM menus m
ON CONFLICT(name) DO NOTHING;

INSERT INTO role_permissions(role_id,permission_id)
SELECT DISTINCT r.id,p.id
FROM roles r
CROSS JOIN LATERAL jsonb_array_elements_text(CASE WHEN jsonb_typeof(r.permissions->'menus')='array' THEN r.permissions->'menus' ELSE '[]'::jsonb END) AS m(value)
JOIN permissions p ON p.code = CASE WHEN trim(m.value)='Order/Beam/Warp' THEN 'menu:orders_beams_warp' ELSE 'menu:' || trim(both '_' from regexp_replace(lower(m.value), '[^a-z0-9]+', '_', 'g')) END || ':view'
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions(role_id,permission_id)
SELECT DISTINCT r.id,p.id
FROM roles r
CROSS JOIN LATERAL jsonb_array_elements_text(CASE WHEN jsonb_typeof(r.permissions->'apis')='array' THEN r.permissions->'apis' ELSE '[]'::jsonb END) AS a(value)
JOIN permissions p ON p.code = 'api:' || left(trim(a.value),145)
ON CONFLICT DO NOTHING;

INSERT INTO menu_permissions(menu_id,permission_id)
SELECT m.id,p.id
FROM menus m JOIN permissions p ON p.code = m.code || ':view'
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions(role_id,permission_id)
SELECT DISTINCT old_grant.role_id, canonical_permission.id
FROM role_permissions old_grant
JOIN permissions old_permission ON old_permission.id = old_grant.permission_id AND old_permission.code = 'menu:order_beam_warp:view'
JOIN permissions canonical_permission ON canonical_permission.code = 'menu:orders_beams_warp:view'
ON CONFLICT DO NOTHING;

UPDATE menus SET is_active = FALSE
WHERE code = 'menu:order_beam_warp'
  AND EXISTS (SELECT 1 FROM menus canonical WHERE canonical.code = 'menu:orders_beams_warp');

COMMIT;
