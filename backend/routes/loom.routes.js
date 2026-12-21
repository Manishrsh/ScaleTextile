const express = require('express');
const router = express.Router();
const { authenticateUser, checkRole } = require('../middleware/auth.middleware');
const Loom = require('../models/Loom.model');
const LoomGroup = require('../models/LoomGroup.model');
const operationalReadModelService = require('../services/operationalReadModelService');
const reportAnalyticsService = require('../services/reportAnalyticsService');
const loomMonitoringRoutes = require('./loom-monitoring.routes');
const { getLiveMonitoring } = require('../services/weaverAssignmentService');

const getFactoryId = (user) => user?.factory_id?.id ?? user?.factory_id?._id ?? user?.factory_id ?? null;
const findScopedLoom = async (id, factoryId) => {
  if (factoryId == null || typeof id !== 'string' || !id.trim()) return null;
  const value = id.trim();
  if (/^\d+$/.test(value)) {
    const byId = await Loom.findOne({ _id: Number(value), factory_id: factoryId });
    if (byId) return byId;
  }
  const loomNumber = value.startsWith('L-') ? value : `L-${value}`;
  return Loom.findOne({ loom_number: loomNumber, factory_id: factoryId });
};

const normalizeDate = (value) => {
  const compact = String(value || '').replace(/-/g, '');
  return compact.length === 8
    ? compact.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3')
    : String(value || '');
};

const isToday = (value) => normalizeDate(value) === new Date().toISOString().slice(0, 10);

const getLiveLooms = async (factoryId) => {
  return getLiveMonitoring(factoryId);
};

const machineKey = (row) => String(row?.machine || row?.loom_number || '')
  .replace(/^L-/i, '')
  .replace(/^0+/, '')
  .padStart(2, '0');

const dedupeLoomShifts = (rows = []) => {
  const latest = new Map();
  for (const row of rows) {
    const key = [
      normalizeDate(row.date),
      machineKey(row),
      String(row.shift || '').replace(/^shift\s*/i, '').trim().toUpperCase(),
    ].join('|');
    const previous = latest.get(key);
    const rowSource = Number(row.source_id) || 0;
    const previousSource = Number(previous?.source_id) || 0;
    if (!previous || rowSource >= previousSource) latest.set(key, row);
  }
  return [...latest.values()];
};

const getHistoricalLooms = async (filters) => {
  return operationalReadModelService.getPerformanceRows(filters);
};

const getLiveSnapshot = async () => {
  return operationalReadModelService.getLiveSnapshot();
};

router.use(authenticateUser);
router.use('/monitoring', loomMonitoringRoutes);

// Get all looms
// Get all looms
router.get('/', async (req, res) => {
  try {
    res.set({
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      Pragma: 'no-cache',
      Expires: '0',
    });

    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    const { group, date, shift: requestedShift, machine, weaver } = req.query;
    const normalizedShift = requestedShift?.replace(/^shift\s*/i, '').trim().toUpperCase();
    const shift = normalizedShift === 'ALL' ? 'all' : (normalizedShift || undefined);

    const liveRequested = !date || isToday(date);
    let currentShifts = [];
    if (liveRequested) {
      const liveRows = await getLiveLooms(factoryId);
      const shiftRows = shift && shift !== 'all'
        ? liveRows.filter((row) => String(row.shift || '').toUpperCase() === shift)
        : liveRows;
      // If a user selects an earlier shift today, use the historical summary;
      // the active shift always remains live.
      if (shiftRows.length) currentShifts = shiftRows;
    }
    if (!currentShifts.length) {
      currentShifts = await getHistoricalLooms({
        date: date || undefined,
        shift,
        factory_id: factoryId,
      });
    }
    currentShifts = dedupeLoomShifts(currentShifts);

    // Avoid all metadata reads when the requested date/shift has no data.
    if (!currentShifts.length) return res.json({ looms: [] });

    let query = { factory_id: factoryId };
    let groupName = group;
    if (group && group !== 'all') {
      // Dashboard filters may send either the machine-group ID or its name.
      // Loom records store the group name, so resolve numeric IDs first.
      if (/^\d+$/.test(String(group))) {
        const groupRecord = await LoomGroup.findOne({
          _id: Number(group),
          factory_id: factoryId,
        });
        if (groupRecord) groupName = groupRecord.name;
      }
      query.loom_group = groupName;
    }
    // Apply the database-level filter only for a numeric employee ID. Weaver
    // names are filtered below after the employee relation is loaded.
    if (weaver && weaver !== 'all' && /^\d+$/.test(String(weaver))) {
      query.assigned_weaver_id = Number(weaver);
    }

    const [dbLooms, liveSnapshot] = await Promise.all([
      // Only fields used by this response are selected; article/order are not.
      Loom.find(query, 'loom_number factory_id loom_group assigned_weaver_id target_picks')
        .populate('assigned_weaver_id', 'name employee_id'),
      getLiveSnapshot()
    ]);
    const { aircon: airconInfo, orders: orderData } = liveSnapshot;

    const dbLoomsByNumber = new Map(dbLooms.map((loom) => [loom.loom_number, loom]));
    const dbLoomsByMachine = new Map(
      dbLooms.map((loom) => [
        String(loom.loom_number || '').replace(/^L-/i, '').replace(/^0+/, '') || '0',
        loom,
      ])
    );
    const airconByMachine = new Map(airconInfo.aircon.map((item) => [item.machine, item]));
    const orderByMachine = new Map(orderData.map((item) => [item.machine, item]));

    // Map each machine 01-20
    const looms = currentShifts.map(s => {
      const machineKey = String(s.machine || s.loom_number || '')
        .replace(/^L-/i, '')
        .replace(/^0+/, '') || '0';
      const dbLoom = dbLoomsByNumber.get(s.loom_number)
        || dbLoomsByNumber.get(`L-${s.machine}`)
        || dbLoomsByMachine.get(machineKey);
      if (!dbLoom) return null;
      const aircon = airconByMachine.get(s.machine);
      const order = orderByMachine.get(s.machine);

      if (group && group !== 'all' && dbLoom && dbLoom.loom_group !== groupName) {
        return null;
      }

      // If a weaver filter is active, only keep looms whose db record matches
      // (covers the case where the query param was a name rather than an id)
      if (weaver && weaver !== 'all') {
        const weaverMatches =
          dbLoom?.assigned_weaver_id?._id?.toString() === weaver ||
          dbLoom?.assigned_weaver_id?.name === weaver ||
          dbLoom?.assigned_weaver_id?.employee_id === weaver;
        if (!weaverMatches) return null;
      }

      // Search Machine: match against loom_number or raw machine number
      if (machine && machine.trim() !== '') {
        const needle = machine.trim().toLowerCase();
        const haystack = `${s.loom_number || ''} ${s.machine || ''}`.toLowerCase();
        if (!haystack.includes(needle)) return null;
      }

      return {
        _id: dbLoom?._id || `m-${s.machine}`,
        loom_number: s.loom_number,
        machine: s.machine,
        serial: s.serial,
        factory_id: factoryId,
        status: s.status,
        rpm: s.speed,
        speed: s.speed,
        efficiency: s.efficiency,
        current_picks: s.picks,
        picks: s.picks,
        meters: s.meters,
        _length: s._length,
        article: s.article,
        shift: s.shift,
        date: s.date,
        stops: s.stops,
        warp: s.warp,
        warptime: s.warptime || 0,
        warpcmpx: s.warpcmpx || 0,
        filling: s.filling,
        fillingtime: s.fillingtime || 0,
        fillingcmpx: s.fillingcmpx || 0,
        other: s.other,
        othertime: s.othertime || 0,
        othercmpx: s.othercmpx || 0,
        runningtime: s.runningtime || 0,
        stopstime: s.stopstime || 0,
        weavereff: s.weavereff || s.efficiency,
        running_efficiency: s.running_efficiency || s.efficiency,
        assigned_weaver: dbLoom?.assigned_weaver_id?.name || 'Unassigned',
        assigned_weaver_id: dbLoom?.assigned_weaver_id,
        loom_group: dbLoom?.loom_group || (s.serial <= 5 ? 'Group 1' : s.serial <= 10 ? 'Group 2' : s.serial <= 15 ? 'Group 3' : 'Group 4'),
        humidity: aircon?.average || 60,
        setorderlength: order?.setorderlength || 0,
        actualorderlength: order?.actualorderlength || 0,
        target_picks: dbLoom?.target_picks || 500000,
        is_active: true,
        last_online: new Date()
      };
    }).filter(Boolean);

    res.json({ looms });
  } catch (error) {
    console.error('Get looms error:', error);
    res.status(500).json({ error: 'Failed to fetch looms' });
  }
});

// Create a machine-master loom
router.post('/', checkRole(), async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });

    const body = req.body || {};
    const supportedFields = ['loom_number', 'loom_group', 'status', 'target_picks', 'is_active'];
    const displayOnlyFields = ['type', 'location'];
    const unknownFields = Object.keys(body).filter(
      (field) => !supportedFields.includes(field) && !displayOnlyFields.includes(field)
    );
    if (unknownFields.length) return res.status(400).json({ error: 'Unsupported loom fields' });

    const inputNumber = typeof body.loom_number === 'string' ? body.loom_number.trim() : '';
    if (!inputNumber || inputNumber.length > 50) {
      return res.status(400).json({ error: 'A valid loom_number is required' });
    }
    const loomNumber = inputNumber.toUpperCase().startsWith('L-')
      ? `L-${inputNumber.slice(2).trim()}`
      : `L-${inputNumber}`;

    const existing = await Loom.findOne({ loom_number: loomNumber, factory_id: factoryId });
    if (existing) return res.status(409).json({ error: 'A loom with this number already exists' });

    const allowedStatuses = new Set(['active', 'inactive', 'maintenance', 'offline', 'running', 'stopped']);
    const status = body.status === undefined ? 'active' : String(body.status).trim().toLowerCase();
    if (!allowedStatuses.has(status)) return res.status(400).json({ error: 'Invalid loom status' });

    const data = {
      loom_number: loomNumber,
      factory_id: factoryId,
      status,
      is_active: body.is_active === undefined ? status !== 'inactive' : body.is_active,
    };
    if (typeof data.is_active !== 'boolean') {
      return res.status(400).json({ error: 'is_active must be boolean' });
    }
    if (body.loom_group !== undefined) {
      if (typeof body.loom_group !== 'string' || body.loom_group.trim().length > 50) {
        return res.status(400).json({ error: 'Invalid loom group' });
      }
      data.loom_group = body.loom_group.trim() || null;
    }
    if (body.target_picks !== undefined) {
      const targetPicks = Number(body.target_picks);
      if (!Number.isFinite(targetPicks) || targetPicks < 0 || targetPicks > 1000000000) {
        return res.status(400).json({ error: 'Invalid target picks' });
      }
      data.target_picks = targetPicks;
    }

    const loom = await Loom.create(data);
    res.status(201).json({ loom });
  } catch (error) {
    console.error('Create loom error:', error);
    res.status(error.code === 'P2002' ? 409 : 500).json({
      error: error.code === 'P2002' ? 'A loom with this number already exists' : 'Failed to create loom',
    });
  }
});

// Get loom groups
router.get('/groups/list', async (req, res) => {
  try {
    const factoryId = req.user.factory_id?._id || req.user.factory_id;
    let groups = [];
    if (factoryId) {
      groups = await Loom.find({ factory_id: factoryId, loom_group: { $ne: null } })
        .distinct('loom_group')
        .sort();
    }
    if (!groups.length) {
      groups = ['Group 1', 'Group 2', 'Group 3', 'Group 4'];
    }
    res.json({ groups });
  } catch (error) {
    console.error('Get groups error:', error);
    res.status(500).json({ error: 'Failed to fetch loom groups' });
  }
});

// Get the machine-master loom inventory for the logged-in user's factory.
// This endpoint intentionally returns database looms only; it does not sync or
// merge raw shift data and it never accepts a client-supplied factory id.
router.get('/machine-master', async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });

    const looms = await Loom.find(
      { factory_id: factoryId },
      'loom_number factory_id status rpm efficiency current_picks target_picks is_active last_online assigned_weaver_id'
    )
      .sort('loom_number');

    res.json({ looms });
  } catch (error) {
    console.error('Get machine-master looms error:', error);
    res.status(500).json({ error: 'Failed to fetch machine-master looms' });
  }
});

// Get loom detail by id or machine number
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    const dbLoom = await findScopedLoom(id, factoryId);
    if (!dbLoom) return res.status(404).json({ error: 'Loom not found' });

    const formattedMachine = String(dbLoom.loom_number.replace(/^L-/, '')).padStart(2, '0');
    const machineShifts = await getLiveLooms(factoryId).then((rows) => {
      const live = rows.filter((row) => row.machine === formattedMachine);
      return live.length ? live : getHistoricalLooms({ machine: formattedMachine, factory_id: factoryId });
    });

    if (!machineShifts.length) {
      return res.status(404).json({ error: 'Loom not found' });
    }

    const current = machineShifts.find(s => s.nr === 'Current') || machineShifts[0];

    const liveSnapshot = await getLiveSnapshot();
    const aircon = liveSnapshot.aircon.aircon.find(a => a.machine === formattedMachine);
    const order = liveSnapshot.orders.find(o => o.machine === formattedMachine);

    const longStops = await reportAnalyticsService.getLongStopSummaryRows({ machine: formattedMachine });

    const loomDetail = {
      _id: id,
      loom_number: current.loom_number,
      machine: current.machine,
      serial: current.serial,
      status: current.status,
      rpm: current.speed,
      efficiency: current.efficiency,
      current_picks: current.picks,
      picks: current.picks,
      meters: current.meters,
      _length: current._length,
      article: current.article,
      shift: current.shift,
      stops: current.stops,
      warp: current.warp,
      filling: current.filling,
      other: current.other,
      warptime: current.warptime,
      fillingtime: current.fillingtime,
      othertime: current.othertime,
      stopstime: current.stopstime,
      runningtime: current.runningtime,
      humidity: aircon?.average || 60,
      order_info: order || null,
      history_shifts: machineShifts,
      long_stops: longStops
    };

    res.json({ loom: loomDetail, logs: machineShifts });
  } catch (error) {
    console.error('Get loom detail error:', error);
    res.status(500).json({ error: 'Failed to fetch loom details' });
  }
});

// Get loom timeline (shifts history)
router.get('/:id/timeline', async (req, res) => {
  try {
    const { id } = req.params;
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    const dbLoom = await findScopedLoom(id, factoryId);
    if (!dbLoom) return res.status(404).json({ error: 'Loom not found' });
    const formattedMachine = String(dbLoom.loom_number.replace(/^L-/, '')).padStart(2, '0');
    const machineShifts = await getLiveLooms(factoryId).then((rows) => {
      const live = rows.filter((row) => row.machine === formattedMachine);
      return live.length ? live : getHistoricalLooms({ machine: formattedMachine });
    });

    res.json({ timeline: machineShifts });
  } catch (error) {
    console.error('Timeline error:', error);
    res.status(500).json({ error: 'Failed to fetch timeline' });
  }
});

// Get stop reason breakdown
router.get('/:id/stop-reasons', async (req, res) => {
  try {
    const { id } = req.params;
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    const dbLoom = await findScopedLoom(id, factoryId);
    if (!dbLoom) return res.status(404).json({ error: 'Loom not found' });
    const formattedMachine = String(dbLoom.loom_number.replace(/^L-/, '')).padStart(2, '0');
    const machineShifts = await getLiveLooms(factoryId).then((rows) => {
      const live = rows.filter((row) => row.machine === formattedMachine);
      return live.length ? live : getHistoricalLooms({ machine: formattedMachine });
    });

    const totalWarp = machineShifts.reduce((sum, s) => sum + (s.warp || 0), 0);
    const totalFilling = machineShifts.reduce((sum, s) => sum + (s.filling || 0), 0);
    const totalOther = machineShifts.reduce((sum, s) => sum + (s.other || 0), 0);

    const stopReasons = [
      { _id: 'Warp Break', count: totalWarp },
      { _id: 'Filling Break', count: totalFilling },
      { _id: 'Other / Mechanical', count: totalOther }
    ];

    res.json({ stop_reasons: stopReasons });
  } catch (error) {
    console.error('Stop reasons error:', error);
    res.status(500).json({ error: 'Failed to fetch stop reasons' });
  }
});

// Get long stops
router.get('/:id/long-stops', async (req, res) => {
  try {
    const { id } = req.params;
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    const dbLoom = await findScopedLoom(id, factoryId);
    if (!dbLoom) return res.status(404).json({ error: 'Loom not found' });
    const formattedMachine = String(dbLoom.loom_number.replace(/^L-/, '')).padStart(2, '0');
    const longStops = await reportAnalyticsService.getLongStopSummaryRows({ machine: formattedMachine });

    res.json({ long_stops: longStops });
  } catch (error) {
    console.error('Long stops error:', error);
    res.status(500).json({ error: 'Failed to fetch long stops' });
  }
});

// Update loom
router.put('/:id', checkRole(), async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'Invalid loom id' });

    const allowedFields = ['loom_group', 'target_picks', 'is_active'];
    const unknownFields = Object.keys(req.body || {}).filter((field) => !allowedFields.includes(field));
    if (unknownFields.length) return res.status(400).json({ error: 'Unsupported loom fields' });
    const updates = {};
    if (req.body.loom_group !== undefined) {
      if (typeof req.body.loom_group !== 'string' || req.body.loom_group.length > 50) {
        return res.status(400).json({ error: 'Invalid loom group' });
      }
      updates.loom_group = req.body.loom_group.trim();
    }
    if (req.body.target_picks !== undefined) {
      const targetPicks = Number(req.body.target_picks);
      if (!Number.isFinite(targetPicks) || targetPicks < 0 || targetPicks > 1000000000) {
        return res.status(400).json({ error: 'Invalid target picks' });
      }
      updates.target_picks = targetPicks;
    }
    if (req.body.is_active !== undefined) {
      if (typeof req.body.is_active !== 'boolean') return res.status(400).json({ error: 'Invalid active status' });
      updates.is_active = req.body.is_active;
    }
    if (!Object.keys(updates).length) return res.status(400).json({ error: 'No supported fields to update' });

    const loom = await Loom.findOneAndUpdate(
      { _id: Number(req.params.id), factory_id: factoryId },
      updates,
      { new: true }
    );
    if (!loom) return res.status(404).json({ error: 'Loom not found' });
    res.json({ loom });
  } catch (error) {
    console.error('Update loom error:', error);
    res.status(500).json({ error: 'Failed to update loom' });
  }
});

module.exports = router;
