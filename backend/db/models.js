const { prisma } = require('./index');
const { createPrismaModel, translateFilter } = require('./prisma-model');

const create = (delegateName, fields, options = {}) => createPrismaModel(delegateName, { fields, ...options });

const models = {
  alerts: create('alerts', ['factory_id', 'type', 'severity', 'message', 'loom_id', 'compressor_id', 'is_resolved', 'resolved_at', 'created_at'], { orderBy: { created_at: 'desc' }, relations: { factory_id: 'factories', loom_id: 'looms', compressor_id: 'compressors' } }),
  articles: create('articles', ['article_code', 'name', 'factory_id', 'warp_count', 'weft_count', 'width', 'picks_per_inch'], { orderBy: { id: 'asc' }, relations: { factory_id: 'factories' } }),
  attendance: create('attendance', ['employee_id', 'factory_id', 'date', 'punch_in', 'punch_out', 'total_hours', 'assigned_loom_id', 'shift', 'status'], { orderBy: { date: 'desc' }, relations: { employee_id: 'employees', assigned_loom_id: 'looms', factory_id: 'factories' } }),
  beams: create('beams', ['beam_number', 'factory_id', 'order_id', 'total_length', 'used_length', 'remaining_length', 'warp_count', 'status', 'assigned_loom_id'], { orderBy: { id: 'asc' }, relations: { order_id: 'orders', factory_id: 'factories', assigned_loom_id: 'looms' } }),
  compressor_logs: create('compressor_logs', ['compressor_id', 'factory_id', 'timestamp', 'pressure', 'runtime_minutes', 'energy_kwh', 'status'], { orderBy: { timestamp: 'desc' }, relations: { compressor_id: 'compressors', factory_id: 'factories' } }),
  compressors: create('compressors', ['compressor_number', 'factory_id', 'status', 'current_pressure', 'target_pressure', 'runtime_hours', 'last_maintenance', 'next_maintenance', 'is_active'], { orderBy: { id: 'asc' }, relations: { factory_id: 'factories' }, populateTargets: { _id: { delegate: 'compressors' } } }),
  employees: create('employees', ['employee_id', 'name', 'factory_id', 'role_id', 'type', 'phone', 'email', 'shift', 'is_active', 'hired_date'], { orderBy: { id: 'asc' }, relations: { factory_id: 'factories', role_id: 'roles' } }),
  factories: create('factories', ['name', 'code', 'location', 'owner_id', 'total_looms', 'total_employees', 'is_active'], { orderBy: { id: 'asc' }, relations: { owner_id: 'users' } }),
  humidity_logs: create('humidity_logs', ['factory_id', 'timestamp', 'humidity', 'temperature', 'sensor_id', 'location'], { orderBy: { timestamp: 'desc' }, relations: { factory_id: 'factories' } }),
  long_stops: create('long_stops', ['loom_id', 'factory_id', 'start_time', 'end_time', 'duration_minutes', 'reason', 'shift', 'resolved', 'notes'], { orderBy: { start_time: 'desc' }, relations: { loom_id: 'looms', factory_id: 'factories' } }),
  loom_logs: create('loom_logs', ['loom_id', 'factory_id', 'timestamp', 'status', 'rpm', 'picks', 'stop_reason', 'efficiency', 'shift'], { orderBy: { timestamp: 'desc' }, relations: { loom_id: 'looms', factory_id: 'factories' } }),
  loom_groups: create('loom_groups', ['name', 'factory_id', 'description', 'assigned_employee_id', 'assigned_employee_name', 'looms'], {
    orderBy: { id: 'asc' },
    relations: { assigned_employee_id: 'employees', factory_id: 'factories' },
    customPopulates: {
      looms: async (ids) => {
        const rows = await prisma.looms.findMany({
          where: { id: { in: Array.isArray(ids) ? ids.map(Number).filter(Number.isInteger) : [] } },
          select: { id: true, loom_number: true, status: true, efficiency: true },
          orderBy: { id: 'asc' },
        });

        // Keep group responses JSON-safe. The full loom model contains BigInt
        // counters, while this screen only needs these four fields.
        return rows.map((loom) => ({
          ...loom,
          _id: loom.id,
          efficiency: loom.efficiency == null ? loom.efficiency : Number(loom.efficiency),
        }));
      },
    },
  }),
  looms: create('looms', ['loom_number', 'factory_id', 'loom_group', 'article_id', 'order_id', 'beam_id', 'assigned_weaver_id', 'status', 'rpm', 'efficiency', 'current_picks', 'target_picks', 'is_active', 'last_online'], { orderBy: { id: 'asc' }, relations: { article_id: 'articles', order_id: 'orders', beam_id: 'beams_looms_beam_idTobeams', assigned_weaver_id: 'employees', factory_id: 'factories' }, populateTargets: { _id: { delegate: 'looms' } } }),
  orders: create('orders', ['order_number', 'factory_id', 'article_id', 'customer_name', 'total_length', 'produced_length', 'remaining_length', 'start_date', 'target_date', 'completion_date', 'status'], { orderBy: { id: 'asc' }, relations: { article_id: 'articles', factory_id: 'factories' } }),
  permissions: create('permissions', ['name', 'code', 'action', 'description', 'is_active'], { orderBy: { id: 'asc' } }),
  menus: create('menus', ['code', 'name', 'route', 'icon_key', 'parent_id', 'sort_order', 'is_active'], { orderBy: { sort_order: 'asc' } }),
  role_permissions: create('role_permissions', ['role_id', 'permission_id'], { orderBy: { role_id: 'asc' } }),
  menu_permissions: create('menu_permissions', ['menu_id', 'permission_id'], { orderBy: { menu_id: 'asc' } }),
  power_logs: create('power_logs', ['factory_id', 'timestamp', 'phase_r', 'phase_y', 'phase_b', 'frequency', 'total_kwh', 'loom_id', 'compressor_id', 'section', 'shift'], { orderBy: { timestamp: 'desc' }, relations: { factory_id: 'factories', loom_id: 'looms', compressor_id: 'compressors' } }),
  punch_logs: create('punch_logs', ['employee_id', 'factory_id', 'timestamp', 'punch_type', 'device_id'], { orderBy: { timestamp: 'desc' }, relations: { employee_id: 'employees', factory_id: 'factories' } }),
  raw_data: create('raw_data', ['aircon', 'shifts', 'long_stops', 'wop', 'order_data', 'date', 'time', 'created_at', 'updated_at'], { orderBy: { id: 'desc' } }),
  roles: create('roles', ['name', 'permissions', 'description'], { orderBy: { id: 'asc' } }),
  settings: create('settings', ['factory_id', 'shift_timings', 'thresholds', 'whatsapp', 'updated_at'], { orderBy: { id: 'asc' }, relations: { factory_id: 'factories' } }),
  user_sessions: create('user_sessions', ['user_id', 'session_token', 'expires_at'], { orderBy: { id: 'asc' } }),
  users: create('users', ['user_id', 'email', 'password', 'name', 'picture', 'google_id', 'role_id', 'factory_id', 'phone', 'is_active', 'updated_at'], {
    orderBy: { created_at: 'desc' },
    // The current database introspection does not expose the FK as a Prisma
    // relation. Resolve the role explicitly so populate('role_id') remains
    // compatible with both the current and regenerated Prisma clients.
    customPopulates: {
      role_id: async (roleId) => {
        if (roleId == null) return null;
        const role = await prisma.roles.findUnique({ where: { id: Number(roleId) } });
        return role ? { ...role, _id: role.id } : null;
      },
    },
    relations: { factory_id: 'factories_users_factory_idTofactories' },
  }),
};

models.power_logs.aggregate = async (pipeline = []) => {
  const match = pipeline.find((stage) => stage.$match)?.$match || {};
  const group = pipeline.find((stage) => stage.$group)?.$group;
  if (!group) return models.power_logs.find(match);

  const dateExpression = group._id?.$dateToString;
  const groupField = typeof group._id === 'string' && group._id.startsWith('$') ? group._id.slice(1) : null;
  const factoryId = Number(match.factory_id);
  const start = match.timestamp?.$gte;
  if (Number.isInteger(factoryId) && start instanceof Date && dateExpression) {
    const results = await prisma.$queryRaw`
      SELECT
        TO_CHAR(DATE_TRUNC('hour', "timestamp" AT TIME ZONE 'UTC'), 'YYYY-MM-DD HH24:00') AS "_id",
        COALESCE(SUM(total_kwh), 0)::float8 AS total_kwh,
        AVG(frequency)::float8 AS avg_freq
      FROM power_logs
      WHERE factory_id = ${factoryId}
        AND "timestamp" >= ${start}::timestamptz
      GROUP BY 1
      ORDER BY 1
    `;
    return results.map((row) => ({
      _id: row._id,
      total_kwh: Number(row.total_kwh),
      avg_freq: row.avg_freq == null ? null : Number(row.avg_freq),
    }));
  }

  if (Number.isInteger(factoryId) && start instanceof Date && ['loom_id', 'compressor_id'].includes(groupField)) {
    const results = groupField === 'loom_id'
      ? await prisma.$queryRaw`
          SELECT loom_id AS "_id", COALESCE(SUM(total_kwh), 0)::float8 AS total_kwh
          FROM power_logs
          WHERE factory_id = ${factoryId}
            AND "timestamp" >= ${start}::timestamptz
            AND loom_id IS NOT NULL
          GROUP BY loom_id
          ORDER BY total_kwh DESC
        `
      : await prisma.$queryRaw`
          SELECT compressor_id AS "_id", COALESCE(SUM(total_kwh), 0)::float8 AS total_kwh
          FROM power_logs
          WHERE factory_id = ${factoryId}
            AND "timestamp" >= ${start}::timestamptz
            AND compressor_id IS NOT NULL
          GROUP BY compressor_id
        `;
    return results.map((row) => ({ _id: Number(row._id), total_kwh: Number(row.total_kwh) }));
  }

  const rows = await prisma.power_logs.findMany({
    where: translateFilter(match),
    select: { timestamp: true, total_kwh: true, frequency: true, loom_id: true, compressor_id: true },
  });
  const buckets = new Map();
  for (const row of rows) {
    let key;
    if (dateExpression) {
      key = row.timestamp.toISOString().slice(0, 13).replace('T', ' ') + ':00';
    } else if (groupField) {
      key = row[groupField];
    } else {
      continue;
    }
    const bucket = buckets.get(key) || { _id: key, totalKwh: 0, frequencyTotal: 0, frequencyCount: 0 };
    bucket.totalKwh += Number(row.total_kwh || 0);
    if (row.frequency != null) {
      bucket.frequencyTotal += Number(row.frequency);
      bucket.frequencyCount += 1;
    }
    buckets.set(key, bucket);
  }
  let results = [...buckets.values()].map((bucket) => ({
    _id: bucket._id,
    total_kwh: bucket.totalKwh,
    ...(dateExpression ? { avg_freq: bucket.frequencyCount ? bucket.frequencyTotal / bucket.frequencyCount : null } : {}),
  }));
  if (pipeline.some((stage) => stage.$sort?._id === 1)) results.sort((a, b) => String(a._id).localeCompare(String(b._id)));
  if (pipeline.some((stage) => stage.$sort?.total_kwh === -1)) results.sort((a, b) => b.total_kwh - a.total_kwh);
  return results;
};

models.loom_logs.aggregate = async (pipeline = []) => {
  const match = pipeline.find((stage) => stage.$match)?.$match || {};
  const group = pipeline.find((stage) => stage.$group)?.$group;
  if (!group) return models.loom_logs.find(match);

  const subtract = pipeline.find((stage) => stage.$addFields?.hoursSinceStart)?.$addFields.hoursSinceStart.$floor.$divide[0].$subtract;
  const shiftStart = subtract?.[1] instanceof Date ? subtract[1] : new Date(subtract?.[1]);
  const intervalMilliseconds = pipeline.find((stage) => stage.$addFields?.intervalIndex)?.$addFields.intervalIndex.$floor.$divide[1] || 7200000;
  const loomIds = match.loom_id?.$in;
  const start = match.timestamp?.$gte;
  const end = match.timestamp?.$lt;
  const factoryId = Number(match.factory_id);
  if (Array.isArray(loomIds) && loomIds.length && start instanceof Date && end instanceof Date && Number.isInteger(factoryId)) {
    const intervalSeconds = intervalMilliseconds / 1000;
    const buckets = await prisma.$queryRaw`
      SELECT
        FLOOR(EXTRACT(EPOCH FROM ("timestamp" - ${shiftStart}::timestamptz)) / ${intervalSeconds})::int AS "_id",
        COALESCE(AVG(efficiency), 0)::float8 AS "avgEfficiency",
        COALESCE(SUM(picks), 0)::float8 AS "totalProduction",
        COUNT(*) FILTER (WHERE status = 'stopped')::int AS "totalStops"
      FROM loom_logs
      WHERE factory_id = ${factoryId}
        AND loom_id = ANY(${loomIds}::int[])
        AND "timestamp" >= ${start}::timestamptz
        AND "timestamp" < ${end}::timestamptz
      GROUP BY 1
      ORDER BY 1
    `;
    return buckets.map((bucket) => ({
      _id: Number(bucket._id),
      avgEfficiency: Number(bucket.avgEfficiency),
      totalProduction: Number(bucket.totalProduction),
      totalStops: Number(bucket.totalStops),
    }));
  }
  const rows = await prisma.loom_logs.findMany({
    where: translateFilter(match),
    select: { timestamp: true, efficiency: true, picks: true, status: true },
  });
  const buckets = new Map();
  for (const row of rows) {
    const index = Math.floor((row.timestamp.getTime() - shiftStart.getTime()) / intervalMilliseconds);
    if (index < 0 || index >= 4) continue;
    const bucket = buckets.get(index) || { _id: index, efficiencyTotal: 0, efficiencyCount: 0, totalProduction: 0, totalStops: 0 };
    if (row.efficiency != null) {
      bucket.efficiencyTotal += Number(row.efficiency);
      bucket.efficiencyCount += 1;
    }
    bucket.totalProduction += Number(row.picks || 0);
    if (row.status === 'stopped') bucket.totalStops += 1;
    buckets.set(index, bucket);
  }
  return [...buckets.values()].sort((a, b) => a._id - b._id).map((bucket) => ({
    _id: bucket._id,
    avgEfficiency: bucket.efficiencyCount ? bucket.efficiencyTotal / bucket.efficiencyCount : 0,
    totalProduction: bucket.totalProduction,
    totalStops: bucket.totalStops,
  }));
};

module.exports = models;
