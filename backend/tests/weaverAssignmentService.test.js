const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { assignmentIdentityKey, canonicalStatus, getFactoryId, jsonSafe, normalizeMachine } = require('../services/weaverAssignmentService');

test('live status never treats missing data as running', () => {
  assert.equal(canonicalStatus(null, null), 'stale');
});

test('live status normalizes operational running and stopped values', () => {
  const fresh = new Date();
  assert.equal(canonicalStatus('RUN', fresh), 'running');
  assert.equal(canonicalStatus('offline', fresh), 'stopped');
  assert.equal(canonicalStatus(true, fresh), 'running');
  assert.equal(canonicalStatus(false, fresh), 'stopped');
});

test('factory scope is resolved from Prisma-shaped and legacy-shaped users', () => {
  assert.equal(getFactoryId({ factory_id: { id: 7 } }), 7);
  assert.equal(getFactoryId({ factory_id: { _id: 8 } }), 8);
  assert.equal(getFactoryId({ factory_id: 9 }), 9);
  assert.equal(getFactoryId({ factory_id: 'not-a-number' }), null);
});

test('loom identifiers normalize to the machine key used by live data', () => {
  assert.equal(normalizeMachine('L-7'), '07');
  assert.equal(normalizeMachine('L-001'), '01');
  assert.equal(normalizeMachine('L-01'), normalizeMachine('L-001'));
  assert.equal(normalizeMachine('007'), '07');
  assert.equal(normalizeMachine('loom-a'), 'LOOM-A');
});

test('API JSON serialization preserves BIGINT values without throwing', () => {
  assert.deepEqual(jsonSafe({ id: 1234567890123456789n }), { id: '1234567890123456789' });
});

test('assignment identity lock is stable for the same assignment and scoped by factory', () => {
  const identity = { factoryId: 1, groupId: 2, weaverId: 13, assignmentDate: '2026-12-20', shiftId: 1 };
  assert.equal(assignmentIdentityKey(identity), '1|2|13|2026-12-20|1');
  assert.notEqual(
    assignmentIdentityKey(identity),
    assignmentIdentityKey({ ...identity, factoryId: 2 }),
  );
});

test('assignment persistence uses explicit transaction writes', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'services', 'weaverAssignmentService.js'), 'utf8');
  assert.doesNotMatch(source, new RegExp(['ON', 'CONFLICT'].join('\\s+'), 'i'));
  assert.match(source, /pg_advisory_xact_lock/);
  assert.match(source, /FROM \(SELECT lock_key FROM lock_keys ORDER BY lock_key\)/);
  assert.match(source, /FOR UPDATE/);
  assert.match(source, /INSERT INTO/);
  assert.match(source, /UPDATE/);
  assert.match(source, /VALUES \$\{insertRows\}/);
  assert.doesNotMatch(source, /::(?:text|integer|bigint|timestamptz|boolean)\[\]/);
});

test('open-ended assignments are limited to their effective date in date queries and reports', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'services', 'simplifiedReadModelService.js'), 'utf8');
  assert.match(source, /COALESCE\(effective_to, effective_from\) AT TIME ZONE 'UTC'\)\:\:date >= \$\{selectedDate\}\:\:date/);
  assert.match(source, /effective_to: row\.effective_to \|\| row\.effective_from/);
});
