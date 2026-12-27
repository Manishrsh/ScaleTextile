const test = require('node:test');
const assert = require('node:assert/strict');
const { prisma } = require('../db');
const { getOrderData, getLongStopsData, getParsedShifts, getLatestLiveShifts } = require('../services/rawDataService');

test('getLatestLiveShifts maps the latest ingested shift payload for live dashboard fallback', async (context) => {
  const originalFindFirst = prisma.raw_data.findFirst;
  let query;
  context.after(() => {
    prisma.raw_data.findFirst = originalFindFirst;
  });

  prisma.raw_data.findFirst = async (args) => {
    query = args;
    return {
      id: 8640,
      date: '20261226',
      time: '103000',
      shifts: [{
        machine: '03',
        serial: '3',
        date: '2026-12-26',
        time: '10:30:00',
        shift: 'A',
        efficiency: '75.5',
        speed: 850,
        picks: 10000,
        _length: '12.3',
        article: 'Cotton%20Poplin',
      }],
    };
  };

  const result = await getLatestLiveShifts();

  assert.deepEqual(query, {
    orderBy: { id: 'desc' },
    select: { id: true, date: true, time: true, shifts: true },
  });
  assert.equal(result.length, 1);
  assert.equal(result[0].loom_number, 'L-03');
  assert.equal(result[0].efficiency, 75.5);
  assert.equal(result[0].meters, 12.3);
  assert.equal(result[0].article, 'Cotton Poplin');
  assert.equal(result[0].status, 'running');
});

test('getOrderData reads only the latest order_data field and normalizes it', async (context) => {
  const originalFindFirst = prisma.raw_data.findFirst;
  context.after(() => {
    prisma.raw_data.findFirst = originalFindFirst;
  });

  prisma.raw_data.findFirst = async (args) => {
    assert.deepEqual(args.select, { id: true, order_data: true });
    return {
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
    };
  };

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

test('getLongStopsData falls back to the projected raw-data query when the summary is unavailable', async (context) => {
  const originalFindMany = prisma.raw_data.findMany;
  const originalQueryRaw = prisma.$queryRaw;
  let query;
  context.after(() => {
    prisma.raw_data.findMany = originalFindMany;
    prisma.$queryRaw = originalQueryRaw;
  });

  prisma.$queryRaw = async () => {
    throw new Error('summary unavailable');
  };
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

test('getLongStopsData maps summarized event payloads into the existing response shape', async (context) => {
  const originalQueryRaw = prisma.$queryRaw;
  context.after(() => {
    prisma.$queryRaw = originalQueryRaw;
  });

  prisma.$queryRaw = async () => [{
    id: 12,
    date: '20261218',
    time: '10:00:00',
    long_stops: [{ serial: 2, duration: 21, reason: 'Warp Break', shift: 'A', start_time: '09:00' }],
  }];

  const result = await getLongStopsData({ date: '2026-12-18', shift: 'all' });

  assert.deepEqual(result, [{
    _id: 'ls-2-0',
    serial: 2,
    machine: '02',
    loom_number: 'L-02',
    date: '2026-12-18',
    shift: 'A',
    start_time: '09:00',
    end_time: '',
    duration_minutes: 21,
    reason: 'Warp Break',
  }]);
});

test('getParsedShifts projects only the latest live shift payload', async (context) => {
  const originalFindMany = prisma.raw_data.findMany;
  let query;
  context.after(() => {
    prisma.raw_data.findMany = originalFindMany;
  });

  prisma.raw_data.findMany = async (args) => {
    query = args;
    return [{
      id: 8640,
      date: '20260326',
      time: '235500',
      shifts: [{
        machine: '03',
        serial: '3',
        date: '2026-03-26',
        time: '23:55:00',
        shift: 'C',
        efficiency: '75.5',
        speed: 850,
        picks: 10000,
      }],
    }];
  };

  const result = await getParsedShifts({
    shift_timings: {
      shift_a: { name: 'Shift A', start: '06:00', end: '14:00' },
      shift_b: { name: 'Shift B', start: '14:00', end: '22:00' },
      shift_c: { name: 'Shift C', start: '22:00', end: '06:00' },
    },
  });

  assert.deepEqual(query.select, { id: true, date: true, time: true, shifts: true });
  assert.equal(query.take, 1);
  assert.equal(result.length, 1);
  assert.equal(result[0].machine, '03');
});

test('getParsedShifts can read historical rows from the scheduled summary', async (context) => {
  const originalQueryRaw = prisma.$queryRaw;
  context.after(() => {
    prisma.$queryRaw = originalQueryRaw;
  });

  prisma.$queryRaw = async () => [{
    id: 8640,
    date: '20260326',
    time: '235500',
    shifts: [{
      machine: '03',
      serial: '3',
      date: '2026-03-26',
      time: '23:55:00',
      shift: 'C',
      efficiency: '75.5',
      speed: 850,
      runningtime: 3600,
      stopstime: 1200,
      picks: 10000,
      _length: '12.3',
      warp: 2,
      filling: 3,
      other: 1,
      stops: 6,
      article: 'Cotton%20Poplin',
      nr: 'Current',
    }],
  }];

  const result = await getParsedShifts({
    start_date: '2026-03-26',
    end_date: '2026-03-26',
    use_shift_summary: true,
    deduplicate: false,
    shift_timings: {
      shift_a: { name: 'Shift A', start: '06:00', end: '14:00' },
      shift_b: { name: 'Shift B', start: '14:00', end: '22:00' },
      shift_c: { name: 'Shift C', start: '22:00', end: '06:00' },
    },
  });

  assert.equal(result.length, 1);
  assert.equal(result[0].machine, '03');
  assert.equal(result[0].shift, 'C');
  assert.equal(result[0].picks, 10000);
  assert.equal(result[0].meters, 12.3);
  assert.equal(result[0].article, 'Cotton Poplin');
});
