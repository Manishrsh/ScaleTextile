const round = (value, digits = 1) => {
  const factor = 10 ** digits;
  return Math.round((Number(value) || 0) * factor) / factor;
};

const loomKeys = (value) => {
  const raw = String(value || '').trim();
  if (!raw) return [];
  const digits = raw.replace(/\D/g, '');
  return [...new Set([raw, raw.toUpperCase(), digits, digits ? digits.padStart(2, '0') : ''].filter(Boolean))];
};

const getRecordId = (record) => record?.id ?? record?._id;

function buildGroupPerformance({ configuredGroups, looms, performanceRows }) {
  const groups = configuredGroups.map((group) => ({
    id: Number(getRecordId(group)),
    name: group.name,
    totalEfficiency: 0,
    machineCount: 0,
    totalStops: 0,
    fabricLength: 0,
  }));
  const groupById = new Map(groups.map((group) => [String(group.id), group]));
  const groupByName = new Map(groups.map((group) => [String(group.name).toLowerCase(), group]));
  const loomByKey = new Map();
  const groupByLoomId = new Map();

  looms.forEach((loom) => {
    const loomId = getRecordId(loom);
    loomKeys(loom.loom_number).forEach((key) => loomByKey.set(key, loom));
  });

  configuredGroups.forEach((configuredGroup) => {
    const group = groupById.get(String(Number(getRecordId(configuredGroup))));
    (Array.isArray(configuredGroup.looms) ? configuredGroup.looms : []).forEach((loomId) => {
      groupByLoomId.set(String(loomId), group);
    });
  });

  const machines = [];
  performanceRows.forEach((row) => {
    const loom = loomKeys(row.loom_number || row.machine)
      .map((key) => loomByKey.get(key))
      .find(Boolean);
    if (!loom) return;

    const loomId = getRecordId(loom);
    const group = groupByLoomId.get(String(loomId))
      || groupByName.get(String(loom.loom_group || '').toLowerCase());
    if (!group) return;

    const efficiency = Number(row.efficiency) || 0;
    const stops = Number(row.stops) || 0;
    const fabric = round(row.meters, 1);
    machines.push({
      groupId: group.id,
      group: group.name,
      machine: row.loom_number || row.machine,
      weaver: row.weaver || loom.assigned_weaver_id?.name || 'Unassigned',
      efficiency,
      stops,
      fabric,
    });
    group.totalEfficiency += efficiency;
    group.machineCount += 1;
    group.totalStops += stops;
    group.fabricLength += fabric;
  });

  return {
    groups: groups.map((group) => ({
      id: group.id,
      name: group.name,
      avgEfficiency: group.machineCount ? round(group.totalEfficiency / group.machineCount) : 0,
      totalStops: group.totalStops,
      fabricLength: round(group.fabricLength),
      machineCount: group.machineCount,
    })),
    machines,
  };
}

module.exports = { buildGroupPerformance };