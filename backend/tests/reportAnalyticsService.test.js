const test = require('node:test');
const assert = require('node:assert/strict');
const { prisma } = require('../db');
const reportAnalyticsService = require('../services/reportAnalyticsService');

test('dashboard power summary aggregates actual power log rows', async (context) => {
  const originalQueryRaw = prisma.$queryRaw;
  context.after(() => {
    prisma.$queryRaw = originalQueryRaw;
  });
  prisma.$queryRaw = async () => ([
    { date: '2026-12-25', total_kwh: '12.5', loom_kwh: '8.5', compressor_kwh: '4' },
    { date: '2026-12-26', total_kwh: '7.5', loom_kwh: '5.5', compressor_kwh: '2' },
  ]);

  assert.deepEqual(await reportAnalyticsService.getDashboardPowerSummary(4), {
    powerData: [
      { date: '2026-12-25', kWh: 12.5 },
      { date: '2026-12-26', kWh: 7.5 },
    ],
    totalFactorykWh: 20,
    loomkWh: 14,
    compressorkWh: 6,
  });
});

test('hourly efficiency rows preserve actual database hours and averages', async (context) => {
  const originalQueryRaw = prisma.$queryRaw;
  context.after(() => {
    prisma.$queryRaw = originalQueryRaw;
  });
  prisma.$queryRaw = async () => ([
    { hour: 6, efficiency: '72.25' },
    { hour: 14, efficiency: '81.5' },
  ]);

  assert.deepEqual(await reportAnalyticsService.getHourlyEfficiencyRows(4, '2026-12-26'), [
    { hour: '06:00', efficiency: 72.25 },
    { hour: '14:00', efficiency: 81.5 },
  ]);
});