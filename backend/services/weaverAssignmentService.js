const { prisma } = require('../db');
const readModels = require('./simplifiedReadModelService');

const FACTORY_TIMEZONE = process.env.FACTORY_TIMEZONE || 'Asia/Kolkata';
const LIVE_STALE_SECONDS = Math.max(Number(process.env.LOOM_LIVE_STALE_SECONDS) || 300, 30);

const asId = (value) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};
const getFactoryId = (user) => asId(user?.factory_id?.id ?? user?.factory_id?._id ?? user?.factory_id);
const normalizeDate = readModels.normalizeDate;
const normalizeMachine = readModels.normalizeMachine;
const jsonSafe = readModels.jsonSafe;
const normalizeShift = readModels.normalizeShift;
const addDays = (date, days) => {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};

const getLocalDateTime = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: FACTORY_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(date).reduce((result, part) => ({ ...result, [part.type]: part.value }), {});
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    seconds: Number(parts.hour) * 3600 + Number(parts.minute) * 60 + Number(parts.second),
  };
};
const seconds = (value) => {
  const match = String(value || '').match(/^(\d{1,2}):(\d{2})/);
  return match ? Number(match[1]) * 3600 + Number(match[2]) * 60 : null;
};

const DEFAULT_SHIFT_TIMINGS = {
  shift_a: { name: 'Shift A', start: '06:00', end: '14:00' },
  shift_b: { name: 'Shift B', start: '14:00', end: '22:00' },
  shift_c: { name: 'Shift C', start: '22:00', end: '06:00' },
};

async function getShifts(factoryId) {
  const settings = await prisma.settings.findUnique({ where: { factory_id: Number(factoryId) } }).catch(() => null);
  const timings = settings?.shift_timings && typeof settings.shift_timings === 'object'
    ? { ...DEFAULT_SHIFT_TIMINGS, ...settings.shift_timings }
    : DEFAULT_SHIFT_TIMINGS;
  return Object.entries(timings).map(([key, timing], index) => ({
    id: index + 1,
    factory_id: Number(factoryId),
    shift_name: timing?.name || key.replace(/[_-]/g, ' '),
    shift_code: key.replace(/^shift[_\s-]*/i, '').toUpperCase(),
    start_time: String(timing?.start || '').slice(0, 5),
    end_time: String(timing?.end || '').slice(0, 5),
    description: timing?.description || null,
  }));
}

async function getCurrentShift(factoryId, at = new Date()) {
  const local = getLocalDateTime(at);
  const shifts = await getShifts(factoryId);
  const shift = shifts.find((item) => {
    const start = seconds(item.start_time); const end = seconds(item.end_time);
    return start != null && end != null && (start < end
      ? local.seconds >= start && local.seconds < end
      : local.seconds >= start || local.seconds < end);
  }) || null;
  const start = shift ? seconds(shift.start_time) : null;
  const end = shift ? seconds(shift.end_time) : null;
  const overnight = start != null && end != null && start > end;
  return {
    shift,
    local_date: local.date,
    assignment_date: overnight && local.seconds < end ? addDays(local.date, -1) : local.date,
    timezone: FACTORY_TIMEZONE,
  };
}

async function getGroups(factoryId) {
  const [rows, looms] = await Promise.all([
    prisma.loom_groups.findMany({ where: { factory_id: Number(factoryId) }, orderBy: { id: 'asc' } }),
    prisma.looms.findMany({ where: { factory_id: Number(factoryId) }, select: { id: true, loom_number: true, loom_group: true } }),
  ]);
  return rows.map((row) => {
    const loomIds = Array.isArray(row.looms) ? row.looms.map(Number).filter(Number.isInteger) : [];
    const machineKeys = looms
      .filter((loom) => (loomIds.length ? loomIds.includes(Number(loom.id)) : loom.loom_group === row.name))
      .map((loom) => normalizeMachine(loom.loom_number))
      .filter(Boolean);
    return { ...jsonSafe(row), id: Number(row.id), factory_id: Number(row.factory_id), machine_keys: [...new Set(machineKeys)] };
  });
}

async function getWeavers(factoryId) {
  const rows = await prisma.employees.findMany({ where: { factory_id: Number(factoryId), is_active: true, type: { in: ['weaver', 'Weaver'] } }, orderBy: { name: 'asc' } });
  return rows.map((row) => ({ ...jsonSafe(row), id: Number(row.id), factory_id: Number(row.factory_id) }));
}

function parseTimestamp(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function canonicalStatus(value, timestamp, now = Date.now()) {
  if (!timestamp || now - timestamp.getTime() > LIVE_STALE_SECONDS * 1000) return 'stale';
  if (typeof value === 'boolean') return value ? 'running' : 'stopped';
  const normalized = String(value || '').toLowerCase();
  if (['running', 'run', 'online', 'on', 'working', 'true', '1'].includes(normalized)) return 'running';
  if (['stopped', 'stop', 'offline', 'off', 'idle', 'false', '0'].includes(normalized)) return 'stopped';
  return normalized || 'unknown';
}

async function getLiveMonitoring(factoryId, filters = {}) {
  let rows = await readModels.getLiveRows({ machine: filters.loom, shift: filters.shift, weaverId: filters.weaverId });
  const [masters, groups] = await Promise.all([
    prisma.looms.findMany({ where: { factory_id: Number(factoryId) }, select: { id: true, loom_number: true, loom_group: true } }),
    getGroups(factoryId),
  ]);
  const allowed = new Set(masters.map((row) => normalizeMachine(row.loom_number)));
  if (masters.length) rows = rows.filter((row) => allowed.has(row.machine));
  const groupByMachine = new Map();
  masters.forEach((master) => {
    const group = groups.find((item) => item.name === master.loom_group || String(item.id) === String(master.loom_group));
    if (group) groupByMachine.set(normalizeMachine(master.loom_number), group);
  });
  return rows.map((row) => {
    const group = groupByMachine.get(row.machine);
    const timestamp = parseTimestamp(row.updated_at || row.snapshot_time);
    const status = canonicalStatus(row.status, timestamp);
    return {
      ...row,
      _id: `m-${row.machine}`,
      loom_id: masters.find((item) => normalizeMachine(item.loom_number) === row.machine)?.id || null,
      factory_id: factoryId,
      loom_group: group ? { id: group.id, name: group.name, looms: group.looms } : null,
      status,
      live_data_available: true,
      stale: status === 'stale',
      last_received_at: timestamp,
      source: 'public.live_data',
    };
  }).filter((row) => (
    (!filters.groupId || row.loom_group?.id === asId(filters.groupId))
    && (!filters.status || filters.status === 'all' || row.status === String(filters.status).toLowerCase())
  ));
}

async function getMonitoringSummary(factoryId, filters = {}) {
  const rows = await getLiveMonitoring(factoryId, filters);
  const groups = new Map();
  rows.forEach((row) => {
    const key = row.loom_group?.id || 'unassigned';
    const item = groups.get(key) || { group_id: row.loom_group?.id || null, group_name: row.loom_group?.name || 'Unassigned', total_looms: 0, running: 0, stopped: 0, unavailable: 0, stale: 0 };
    item.total_looms += 1;
    if (row.status === 'running') item.running += 1;
    else if (row.status === 'stopped') item.stopped += 1;
    else if (row.status === 'stale') item.stale += 1;
    groups.set(key, item);
  });
  return { factory_id: factoryId, total_looms: rows.length, running: rows.filter((row) => row.status === 'running').length, stopped: rows.filter((row) => row.status === 'stopped').length, unavailable: 0, stale: rows.filter((row) => row.status === 'stale').length, groups: [...groups.values()], source: 'public.live_data' };
}

async function getAssignments({ factoryId, machineKey, shiftKey, weaverId, date, startDate, endDate, includeInactive = false, page, limit } = {}) {
  let normalizedShift = normalizeShift(shiftKey);
  if (!normalizedShift && shiftKey != null && factoryId != null) {
    normalizedShift = (await getShifts(factoryId)).find((shift) => Number(shift.id) === Number(shiftKey))?.shift_code || null;
  }
  const rows = await readModels.getAssignments({ machineKey, shiftKey: normalizedShift, weaverId, date, startDate, endDate, includeInactive, page, limit });
  return rows.map((row) => ({
    ...jsonSafe(row),
    assignment_date: row.effective_from,
    shift_id: row.shift_key,
    machine: row.machine_key,
    weaver: null,
  }));
}

const assignmentIdentityKey = (identity) => {
  // Keep the legacy helper contract for callers that still use group-based
  // assignment identities, while new writes lock machine/shift identities.
  if (identity.groupId !== undefined || identity.factoryId !== undefined) {
    return [identity.factoryId, identity.groupId, identity.weaverId, identity.assignmentDate, identity.shiftId].join('|');
  }
  return [identity.machineKey, identity.shiftKey, identity.weaverId, identity.effectiveFrom].join('|');
};

async function createAssignments({ factoryId, groupId, machineKeys = [], weaverIds, shiftId, shiftKey, assignmentDate, assignedBy, isActive = true, endedAt, user }) {
  let normalizedShift = normalizeShift(shiftKey) || normalizeShift(shiftId);
  if (!normalizedShift && shiftId != null) {
    normalizedShift = (await getShifts(factoryId)).find((shift) => Number(shift.id) === Number(shiftId))?.shift_code || null;
  }
  const effectiveFrom = normalizeDate(assignmentDate);
  const ids = [...new Set((Array.isArray(weaverIds) ? weaverIds : [weaverIds]).map(asId).filter(Boolean))];
  if (!normalizedShift || !effectiveFrom || !ids.length) throw Object.assign(new Error('machine_key(s), shift_key and at least one weaver_id are required'), { status: 400 });
  const weavers = await getWeavers(factoryId);
  if (ids.some((id) => !weavers.some((weaver) => weaver.id === id))) throw Object.assign(new Error('Every weaver must be an active Weaver in this factory'), { status: 400 });

  let machines = machineKeys.map(normalizeMachine).filter(Boolean);
  if (!machines.length && groupId != null) {
    const group = await prisma.loom_groups.findFirst({ where: { id: Number(groupId), factory_id: Number(factoryId) } });
    if (!group) throw Object.assign(new Error('Loom Group not found in this factory'), { status: 404 });
    const loomIds = Array.isArray(group.looms) ? group.looms.map(Number).filter(Number.isInteger) : [];
    const looms = await prisma.looms.findMany({ where: { factory_id: Number(factoryId), ...(loomIds.length ? { id: { in: loomIds } } : { loom_group: group.name }) }, select: { loom_number: true } });
    machines = looms.map((loom) => normalizeMachine(loom.loom_number)).filter(Boolean);
  }
  if (!machines.length) throw Object.assign(new Error('At least one machine_key or a loom group with machines is required'), { status: 400 });

  const effectiveAt = new Date(`${effectiveFrom}T00:00:00.000Z`);
  const effectiveTo = isActive === false ? (endedAt ? new Date(endedAt) : new Date()) : null;
  const auditUser = asId(assignedBy ?? user?.id ?? user?._id);
  const pairs = [];
  for (const machine of [...new Set(machines)].sort()) {
    for (const weaver of [...ids].sort((a, b) => a - b)) {
      pairs.push({
        machine,
        weaver,
        identity: assignmentIdentityKey({ machineKey: machine, shiftKey: normalizedShift, weaverId: weaver, effectiveFrom }),
      });
    }
  }
  const transactionOptions = {
    maxWait: Math.max(Number(process.env.WEAVER_ASSIGNMENT_TX_MAX_WAIT_MS) || 15000, 1000),
    timeout: Math.max(Number(process.env.WEAVER_ASSIGNMENT_TX_TIMEOUT_MS) || 30000, 1000),
  };
  const saveInTransaction = () => prisma.$transaction(async (tx) => {
    const lockRows = pairs.map((_, index) => `($${index + 1}::text)`).join(', ');
    await tx.$queryRawUnsafe(
      `WITH lock_keys AS MATERIALIZED (
         SELECT DISTINCT hashtext(identity)::bigint AS lock_key
         FROM (VALUES ${lockRows}) AS identities(identity)
       ),
       assignment_locks AS MATERIALIZED (
         SELECT pg_advisory_xact_lock(lock_key) AS locked
         FROM (SELECT lock_key FROM lock_keys ORDER BY lock_key) ordered_locks
       )
       SELECT 1::integer AS locked FROM assignment_locks LIMIT 1`,
      ...pairs.map((pair) => pair.identity),
    );

    const machinePlaceholders = pairs.map((_, index) => `$${index + 1}`).join(', ');
    const shiftParameter = pairs.length + 1;
    const weaverPlaceholders = pairs.map((_, index) => `$${shiftParameter + index + 1}`).join(', ');
    const dateParameter = shiftParameter + pairs.length + 1;
    const existing = await tx.$queryRawUnsafe(
      `SELECT id, machine_key, weaver_id
         FROM public.weaver_assignments
        WHERE machine_key IN (${machinePlaceholders})
          AND shift_key = $${shiftParameter}
          AND weaver_id IN (${weaverPlaceholders})
          AND (effective_from AT TIME ZONE 'UTC')::date = $${dateParameter}::date
        FOR UPDATE`,
      ...pairs.map((pair) => pair.machine), normalizedShift,
      ...pairs.map((pair) => pair.weaver), effectiveFrom,
    );
    const existingIds = existing.map((row) => row.id);
    const existingKeys = new Set(existing.map((row) => `${row.machine_key}|${Number(row.weaver_id)}`));
    const missing = pairs.filter((pair) => !existingKeys.has(`${pair.machine}|${pair.weaver}`));
    const result = [];
    if (existingIds.length) {
      const idPlaceholders = existingIds.map((_, index) => `$${index + 4}::bigint`).join(', ');
      const updated = await tx.$queryRawUnsafe(
        `UPDATE public.weaver_assignments
            SET effective_to = $1::timestamptz, is_active = $2, assigned_by = $3::integer, updated_at = now()
          WHERE id IN (${idPlaceholders})
        RETURNING *`,
        effectiveTo, isActive !== false, auditUser, ...existingIds,
      );
      result.push(...updated);
    }
    if (missing.length) {
      const insertValues = [];
      const insertRows = missing.map((pair) => {
        const firstParameter = insertValues.length + 1;
        insertValues.push(
          pair.machine, normalizedShift, pair.weaver, effectiveAt, effectiveTo,
          isActive !== false, auditUser,
        );
        return `($${firstParameter}::text, $${firstParameter + 1}::text, $${firstParameter + 2}::integer, $${firstParameter + 3}::timestamptz, $${firstParameter + 4}::timestamptz, $${firstParameter + 5}::boolean, $${firstParameter + 6}::integer)`;
      }).join(', ');
      const inserted = await tx.$queryRawUnsafe(
        `INSERT INTO public.weaver_assignments (machine_key, shift_key, weaver_id, effective_from, effective_to, is_active, assigned_by)
         VALUES ${insertRows}
         RETURNING *`,
        ...insertValues,
      );
      result.push(...inserted);
    }
    return result;
  }, transactionOptions);

  let saved;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      saved = await saveInTransaction();
      break;
    } catch (error) {
      const transactionClosed = error?.code === 'P2028' || /transaction (not found|already closed)/i.test(error?.message || '');
      if (!transactionClosed || attempt === 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
    }
  }
  return { assignments: jsonSafe(saved), created: saved.length };
}

async function updateAssignment({ factoryId, assignmentId, changes, user }) {
  const id = String(assignmentId);
  if (!/^\d+$/.test(id)) throw Object.assign(new Error('Assignment not found'), { status: 404 });
  const fields = []; const values = [];
  const add = (name, value, cast = '') => { values.push(value); fields.push(`${name} = $${values.length}${cast}`); };
  if (changes.machine_key !== undefined) add('machine_key', normalizeMachine(changes.machine_key));
  if (changes.shift_key !== undefined || changes.shift_id !== undefined) add('shift_key', normalizeShift(changes.shift_key ?? changes.shift_id));
  if (changes.weaver_id !== undefined) add('weaver_id', asId(changes.weaver_id), '::integer');
  if (changes.effective_from !== undefined) add('effective_from', changes.effective_from, '::timestamptz');
  if (changes.effective_to !== undefined) add('effective_to', changes.effective_to || null, '::timestamptz');
  if (changes.is_active !== undefined) add('is_active', Boolean(changes.is_active));
  if (!fields.length) throw Object.assign(new Error('No supported assignment fields'), { status: 400 });
  add('assigned_by', asId(user?.id ?? user?._id), '::integer');
  fields.push('updated_at = now()');
  const rows = await prisma.$queryRawUnsafe(`UPDATE public.weaver_assignments SET ${fields.join(', ')} WHERE id = $${values.length + 1}::bigint RETURNING *`, ...values, id);
  if (!rows[0]) throw Object.assign(new Error('Assignment not found'), { status: 404 });
  return jsonSafe(rows[0]);
}

async function endAssignment(_factoryId, assignmentId) {
  const id = String(assignmentId);
  if (!/^\d+$/.test(id)) throw Object.assign(new Error('Assignment not found'), { status: 404 });
  const rows = await prisma.$queryRawUnsafe(`UPDATE public.weaver_assignments SET is_active = FALSE, effective_to = now(), updated_at = now() WHERE id = $1::bigint RETURNING *`, id);
  if (!rows[0]) throw Object.assign(new Error('Assignment not found'), { status: 404 });
  return jsonSafe(rows[0]);
}

async function getWeaverReports(factoryId, { date, shiftId, shiftCode } = {}) {
  const current = await getCurrentShift(factoryId);
  const rows = await getAssignments({ factoryId, date: normalizeDate(date) || current.assignment_date, shiftKey: shiftCode || shiftId, includeInactive: false, limit: 500 });
  const live = await getLiveMonitoring(factoryId);
  const byMachine = new Map(live.map((row) => [row.machine, row]));
  return { date: normalizeDate(date) || current.assignment_date, shift: current.shift, rows: rows.map((assignment) => ({ ...assignment, live: byMachine.get(assignment.machine_key) || null })), source: 'public.weaver_assignments + public.live_data' };
}

async function getWeaverAssignmentHistoryReport(factoryId, { startDate, endDate, shiftCode } = {}) {
  const rows = await getAssignments({ factoryId, startDate, endDate, shiftKey: shiftCode, includeInactive: true, limit: 500 });
  return { rows, source: 'public.weaver_assignments' };
}

module.exports = {
  addDays, assignmentIdentityKey, canonicalStatus, clearMetadataCache: () => {}, getAssignments,
  getCurrentShift, getFactoryId, getGroups, getLiveMonitoring, getMonitoringSummary, getShifts,
  getWeaverReports, getWeaverAssignmentHistoryReport, getWeavers, createAssignments, updateAssignment,
  endAssignment, normalizeDate, normalizeMachine, jsonSafe,
};
