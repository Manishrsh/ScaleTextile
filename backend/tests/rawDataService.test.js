const test = require('node:test');
const assert = require('node:assert/strict');
const RawData = require('../models/RawData.model');
const { prisma } = require('../db');
const { getOrderData, getLongStopsData } = require('../services/rawDataService');

test('getOrderData reads and normalizes the persisted order_data field', async (context) => {
  const originalFindOne = RawData.findOne;
  context.after(() => {
    RawData.findOne = originalFindOne;
  });

  RawData.findOne = async () => ({
    order_data: [
      {
        machine: '07',
        serial: '7',
        article: 'Cotton%20Poplin',
        setclothlength: '900',
        actualclothlength: '325.5',
        setorderlength: '1200',
        actualorderlength: '480',
      },
    ],
  });

  assert.deepEqual(await getOrderData(), [
    {
      machine: '07',
      serial: 7,
      article: 'Cotton Poplin',
      setclothlength: 900,
      actualclothlength: 325.5,
      setorderlength: 1200,
      actualorderlength: 480,
      units: 'Meters',
      stopmode: null,
    },
  ]);
});

test('getLongStopsData uses a projected indexed date query', async (context) => {
  const originalFindMany = prisma.raw_data.findMany;
  let query;
  context.after(() => {
    prisma.raw_data.findMany = originalFindMany;
  });

  prisma.raw_data.findMany = async (args) => {
    query = args;
    return [{
      id: 12,
      date: '2026-12-18',
      time: '10:00:00',
      long_stops: [{ serial: 2, duration: 21, reason: 'Warp Break' }],
    }];
  };

  const result = await getLongStopsData({ date: '2026-12-18', shift: 'all' });

  assert.equal(result.length, 1);
  assert.equal(result[0].loom_number, 'L-02');
  assert.deepEqual(query.where, { date: { in: ['2026-12-18', '20261218'] } });
  assert.deepEqual(query.select, { id: true, date: true, time: true, long_stops: true });
  assert.equal(query.take, 50);
});
