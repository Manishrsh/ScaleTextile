const test = require('node:test');
const assert = require('node:assert/strict');
const { buildGroupPerformance } = require('../services/groupPerformanceService');

test('group performance joins real configured memberships and retains empty database groups', () => {
  const result = buildGroupPerformance({
    configuredGroups: [
      { id: 7, name: 'North Shed', looms: [101] },
      { id: 8, name: 'South Shed', looms: [] },
    ],
    looms: [
      { id: 101, loom_number: 'L-01', assigned_weaver_id: { name: 'Asha' } },
      { id: 102, loom_number: 'L-02' },
    ],
    performanceRows: [
      { machine: '01', loom_number: 'L-01', efficiency: 82.4, stops: 3, meters: 125.6 },
      { machine: '02', loom_number: 'L-02', efficiency: 99, stops: 0, meters: 500 },
    ],
  });

  assert.deepEqual(result.groups, [
    { id: 7, name: 'North Shed', avgEfficiency: 82.4, totalStops: 3, fabricLength: 125.6, machineCount: 1 },
    { id: 8, name: 'South Shed', avgEfficiency: 0, totalStops: 0, fabricLength: 0, machineCount: 0 },
  ]);
  assert.deepEqual(result.machines, [{
    groupId: 7,
    group: 'North Shed',
    machine: 'L-01',
    weaver: 'Asha',
    efficiency: 82.4,
    stops: 3,
    fabric: 125.6,
  }]);
});

test('group performance does not invent a group for an unassigned loom', () => {
  const result = buildGroupPerformance({
    configuredGroups: [],
    looms: [{ id: 101, loom_number: 'L-01' }],
    performanceRows: [{ machine: '01', loom_number: 'L-01', efficiency: 70, stops: 2, meters: 10 }],
  });

  assert.deepEqual(result, { groups: [], machines: [] });
});