const test = require('node:test');
const assert = require('node:assert/strict');
const { prisma } = require('../db');
const { getFreshness } = require('../services/simplifiedReadModelService');

test('freshness status is stale when the live table timestamp is old', async (context) => {
  const originalQueryRaw = prisma.$queryRaw;
  const queryResults = [
    [{ last_updated_at: new Date(Date.now() - 24 * 60 * 60 * 1000), row_count: 20 }],
    [{ last_refreshed_at: new Date(), row_count: 400 }],
    [{ last_updated_at: new Date(), row_count: 18 }],
  ];
  context.after(() => {
    prisma.$queryRaw = originalQueryRaw;
  });
  prisma.$queryRaw = async () => queryResults.shift();

  const freshness = await getFreshness();

  assert.equal(freshness.status, 'stale');
  assert.equal(freshness.row_counts.live_data, 20);
  assert.equal(freshness.pending_items, null);
});