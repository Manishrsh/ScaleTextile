const test = require('node:test');
const assert = require('node:assert/strict');
const RawData = require('../models/RawData.model');
const { getOrderData } = require('../services/rawDataService');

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
