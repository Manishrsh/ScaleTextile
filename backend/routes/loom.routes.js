const express = require('express');
const router = express.Router();
const { authenticateUser, checkRole } = require('../middleware/auth.middleware');
const Loom = require('../models/Loom.model');
const rawDataService = require('../services/rawDataService');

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

router.use(authenticateUser);

// Get all looms
// Get all looms
router.get('/', async (req, res) => {
  try {
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    const { group, date, shift, machine, weaver } = req.query;
    console.log(shift, "shift")

    if (factoryId) {
      await rawDataService.syncLoomsTable(factoryId);
    }



    const shiftConfig = await rawDataService.getshifttime(shift, factoryId);

    const shiftMapping = {
      A: shiftConfig?.shift_a,
      B: shiftConfig?.shift_b,
      C: shiftConfig?.shift_c
    };

    const selectedShift = shiftMapping[shift];

    console.log(shift, "selectedShift", selectedShift);

    const currentShifts = await rawDataService.getParsedShifts({
      shift,
      shift_window: selectedShift,   // { start, end, name } – filter by actual time window
      date: date || undefined,       // date from query param or latest raw_data row
      factory_id: factoryId
    });

    console.log(currentShifts)


    let dbLooms = [];
    if (factoryId) {
      let query = { factory_id: factoryId };
      if (group && group !== 'all') {
        query.loom_group = group;
      }
      // Filter by weaver at the DB level when an id/employee_id is passed in
      if (weaver && weaver !== 'all') {
        query.assigned_weaver_id = weaver;
      }
      dbLooms = await Loom.find(query)
        .populate('assigned_weaver_id', 'name employee_id')
        .populate('article_id', 'article_code name')
        .populate('order_id', 'order_number customer_name');
    }

    const airconInfo = await rawDataService.getAirconData();
    const orderData = await rawDataService.getOrderData();

    // Map each machine 01-20
    const looms = currentShifts.map(s => {
      const dbLoom = dbLooms.find(dbl => dbl.loom_number === s.loom_number || dbl.loom_number === `L-${s.machine}`);
      if (!dbLoom) return null;
      const aircon = airconInfo.aircon.find(a => a.machine === s.machine);
      const order = orderData.find(o => o.machine === s.machine);

      if (group && group !== 'all' && dbLoom && dbLoom.loom_group !== group) {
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

// Get loom detail by id or machine number
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const factoryId = getFactoryId(req.user);
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required' });
    const dbLoom = await findScopedLoom(id, factoryId);
    if (!dbLoom) return res.status(404).json({ error: 'Loom not found' });

    const formattedMachine = String(dbLoom.loom_number.replace(/^L-/, '')).padStart(2, '0');
    const machineShifts = await rawDataService.getParsedShifts({ machine: formattedMachine, factory_id: factoryId });

    if (!machineShifts.length) {
      return res.status(404).json({ error: 'Loom not found' });
    }

    const current = machineShifts.find(s => s.nr === 'Current') || machineShifts[0];

    const airconInfo = await rawDataService.getAirconData();
    const aircon = airconInfo.aircon.find(a => a.machine === formattedMachine);

    const orderData = await rawDataService.getOrderData();
    const order = orderData.find(o => o.machine === formattedMachine);

    const longStops = await rawDataService.getLongStopsData({ machine: formattedMachine });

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
    const machineShifts = await rawDataService.getParsedShifts({ machine: formattedMachine });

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
    const machineShifts = await rawDataService.getParsedShifts({ machine: formattedMachine });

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
    const longStops = await rawDataService.getLongStopsData({ machine: formattedMachine });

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
