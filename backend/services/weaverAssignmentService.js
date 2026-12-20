const { prisma } = require('../db');

const TABLES = {
  shifts: 'tbl_shift_master',
  assignments: 'tbl_loom_group_weaver_assignment',
  groups: 'loom_groups',
  employees: 'employees',
  looms: 'looms',
  live: 'raw_data_loom_current',
};

const metadataCache = new Map();
const LIVE_STALE_SECONDS = Math.max(Number(process.env.LOOM_LIVE_STALE_SECONDS) || 300, 30);
const FACTORY_TIMEZONE = process.env.FACTORY_TIMEZONE || 'Asia/Kolkata';

const asId = (value) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const getFactoryId = (user) => asId(user?.factory_id?.id ?? user?.factory_id?._id ?? user?.factory_id);

const quoteIdentifier = (value) => `"${String(value).replace(/"/g, '""')}"`;
const tableName = (name) => `public.${quoteIdentifier(TABLES[name] || name)}`;

const normalizeDate = (value) => {
  const text = String(value || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const date = new Date(`${text}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : text;
};

const addDays = (date, days) => {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};

const normalizeTime = (value) => {
  if (value == null) return null;
  const text = String(value).trim();
  const match = text.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!match) return null;
  return `${String(Math.min(Number(match[1]), 23)).padStart(2, '0')}:${match[2]}:${match[3] || '00'}`;
};

const timeToSeconds = (value) => {
  const normalized = normalizeTime(value);
  if (!normalized) return null;
  const [hours, minutes, seconds] = normalized.split(':').map(Number);
  return hours * 3600 + minutes * 60 + seconds;
};

const normalizeMachine = (value) => {
  if (value == null || value === '') return null;
  const text = String(value).trim();
  const digits = text.replace(/\D/g, '');
  return digits ? String(Number(digits)).padStart(2, '0') : text.toUpperCase();
};

const loomNumber = (value) => {
  const machine = normalizeMachine(value);
  return machine ? `L-${machine}` : null;
};

const toNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

// PostgreSQL BIGINT values are returned by Prisma as native BigInt values.
// JSON.stringify/Express cannot serialize them, and converting them to Number
// can lose precision. Keep them exact as strings at the API boundary.
const jsonSafe = (value) => JSON.parse(JSON.stringify(value, (_key, item) => (
  typeof item === 'bigint' ? item.toString() : item
)));

const toArray = (value) => {
  if (Array.isArray(value)) return value;
  if (value == null) return [];
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : value.split(',').map((item) => item.trim()).filter(Boolean);
    } catch {
      return value.split(',').map((item) => item.trim()).filter(Boolean);
    }
  }
  return [];
};

async function getTableMetadata(table) {
  const name = TABLES[table] || table;
  if (metadataCache.has(name)) return metadataCache.get(name);
  const promise = prisma.$queryRaw`
    SELECT column_name, data_type, udt_name, is_nullable
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = ${name}
    ORDER BY ordinal_position
  `.then((rows) => {
    const columns = new Map(rows.map((row) => [String(row.column_name), row]));
    return { name, columns, exists: columns.size > 0 };
  }).catch((error) => {
    metadataCache.delete(name);
    throw error;
  });
  metadataCache.set(name, promise);
  return promise;
}

function clearMetadataCache() {
  metadataCache.clear();
}

const pickColumn = (metadata, candidates, required = false) => {
  const found = candidates.find((candidate) => metadata.columns.has(candidate));
  if (!found && required) throw new Error(`Required column is missing from ${metadata.name}: ${candidates.join(', ')}`);
  return found || null;
};

const selectColumn = (metadata, candidates, alias, { required = false, cast = '' } = {}) => {
  const column = pickColumn(metadata, candidates, required);
  if (!column) return `NULL${cast ? `::${cast}` : ''} AS ${quoteIdentifier(alias)}`;
  return `${quoteIdentifier(column)}${cast ? `::${cast}` : ''} AS ${quoteIdentifier(alias)}`;
};

const rawRows = async (table, columns, where = [], values = [], options = {}) => {
  const metadata = await getTableMetadata(table);
  if (!metadata.exists) return { metadata, rows: [] };
  const sql = `SELECT ${columns.join(', ')} FROM ${tableName(table)}${where.length ? ` WHERE ${where.join(' AND ')}` : ''}${options.orderBy ? ` ORDER BY ${options.orderBy}` : ''}${options.limit ? ` LIMIT ${Number(options.limit)}` : ''}${options.offset ? ` OFFSET ${Number(options.offset)}` : ''}`;
  return { metadata, rows: await prisma.$queryRawUnsafe(sql, ...values) };
};

const mapEmployee = (row) => ({
  id: asId(row.id),
  employee_id: row.employee_id,
  name: row.name,
  factory_id: asId(row.factory_id),
  type: row.type,
  phone: row.phone || null,
  email: row.email || null,
  is_active: row.is_active !== false,
});

const mapGroup = (row) => ({
  id: asId(row.id),
  name: row.name,
  factory_id: asId(row.factory_id),
  description: row.description || null,
  assigned_employee_id: asId(row.assigned_employee_id),
  assigned_employee_name: row.assigned_employee_name || null,
  looms: toArray(row.looms),
});

async function getGroups(factoryId) {
  const { metadata, rows } = await rawRows('groups', [
    selectColumn(await getTableMetadata('groups'), ['id'], 'id', { required: true }),
    selectColumn(await getTableMetadata('groups'), ['factory_id'], 'factory_id', { required: true }),
    selectColumn(await getTableMetadata('groups'), ['name'], 'name', { required: true }),
    selectColumn(await getTableMetadata('groups'), ['description'], 'description'),
    selectColumn(await getTableMetadata('groups'), ['assigned_employee_id'], 'assigned_employee_id'),
    selectColumn(await getTableMetadata('groups'), ['assigned_employee_name'], 'assigned_employee_name'),
    selectColumn(await getTableMetadata('groups'), ['looms'], 'looms'),
  ], [`${quoteIdentifier('factory_id')} = $1`], [factoryId], { orderBy: `${quoteIdentifier('id')} ASC` });
  if (!metadata.exists) throw new Error('Required table is missing: public.loom_groups');
  return rows.map(mapGroup);
}

async function getMasterLooms(factoryId) {
  const metadata = await getTableMetadata('looms');
  if (!metadata.exists) return [];
  const columns = [
    selectColumn(metadata, ['id'], 'id'),
    selectColumn(metadata, ['loom_number', 'machine_number', 'loom'], 'loom_number'),
    selectColumn(metadata, ['factory_id'], 'factory_id'),
    selectColumn(metadata, ['loom_group', 'group_name', 'group'], 'loom_group'),
  ];
  const where = pickColumn(metadata, ['factory_id']) ? [`${quoteIdentifier(pickColumn(metadata, ['factory_id']))} = $1`] : [];
  const values = where.length ? [factoryId] : [];
  const result = await rawRows('looms', columns, where, values, { orderBy: `${quoteIdentifier(pickColumn(metadata, ['id']) || 'loom_number')} ASC` });
  return result.rows.map((row) => ({
    id: asId(row.id),
    loom_number: row.loom_number || loomNumber(row.id),
    machine: normalizeMachine(row.loom_number || row.id),
    factory_id: asId(row.factory_id) || factoryId,
    loom_group: row.loom_group || null,
  }));
}

function getLocalDateTime(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: FACTORY_TIMEZONE,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(date).reduce((result, part) => ({ ...result, [part.type]: part.value }), {});
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}:${parts.second}`,
    seconds: Number(parts.hour) * 3600 + Number(parts.minute) * 60 + Number(parts.second),
  };
}

async function getShifts(factoryId) {
  const metadata = await getTableMetadata('shifts');
  if (!metadata.exists) throw new Error('Required table is missing: public.tbl_shift_master');
  const columns = [
    selectColumn(metadata, ['id'], 'id', { required: true }),
    selectColumn(metadata, ['factory_id'], 'factory_id', { required: true }),
    selectColumn(metadata, ['shift_name', 'name'], 'shift_name'),
    selectColumn(metadata, ['shift_code', 'code'], 'shift_code'),
    selectColumn(metadata, ['start_time'], 'start_time', { required: true }),
    selectColumn(metadata, ['end_time'], 'end_time', { required: true }),
    selectColumn(metadata, ['description'], 'description'),
    selectColumn(metadata, ['is_active'], 'is_active'),
  ];
  const factoryColumn = pickColumn(metadata, ['factory_id'], true);
  const result = await rawRows('shifts', columns, [
    `${quoteIdentifier(factoryColumn)} = $1`,
    `(${pickColumn(metadata, ['is_active']) ? `${quoteIdentifier(pickColumn(metadata, ['is_active']))} = TRUE` : 'TRUE'})`,
  ], [factoryId], { orderBy: `${quoteIdentifier('id')} ASC` });
  return result.rows.map((row) => ({
    id: asId(row.id), factory_id: asId(row.factory_id), shift_name: row.shift_name || row.shift_code || `Shift ${row.id}`,
    shift_code: String(row.shift_code || row.shift_name || row.id).replace(/^shift\s*/i, '').trim().toUpperCase(),
    start_time: normalizeTime(row.start_time), end_time: normalizeTime(row.end_time),
    description: row.description || null,
  }));
}

async function getCurrentShift(factoryId, at = new Date()) {
  const local = getLocalDateTime(at);
  const shifts = await getShifts(factoryId);
  const matches = shifts.filter((shift) => {
    const start = timeToSeconds(shift.start_time);
    const end = timeToSeconds(shift.end_time);
    if (start == null || end == null || start === end) return false;
    return start < end ? local.seconds >= start && local.seconds < end : local.seconds >= start || local.seconds < end;
  });
  const shift = matches.sort((a, b) => (timeToSeconds(b.start_time) || 0) - (timeToSeconds(a.start_time) || 0))[0] || null;
  if (!shift) return { shift: null, local_date: local.date, assignment_date: local.date, timezone: FACTORY_TIMEZONE };
  const start = timeToSeconds(shift.start_time);
  const end = timeToSeconds(shift.end_time);
  const overnight = start > end;
  const assignmentDate = overnight && local.seconds < end ? addDays(local.date, -1) : local.date;
  return { shift, local_date: local.date, assignment_date: assignmentDate, timezone: FACTORY_TIMEZONE };
}

async function getWeavers(factoryId) {
  const metadata = await getTableMetadata('employees');
  if (!metadata.exists) throw new Error('Required table is missing: public.employees');
  const typeColumn = pickColumn(metadata, ['type'], true);
  const activeColumn = pickColumn(metadata, ['is_active']);
  const columns = ['id', 'employee_id', 'name', 'factory_id', 'type', 'phone', 'email', 'is_active'].map((name) => selectColumn(metadata, [name], name));
  const where = [`${quoteIdentifier(pickColumn(metadata, ['factory_id'], true))} = $1`, `LOWER(${quoteIdentifier(typeColumn)}) = 'weaver'`];
  if (activeColumn) where.push(`${quoteIdentifier(activeColumn)} = TRUE`);
  const result = await rawRows('employees', columns, where, [factoryId], { orderBy: `${quoteIdentifier('name')} ASC` });
  return result.rows.map(mapEmployee);
}

async function getAssignments({ factoryId, date, shiftId, groupId, weaverId, includeInactive = false, startDate, endDate, page = 1, limit = 100 } = {}) {
  const metadata = await getTableMetadata('assignments');
  if (!metadata.exists) throw new Error('Required table is missing: public.tbl_loom_group_weaver_assignment');
  const cols = ['id', 'factory_id', 'loom_group_id', 'weaver_id', 'assignment_date', 'shift_id', 'assigned_at', 'assigned_by', 'is_active', 'created_at', 'updated_at', 'ended_at'];
  const columns = cols.map((name) => selectColumn(metadata, [name], name));
  const factoryColumn = pickColumn(metadata, ['factory_id'], true);
  const where = [`${quoteIdentifier(factoryColumn)} = $1`];
  const values = [factoryId];
  const add = (sql, value) => { values.push(value); where.push(sql.replace('$VALUE', `$${values.length}`)); };
  if (!includeInactive && pickColumn(metadata, ['is_active'])) where.push(`${quoteIdentifier(pickColumn(metadata, ['is_active']))} = TRUE`);
  if (date) add(`${quoteIdentifier(pickColumn(metadata, ['assignment_date'], true))}::date = $VALUE::date`, normalizeDate(date));
  if (startDate) add(`${quoteIdentifier(pickColumn(metadata, ['assignment_date'], true))}::date >= $VALUE::date`, normalizeDate(startDate));
  if (endDate) add(`${quoteIdentifier(pickColumn(metadata, ['assignment_date'], true))}::date <= $VALUE::date`, normalizeDate(endDate));
  if (shiftId != null) add(`${quoteIdentifier(pickColumn(metadata, ['shift_id'], true))} = $VALUE`, asId(shiftId));
  if (groupId != null) add(`${quoteIdentifier(pickColumn(metadata, ['loom_group_id'], true))} = $VALUE`, asId(groupId));
  if (weaverId != null) add(`${quoteIdentifier(pickColumn(metadata, ['weaver_id'], true))} = $VALUE`, asId(weaverId));
  const safePage = Math.max(Number(page) || 1, 1);
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);
  const result = await rawRows('assignments', columns, where, values, {
    orderBy: `${quoteIdentifier(pickColumn(metadata, ['assignment_date'], true))} DESC, ${quoteIdentifier(pickColumn(metadata, ['id'], true))} DESC`,
    limit: safeLimit,
    offset: (safePage - 1) * safeLimit,
  });
  const groupRows = await getGroups(factoryId);
  const weavers = await getWeavers(factoryId);
  const groupMap = new Map(groupRows.map((row) => [row.id, row]));
  const weaverMap = new Map(weavers.map((row) => [row.id, row]));
  return result.rows.map((row) => ({
    ...row,
    id: asId(row.id), factory_id: asId(row.factory_id), loom_group_id: asId(row.loom_group_id), weaver_id: asId(row.weaver_id), shift_id: asId(row.shift_id),
    is_active: row.is_active !== false,
    loom_group: groupMap.get(asId(row.loom_group_id)) || null,
    weaver: weaverMap.get(asId(row.weaver_id)) || null,
  }));
}

async function validateAssignmentInputs(factoryId, groupId, weaverIds, shiftId, assignmentDate) {
  if (!asId(groupId) || !asId(shiftId) || !normalizeDate(assignmentDate) || !Array.isArray(weaverIds) || !weaverIds.length) {
    throw Object.assign(new Error('group_id, shift_id, assignment_date and at least one weaver_id are required'), { status: 400 });
  }
  const groups = await getGroups(factoryId);
  if (!groups.some((group) => group.id === asId(groupId))) throw Object.assign(new Error('Loom Group not found in this factory'), { status: 404 });
  const weavers = await getWeavers(factoryId);
  const ids = [...new Set(weaverIds.map(asId).filter(Boolean))];
  if (ids.length !== weaverIds.length || ids.some((id) => !weavers.some((weaver) => weaver.id === id))) {
    throw Object.assign(new Error('Every weaver must be an active Weaver in this factory'), { status: 400 });
  }
  const shifts = await getShifts(factoryId);
  if (!shifts.some((shift) => shift.id === asId(shiftId))) throw Object.assign(new Error('Shift not found in this factory'), { status: 404 });
  return ids;
}

function assignedByValue(metadata, user) {
  const column = pickColumn(metadata, ['assigned_by']);
  if (!column) return null;
  const value = user?.id ?? user?._id ?? user?.user_id ?? null;
  const type = metadata.columns.get(column)?.data_type;
  return ['integer', 'bigint', 'smallint'].includes(type) ? asId(value) : value == null ? null : String(value);
}

const parameterExpression = (metadata, field, index) => {
  const dataType = metadata.columns.get(field)?.data_type;
  if (dataType === 'date') return `CAST($${index} AS date)`;
  if (dataType === 'timestamp with time zone') return `CAST($${index} AS timestamptz)`;
  if (dataType === 'timestamp without time zone') return `CAST($${index} AS timestamp)`;
  return `$${index}`;
};

const assignmentIdentityKey = ({ factoryId, groupId, weaverId, assignmentDate, shiftId }) => (
  [factoryId, groupId, weaverId, assignmentDate, shiftId].join('|')
);

function assignmentColumns(metadata) {
  return {
    id: pickColumn(metadata, ['id'], true),
    factoryId: pickColumn(metadata, ['factory_id'], true),
    groupId: pickColumn(metadata, ['loom_group_id'], true),
    weaverId: pickColumn(metadata, ['weaver_id'], true),
    assignmentDate: pickColumn(metadata, ['assignment_date'], true),
    shiftId: pickColumn(metadata, ['shift_id'], true),
    assignedAt: pickColumn(metadata, ['assigned_at']),
    assignedBy: pickColumn(metadata, ['assigned_by']),
    isActive: pickColumn(metadata, ['is_active']),
    createdAt: pickColumn(metadata, ['created_at']),
    updatedAt: pickColumn(metadata, ['updated_at']),
    endedAt: pickColumn(metadata, ['ended_at']),
  };
}

async function createAssignments({ factoryId, groupId, weaverIds, shiftId, assignmentDate, assignedAt, assignedBy, isActive = true, endedAt, user }) {
  const ids = await validateAssignmentInputs(factoryId, groupId, weaverIds, shiftId, assignmentDate);
  const metadata = await getTableMetadata('assignments');
  const columns = assignmentColumns(metadata);
  const parsedAssignedAt = assignedAt == null ? new Date() : new Date(assignedAt);
  if (Number.isNaN(parsedAssignedAt.getTime())) throw Object.assign(new Error('assigned_at must be a valid timestamp'), { status: 400 });
  const active = isActive !== false;
  const parsedEndedAt = active ? null : (endedAt == null ? new Date() : new Date(endedAt));
  if (parsedEndedAt && Number.isNaN(parsedEndedAt.getTime())) throw Object.assign(new Error('ended_at must be a valid timestamp'), { status: 400 });
  const auditUser = assignedBy === undefined ? assignedByValue(metadata, user) : assignedBy;
  const orderedIds = [...ids].sort((left, right) => left - right);
  const rows = await prisma.$transaction(async (tx) => {
    const results = [];
    for (const weaverId of orderedIds) {
      const data = {
        factory_id: factoryId,
        loom_group_id: asId(groupId),
        weaver_id: weaverId,
        assignment_date: assignmentDate,
        shift_id: asId(shiftId),
        assigned_at: parsedAssignedAt,
        assigned_by: auditUser,
        is_active: active,
        ended_at: parsedEndedAt,
        created_at: new Date(),
        updated_at: new Date(),
      };
      const identity = {
        factoryId,
        groupId: data.loom_group_id,
        weaverId: data.weaver_id,
        assignmentDate: data.assignment_date,
        shiftId: data.shift_id,
      };

      // A transaction-scoped advisory lock serializes the check-and-write for
      // this identity even when the table has no unique constraint. Sorting
      // Weaver IDs above also prevents lock-order deadlocks for batch saves.
      await tx.$queryRawUnsafe(
        `WITH assignment_lock AS MATERIALIZED (
           SELECT pg_advisory_xact_lock(hashtext($1)::bigint)
         )
         SELECT 1::integer AS locked FROM assignment_lock`,
        assignmentIdentityKey(identity),
      );

      const existing = await tx.$queryRawUnsafe(
        `SELECT * FROM ${tableName('assignments')}
         WHERE ${quoteIdentifier(columns.factoryId)} = $1
           AND ${quoteIdentifier(columns.groupId)} = $2
           AND ${quoteIdentifier(columns.weaverId)} = $3
           AND ${quoteIdentifier(columns.assignmentDate)} = CAST($4 AS date)
           AND ${quoteIdentifier(columns.shiftId)} = $5
         ORDER BY ${quoteIdentifier(columns.id)} ASC
         LIMIT 1
         FOR UPDATE`,
        factoryId,
        data.loom_group_id,
        data.weaver_id,
        data.assignment_date,
        data.shift_id,
      );

      const existingRow = existing[0];
      const editableData = {
        assigned_at: data.assigned_at,
        assigned_by: data.assigned_by,
        is_active: data.is_active,
        ended_at: data.ended_at,
        updated_at: data.updated_at,
      };

      if (existingRow) {
        const updateFields = Object.keys(editableData).filter((field) => metadata.columns.has(field));
        const updateValues = [factoryId, existingRow[columns.id], ...updateFields.map((field) => editableData[field])];
        const updateSql = `UPDATE ${tableName('assignments')}
          SET ${updateFields.map((field, index) => `${quoteIdentifier(field)} = ${parameterExpression(metadata, field, index + 3)}`).join(', ')}
          WHERE ${quoteIdentifier(columns.factoryId)} = $1 AND ${quoteIdentifier(columns.id)} = $2
          RETURNING *`;
        const updated = await tx.$queryRawUnsafe(updateSql, ...updateValues);
        results.push({ ...updated[0], operation: 'updated' });
        continue;
      }

      const insertFields = Object.keys(data).filter((field) => metadata.columns.has(field));
      const insertValues = insertFields.map((field) => data[field]);
      const insertSql = `INSERT INTO ${tableName('assignments')} (${insertFields.map(quoteIdentifier).join(', ')})
        VALUES (${insertFields.map((field, index) => parameterExpression(metadata, field, index + 1)).join(', ')})
        RETURNING *`;
      const inserted = await tx.$queryRawUnsafe(insertSql, ...insertValues);
      results.push({ ...inserted[0], operation: 'inserted' });
    }
    return results;
  });
  return {
    assignments: rows,
    created: rows.filter((row) => row.operation === 'inserted').length,
    updated: rows.filter((row) => row.operation === 'updated').length,
    count: rows.length,
  };
}

async function updateAssignment({ factoryId, assignmentId, changes, user }) {
  const metadata = await getTableMetadata('assignments');
  const allowed = ['loom_group_id', 'weaver_id', 'assignment_date', 'shift_id', 'is_active', 'ended_at'];
  const data = Object.fromEntries(allowed.filter((key) => changes[key] !== undefined && metadata.columns.has(key)).map((key) => [key, changes[key]]));
  if (data.assignment_date) data.assignment_date = normalizeDate(data.assignment_date);
  if (data.loom_group_id) data.loom_group_id = asId(data.loom_group_id);
  if (data.weaver_id) data.weaver_id = asId(data.weaver_id);
  if (data.shift_id) data.shift_id = asId(data.shift_id);
  if (data.is_active === false && metadata.columns.has('ended_at') && data.ended_at === undefined) data.ended_at = new Date();
  if (metadata.columns.has('updated_at')) data.updated_at = new Date();
  if (!Object.keys(data).length) throw Object.assign(new Error('No assignment fields were supplied'), { status: 400 });
  if (data.loom_group_id || data.weaver_id || data.shift_id || data.assignment_date) {
    const existing = await prisma.$queryRawUnsafe(`SELECT ${['loom_group_id', 'weaver_id', 'assignment_date', 'shift_id'].map((field) => quoteIdentifier(field)).join(', ')} FROM ${tableName('assignments')} WHERE ${quoteIdentifier('factory_id')} = $1 AND ${quoteIdentifier('id')} = $2`, factoryId, asId(assignmentId));
    const current = existing[0];
    if (!current) throw Object.assign(new Error('Assignment not found in this factory'), { status: 404 });
    const mergedDate = data.assignment_date || (current.assignment_date instanceof Date ? current.assignment_date.toISOString().slice(0, 10) : String(current.assignment_date).slice(0, 10));
    await validateAssignmentInputs(factoryId, data.loom_group_id || current.loom_group_id, [data.weaver_id || current.weaver_id], data.shift_id || current.shift_id, mergedDate);
  }
  const fields = Object.keys(data);
  const values = [factoryId, asId(assignmentId), ...fields.map((field) => data[field])];
  const sql = `UPDATE ${tableName('assignments')} SET ${fields.map((field, index) => `${quoteIdentifier(field)} = ${parameterExpression(metadata, field, index + 3)}`).join(', ')} WHERE ${quoteIdentifier('factory_id')} = $1 AND ${quoteIdentifier('id')} = $2 RETURNING *`;
  const result = await prisma.$queryRawUnsafe(sql, ...values);
  if (!result[0]) throw Object.assign(new Error('Assignment not found in this factory'), { status: 404 });
  return result[0];
}

async function endAssignment(factoryId, assignmentId) {
  const metadata = await getTableMetadata('assignments');
  const fields = [];
  if (metadata.columns.has('is_active')) fields.push(`${quoteIdentifier('is_active')} = FALSE`);
  if (metadata.columns.has('ended_at')) fields.push(`${quoteIdentifier('ended_at')} = now()`);
  if (metadata.columns.has('updated_at')) fields.push(`${quoteIdentifier('updated_at')} = now()`);
  if (!fields.length) throw new Error('Assignment table does not expose deactivation columns');
  const rows = await prisma.$queryRawUnsafe(`UPDATE ${tableName('assignments')} SET ${fields.join(', ')} WHERE ${quoteIdentifier('factory_id')} = $1 AND ${quoteIdentifier('id')} = $2 RETURNING *`, factoryId, asId(assignmentId));
  if (!rows[0]) throw Object.assign(new Error('Assignment not found in this factory'), { status: 404 });
  return rows[0];
}

function parseTimestamp(row) {
  for (const value of [row.last_received_at, row.source_updated_at, row.updated_at, row.refreshed_at, row.received_at, row.last_data_at, row.timestamp]) {
    if (!value) continue;
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date;
  }
  if (row.snapshot_date && row.snapshot_time) {
    const date = new Date(`${String(row.snapshot_date).replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3')}T${normalizeTime(row.snapshot_time) || '00:00:00'}`);
    if (!Number.isNaN(date.getTime())) return date;
  }
  return null;
}

function canonicalStatus(value, timestamp, now = Date.now()) {
  if (!timestamp || now - timestamp.getTime() > LIVE_STALE_SECONDS * 1000) return 'stale';
  if (typeof value === 'boolean') return value ? 'running' : 'stopped';
  const status = String(value || '').trim().toLowerCase();
  if (['running', 'run', 'running_status', 'online', 'on', 'working', 'true', '1'].includes(status)) return 'running';
  if (['stopped', 'stop', 'offline', 'off', 'idle', 'false', '0'].includes(status)) return 'stopped';
  return status || 'unknown';
}

async function getLiveMonitoring(factoryId, filters = {}) {
  const metadata = await getTableMetadata('live');
  if (!metadata.exists) throw new Error('Required table is missing: public.raw_data_loom_current');
  const machineColumn = pickColumn(metadata, ['machine_key', 'loom_number', 'machine', 'serial', 'loom_id', 'loom'], true);
  const factoryColumn = pickColumn(metadata, ['factory_id', 'factoryid', 'factory']);
  const statusColumn = pickColumn(metadata, ['status', 'loom_status', 'running_status', 'machine_status', 'state', 'is_running', 'running']);
  const timestampColumn = pickColumn(metadata, ['last_received_at', 'source_updated_at', 'updated_at', 'refreshed_at', 'received_at', 'last_data_at', 'timestamp']);
  const availableColumns = metadata.columns;
  const columns = [
    ...['machine_key', 'loom_number', 'machine', 'serial', 'loom_id', 'loom'].map((name) => selectColumn(metadata, [name], name)),
    ...['factory_id', 'status', 'loom_status', 'running_status', 'machine_status', 'state', 'is_running', 'running', 'source_id', 'snapshot_date', 'snapshot_time', 'logical_date', 'shift_key', 'nr', 'speed', 'rpm', 'efficiency', 'running_efficiency', 'weaver_efficiency', 'runningtime', 'stopstime', 'picks', 'meters', '_length', 'length', 'stops', 'warp', 'warptime', 'warpcmpx', 'filling', 'fillingtime', 'fillingcmpx', 'other', 'othertime', 'othercmpx', 'article', 'last_received_at', 'source_updated_at', 'updated_at', 'refreshed_at', 'received_at', 'last_data_at', 'timestamp'].map((name) => selectColumn(metadata, [name], name)),
  ];
  const where = [];
  const values = [];
  if (factoryColumn && filters.factoryId != null) { values.push(filters.factoryId); where.push(`${quoteIdentifier(factoryColumn)} = $${values.length}`); }
  const result = await rawRows('live', columns, where, values, { orderBy: `${quoteIdentifier(timestampColumn || machineColumn)} DESC` });
  const groups = await getGroups(factoryId);
  const masters = await getMasterLooms(factoryId);
  const masterById = new Map(masters.filter((row) => row.id != null).map((row) => [String(row.id), row]));
  const masterByMachine = new Map(masters.map((row) => [normalizeMachine(row.loom_number || row.machine), row]));
  const groupById = new Map(groups.map((row) => [row.id, row]));
  const groupByMachine = new Map();
  groups.forEach((group) => group.looms.forEach((value) => {
    const master = masterById.get(String(value)) || masterByMachine.get(normalizeMachine(value));
    const machine = normalizeMachine(master?.loom_number || value);
    if (machine) groupByMachine.set(machine, group);
  }));
  masters.forEach((master) => {
    if (master.loom_group) {
      const group = groups.find((item) => item.name === master.loom_group || String(item.id) === String(master.loom_group));
      if (group) groupByMachine.set(normalizeMachine(master.loom_number || master.id), group);
    }
  });
  const liveByMachine = new Map();
  result.rows.forEach((row) => {
    const machine = normalizeMachine(row[machineColumn] || row.machine_key || row.loom_number || row.machine || row.serial || row.loom_id || row.loom);
    if (machine) liveByMachine.set(machine, row);
  });
  const inventory = masters.length ? masters : groups.flatMap((group) => group.looms.map((value) => ({ id: asId(value), loom_number: loomNumber(value), machine: normalizeMachine(value), factory_id: factoryId, loom_group: group.name })));
  const machines = new Map(inventory.map((row) => [normalizeMachine(row.loom_number || row.machine || row.id), row]));
  if (factoryColumn) result.rows.forEach((row) => { const machine = normalizeMachine(row[machineColumn]); if (machine) machines.set(machine, machines.get(machine) || { id: null, loom_number: loomNumber(machine), machine, factory_id: factoryId }); });
  return [...machines.entries()].map(([machine, master]) => {
    const row = liveByMachine.get(machine);
    const group = groupByMachine.get(machine) || (master.loom_group ? groupById.get(asId(master.loom_group)) : null);
    const timestamp = row ? parseTimestamp(row) : null;
    const rawStatus = row ? (statusColumn ? row[statusColumn] : null) : null;
    const status = row ? canonicalStatus(rawStatus, timestamp) : 'unavailable';
    return {
      loom_id: master.id || null,
      loom_number: master.loom_number || loomNumber(machine),
      machine,
      serial: Number(machine) || 0,
      _id: master.id || `m-${machine}`,
      nr: row?.nr || 'Current',
      factory_id: factoryId,
      loom_group: group ? { id: group.id, name: group.name, looms: group.looms } : null,
      status,
      live_data_available: Boolean(row),
      stale: status === 'stale',
      last_received_at: timestamp,
      source: 'raw_data_loom_current',
      speed: toNumber(row?.speed ?? row?.rpm),
      rpm: toNumber(row?.speed ?? row?.rpm),
      efficiency: toNumber(row?.efficiency),
      running_efficiency: toNumber(row?.running_efficiency),
      weaver_efficiency: toNumber(row?.weaver_efficiency),
      runningtime: toNumber(row?.runningtime),
      stopstime: toNumber(row?.stopstime),
      picks: toNumber(row?.picks),
      meters: toNumber(row?.meters ?? row?._length ?? row?.length),
      stops: toNumber(row?.stops),
      warp: toNumber(row?.warp),
      filling: toNumber(row?.filling),
      other: toNumber(row?.other),
      article: row?.article || 'General',
      _length: toNumber(row?.meters ?? row?._length ?? row?.length).toFixed(1),
      weavereff: toNumber(row?.weaver_efficiency ?? row?.efficiency),
      shift: row?.shift_key || null,
      source_id: row?.source_id == null ? null : toNumber(row.source_id),
    };
  }).filter((row) => {
    if (filters.groupId && row.loom_group?.id !== asId(filters.groupId)) return false;
    if (filters.loom && normalizeMachine(filters.loom) !== row.machine && String(filters.loom).toLowerCase() !== String(row.loom_number).toLowerCase()) return false;
    if (filters.status && filters.status !== 'all' && row.status !== String(filters.status).toLowerCase()) return false;
    return true;
  });
}

async function getMonitoringSummary(factoryId, filters = {}) {
  const rows = await getLiveMonitoring(factoryId, filters);
  const byGroup = new Map();
  rows.forEach((row) => {
    const key = row.loom_group?.id || 'unassigned';
    const current = byGroup.get(key) || { group_id: row.loom_group?.id || null, group_name: row.loom_group?.name || 'Unassigned', total_looms: 0, running: 0, stopped: 0, unavailable: 0, stale: 0 };
    current.total_looms += 1;
    if (row.status === 'running') current.running += 1;
    else if (row.status === 'stopped') current.stopped += 1;
    else if (row.status === 'unavailable') current.unavailable += 1;
    else if (row.status === 'stale') current.stale += 1;
    byGroup.set(key, current);
  });
  return { factory_id: factoryId, total_looms: rows.length, running: rows.filter((row) => row.status === 'running').length, stopped: rows.filter((row) => row.status === 'stopped').length, unavailable: rows.filter((row) => row.status === 'unavailable').length, stale: rows.filter((row) => row.status === 'stale').length, groups: [...byGroup.values()], source: 'raw_data_loom_current' };
}

function groupStats(rows, group) {
  const groupRows = rows.filter((row) => row.loom_group?.id === group.id);
  return {
    group_id: group.id, group_name: group.name, assigned_looms: group.looms,
    total_loom_count: groupRows.length, running_loom_count: groupRows.filter((row) => row.status === 'running').length,
    stopped_loom_count: groupRows.filter((row) => row.status === 'stopped').length,
    unavailable_loom_count: groupRows.filter((row) => row.status === 'unavailable').length,
    stale_loom_count: groupRows.filter((row) => row.status === 'stale').length,
    looms: groupRows,
  };
}

async function getWeaverReports(factoryId, { date, shiftId, shiftCode } = {}) {
  const currentShift = await getCurrentShift(factoryId);
  const reportDate = normalizeDate(date) || currentShift.assignment_date;
  const allShifts = String(shiftCode || '').toLowerCase() === 'all';
  let selectedShiftId = asId(shiftId) || null;
  if (!selectedShiftId && !allShifts && shiftCode) {
    const shifts = await getShifts(factoryId);
    selectedShiftId = shifts.find((shift) => shift.shift_code === String(shiftCode).replace(/^shift\s*/i, '').toUpperCase())?.id || null;
  }
  selectedShiftId = selectedShiftId || (allShifts ? null : currentShift.shift?.id);
  const assignments = await getAssignments({ factoryId, date: reportDate, shiftId: selectedShiftId, includeInactive: false, limit: 500 });
  const groups = await getGroups(factoryId);
  const live = await getLiveMonitoring(factoryId);
  const stats = new Map(groups.map((group) => [group.id, groupStats(live, group)]));
  const rows = assignments.map((assignment) => ({
    date: reportDate, shift: assignment.shift_id, weaver: assignment.weaver,
    group: assignment.loom_group, ...stats.get(assignment.loom_group_id),
    allocation_note: 'Loom status and production are reported at Loom Group level. No individual Loom allocation between Weavers is assumed.',
  }));
  return { date: reportDate, shift: currentShift.shift, rows, source: 'tbl_loom_group_weaver_assignment + raw_data_loom_current' };
}

async function getWeaverAssignmentHistoryReport(factoryId, { startDate, endDate, shiftCode } = {}) {
  const selectedShift = shiftCode && String(shiftCode).toLowerCase() !== 'all'
    ? (await getShifts(factoryId)).find((shift) => shift.shift_code === String(shiftCode).replace(/^shift\s*/i, '').toUpperCase())
    : null;
  const assignments = await getAssignments({ factoryId, startDate, endDate, shiftId: selectedShift?.id, includeInactive: true, limit: 500 });
  const groups = await getGroups(factoryId);
  const live = await getLiveMonitoring(factoryId);
  const stats = new Map(groups.map((group) => [group.id, groupStats(live, group)]));
  return {
    rows: assignments.map((assignment) => ({
      date: assignment.assignment_date, shift: assignment.shift_id, weaver: assignment.weaver,
      group: assignment.loom_group, active: assignment.is_active, ended_at: assignment.ended_at,
      ...stats.get(assignment.loom_group_id),
      allocation_note: 'Loom status and production are reported at Loom Group level. No individual Loom allocation between Weavers is assumed.',
    })),
    source: 'tbl_loom_group_weaver_assignment + raw_data_loom_current',
  };
}

module.exports = {
  addDays, assignmentIdentityKey, canonicalStatus, clearMetadataCache, getAssignments, getCurrentShift, getFactoryId, getGroups, getLiveMonitoring, getMonitoringSummary, getShifts, getWeaverReports, getWeaverAssignmentHistoryReport, getWeavers, createAssignments, updateAssignment, endAssignment, normalizeDate, normalizeMachine, jsonSafe,
};
