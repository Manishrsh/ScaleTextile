const RawData = require('../models/RawData.model');
const Loom = require('../models/Loom.model');
const Settings = require('../models/Settings.model');
const { prisma } = require('../db');

const DEFAULT_SHIFT_TIMINGS = {
  shift_a: { name: 'Shift A', start: '06:00', end: '14:00' },
  shift_b: { name: 'Shift B', start: '14:00', end: '22:00' },
  shift_c: { name: 'Shift C', start: '22:00', end: '06:00' }
};
const SHIFT_SETTINGS_CACHE_TTL_MS = 30 * 1000;
const shiftSettingsCache = new Map();


function parseJSON(val) {
  if (!val) return [];
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      if (typeof parsed === 'string') {
        return JSON.parse(parsed);
      }
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }
  return Array.isArray(val) ? val : [];
}

function cleanArticle(art) {
  if (!art) return 'General';
  try {
    const decoded = decodeURIComponent(art);
    return decoded.trim() || 'General';
  } catch (e) {
    return art.trim() || 'General';
  }
}

function formatDate(val) {
  if (!val) return '';
  const str = String(val).trim().replace(/-/g, '');
  if (str.length === 8) {
    return `${str.substring(0, 4)}-${str.substring(4, 6)}-${str.substring(6, 8)}`;
  }
  return String(val);
}

function timeToMinutes(value) {
  if (!value) return null;
  const parts = String(value).split(':').map(Number);
  if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return null;
  return parts[0] * 60 + parts[1];
}

function isWithinShiftWindow(value, window) {
  const current = timeToMinutes(value);
  const start = timeToMinutes(window?.start);
  const end = timeToMinutes(window?.end);
  if (current === null || start === null || end === null) return true;
  if (start < end) return current >= start && current < end;
  return current >= start || current < end;
}

async function getLatestDocument(fields = { aircon: true, order_data: true }) {
  return prisma.raw_data.findFirst({
    orderBy: { id: 'desc' },
    select: { id: true, ...fields },
  });
}

async function getLatestShiftSnapshotDocs(filters) {
  const start = filters.date
    ? String(filters.date)
    : (filters.start_date ? String(filters.start_date) : '1970-01-01');
  const end = filters.date
    ? String(filters.date)
    : (filters.end_date ? String(filters.end_date) : '2099-12-31');
  const compactStart = start.replace(/-/g, '');
  const compactEnd = end.replace(/-/g, '');
  const includeMissingDate = !filters.date;

  return prisma.$queryRaw`
    SELECT
      source_id AS id,
      snapshot_date AS date,
      snapshot_time AS time,
      jsonb_agg(shift_payload ORDER BY item_index) AS shifts
    FROM public.raw_data_shift_daily_summary
    WHERE (
      snapshot_date BETWEEN ${start} AND ${end}
      OR snapshot_date BETWEEN ${compactStart} AND ${compactEnd}
      OR (${includeMissingDate} AND snapshot_date = '')
    )
    GROUP BY source_id, snapshot_date, snapshot_time
    ORDER BY source_id DESC
  `;
}

async function getParsedShifts(filters = {}) {
  let docs = [];

  try {
    /*
     * ---------------------------------------------------------
     * 1. GET RAW DATA FROM POSTGRES
     * ---------------------------------------------------------
     */

    if (filters.date) {
      const date = String(filters.date).trim();
      const compactDate = date.replace(/-/g, '');

      if (filters.use_shift_summary) {
        try {
          docs = await getLatestShiftSnapshotDocs({ ...filters, date });
        } catch (summaryError) {
          console.error('Failed to read raw_data shift summary; falling back to raw_data:', summaryError);
          const rowLimit = filters.latest_only ? 1 : 200;
          docs = (await prisma.raw_data.findMany({
            where: { date: { in: [date, compactDate] } },
            orderBy: { id: 'desc' },
            take: rowLimit,
            select: { id: true, date: true, time: true, shifts: true },
          }))
            .filter((row) => !filters.shift_window?.start || !filters.shift_window?.end || isWithinShiftWindow(row.time, filters.shift_window))
            .sort((a, b) => b.id - a.id)
            .slice(0, rowLimit);
        }
      } else {
        // Keep the live raw-data path narrowly projected and use its date index.
        // Aircon/order JSON is loaded separately only when requested.
        const rowLimit = filters.latest_only ? 1 : 200;
        docs = (await prisma.raw_data.findMany({
          where: { date: { in: [date, compactDate] } },
          orderBy: { id: 'desc' },
          take: rowLimit,
          select: { id: true, date: true, time: true, shifts: true },
        }))
          .filter((row) => !filters.shift_window?.start || !filters.shift_window?.end || isWithinShiftWindow(row.time, filters.shift_window))
          .sort((a, b) => b.id - a.id)
          .slice(0, rowLimit);
      }
    } else if (filters.start_date || filters.end_date) {
      const start = filters.start_date ? String(filters.start_date) : '1970-01-01';
      const end = filters.end_date ? String(filters.end_date) : '2099-12-31';
      const compactStart = start.replace(/-/g, '');
      const compactEnd = end.replace(/-/g, '');

      if (filters.use_shift_summary) {
        try {
          docs = await getLatestShiftSnapshotDocs(filters);
        } catch (summaryError) {
          console.error('Failed to read raw_data shift summary; falling back to raw_data:', summaryError);
          docs = await RawData.find({
            $or: [
              { date: { $gte: start, $lte: end } },
              { date: { $gte: compactStart, $lte: compactEnd } },
              { date: '' },
              { date: null },
            ],
          }).sort({ id: -1 }).limit(200);
        }
      } else {
        docs = await RawData.find({
          $or: [
            { date: { $gte: start, $lte: end } },
            { date: { $gte: compactStart, $lte: compactEnd } },
            { date: '' },
            { date: null },
          ],
        }).sort({ id: -1 }).limit(200);
      }
    } else {
      docs = await prisma.raw_data.findMany({
        orderBy: { id: 'desc' },
        take: 1,
        select: { id: true, date: true, time: true, shifts: true },
      });
    }

  } catch (err) {
    console.error(
      'Error fetching raw_data in getParsedShifts:',
      err
    );

    docs = [];
  }


  /*
   * ---------------------------------------------------------
   * 2. GET SHIFT SETTINGS
   * ---------------------------------------------------------
   */

  let shiftSettings = filters.shift_timings || null;

  if (!shiftSettings) {
    try {
      // Reuse the same short-lived/in-flight settings lookup as the route.
      // This allows the route to start settings and raw-data work together.
      shiftSettings = await getshifttime(filters.shift, filters.factory_id);
    } catch (e) {
      console.error(
        'Failed to load settings in rawDataService:',
        e
      );
    }
  }


  /*
   * ---------------------------------------------------------
   * 3. SHIFT CODE CALCULATION
   * ---------------------------------------------------------
   */

  const getShiftCode = (shiftVal, timeVal) => {

    if (
      timeVal &&
      timeVal !== '00:00:00' &&
      shiftSettings
    ) {

      const parts = String(timeVal)
        .split(':')
        .map(Number);

      if (
        parts.length >= 2 &&
        !isNaN(parts[0]) &&
        !isNaN(parts[1])
      ) {

        const currentMins =
          parts[0] * 60 + parts[1];

        for (
          const [key, timing]
          of Object.entries(shiftSettings)
        ) {

          if (
            !timing ||
            !timing.start ||
            !timing.end
          ) {
            continue;
          }

          const [sH, sM] =
            timing.start.split(':').map(Number);

          const [eH, eM] =
            timing.end.split(':').map(Number);

          const start =
            sH * 60 + (sM || 0);

          const end =
            eH * 60 + (eM || 0);

          const shiftCode =
            (timing.name || key)
              .replace(/shift\s*/i, '')
              .trim()
              .toUpperCase();


          // Normal shift
          if (start < end) {

            if (
              currentMins >= start &&
              currentMins < end
            ) {
              return shiftCode;
            }

          }

          // Overnight shift
          else {

            if (
              currentMins >= start ||
              currentMins < end
            ) {
              return shiftCode;
            }

          }
        }
      }
    }


    /*
     * Fallback to shift value from raw JSON
     */

    if (shiftVal) {

      const clean = String(shiftVal)
        .replace(/shift\s*/i, '')
        .trim()
        .toUpperCase();

      if (
        clean &&
        clean !== 'UNDEFINED' &&
        clean !== 'NULL'
      ) {
        return clean;
      }
    }

    return null;
  };


  /*
   * ---------------------------------------------------------
   * 4. PARSE SHIFTS JSON
   * ---------------------------------------------------------
   */

  let allShifts = [];

  for (const doc of docs) {

    const parsed = parseJSON(doc.shifts);

    const docDate =
      formatDate(doc.date);

    const docTime =
      doc.time || '';

    for (const item of parsed) {

      allShifts.push({
        ...item,

        time:
          item.time ||
          docTime ||
          '00:00:00',

        _docDate: docDate
      });
    }
  }


  if (!allShifts.length) {
    return [];
  }


  /*
   * ---------------------------------------------------------
   * 5. MAP DATA
   * ---------------------------------------------------------
   */

  let mapped = allShifts.map((item) => {

    const machine =
      String(
        item.machine ||
        item.serial ||
        '01'
      ).padStart(2, '0');

    const serial =
      parseInt(
        item.serial || machine,
        10
      );

    const speed =
      parseInt(item.speed || 0, 10);

    const runningtime =
      parseInt(
        item.runningtime || 0,
        10
      );

    const stopstime =
      parseInt(
        item.stopstime || 0,
        10
      );

    const efficiency =
      parseFloat(
        item.efficiency ||
        item.running_efficiency ||
        item.weavereff ||
        0
      );

    const picks =
      parseInt(item.picks || 0, 10);

    const meters =
      parseFloat(
        item._length ||
        item.length ||
        0
      );

    const warp =
      parseInt(item.warp || 0, 10);

    const filling =
      parseInt(item.filling || 0, 10);

    const other =
      parseInt(item.other || 0, 10);

    const totalStops =
      parseInt(
        item.stops ||
        (warp + filling + other) ||
        0,
        10
      );

    const isRunning =
      speed > 0 ||
      (
        runningtime > 0 &&
        efficiency > 30
      );

    const status =
      isRunning
        ? 'running'
        : 'stopped';

    const itemDate =
      item.date
        ? formatDate(item.date)
        : (
          item._docDate ||
          new Date()
            .toISOString()
            .split('T')[0]
        );

    const itemTime =
      item.time ||
      '00:00:00';

    const shiftCode =
      getShiftCode(
        item.shift,
        itemTime
      );


    return {
      machine,
      serial,
      loom_number: `L-${machine}`,

      date: itemDate,
      time: itemTime,

      shift: shiftCode,

      nr:
        item.nr !== undefined
          ? item.nr
          : 'Current',

      efficiency:
        Math.round(
          efficiency * 100
        ) / 100,

      weavereff:
        Math.round(
          parseFloat(
            item.weavereff ||
            efficiency
          ) * 100
        ) / 100,

      running_efficiency:
        Math.round(
          parseFloat(
            item.running_efficiency ||
            efficiency
          ) * 100
        ) / 100,

      speed,
      rpm: speed,

      runningtime,
      stopstime,
      picks,

      _length:
        meters.toFixed(1),

      meters,

      stops: totalStops,

      warp,

      warptime:
        parseInt(
          item.warptime || 0,
          10
        ),

      warpcmpx:
        parseFloat(
          item.warpcmpx || 0
        ),

      filling,

      fillingtime:
        parseInt(
          item.fillingtime || 0,
          10
        ),

      fillingcmpx:
        parseFloat(
          item.fillingcmpx || 0
        ),

      other,

      othertime:
        parseInt(
          item.othertime || 0,
          10
        ),

      othercmpx:
        parseFloat(
          item.othercmpx || 0
        ),

      article:
        cleanArticle(item.article),

      status
    };
  });


  /*
   * ---------------------------------------------------------
   * 6. NR FILTER
   * ---------------------------------------------------------
   */

  if (filters.nr) {

    const nrMatches =
      mapped.filter(
        s =>
          String(s.nr) ===
          String(filters.nr)
      );

    if (nrMatches.length > 0) {
      mapped = nrMatches;
    }
  }


  /*
   * ---------------------------------------------------------
   * 7. MACHINE FILTER
   * ---------------------------------------------------------
   */

  if (filters.machine) {

    const searchM =
      String(filters.machine)
        .padStart(2, '0');

    mapped =
      mapped.filter(
        s =>
          s.machine === searchM ||
          s.loom_number === filters.machine
      );
  }


  /*
   * ---------------------------------------------------------
   * 8. SHIFT FILTER
   * ---------------------------------------------------------
   */

  if (
    filters.shift &&
    filters.shift !== 'all'
  ) {

    const targetShift =
      String(filters.shift)
        .replace(/shift\s*/i, '')
        .trim()
        .toUpperCase();

    mapped =
      mapped.filter(s => {

        const sShift =
          String(s.shift || '')
            .replace(/shift\s*/i, '')
            .trim()
            .toUpperCase();

        return sShift === targetShift;
      });
  }


  /*
   * ---------------------------------------------------------
   * 9. SHIFT TIME WINDOW FILTER
   * ---------------------------------------------------------
   */

  if (
    filters.shift_window &&
    filters.shift_window.start &&
    filters.shift_window.end
  ) {

    const toMins = (t) => {

      const parts =
        String(t)
          .split(':')
          .map(Number);

      return (
        parts[0] * 60 +
        (parts[1] || 0)
      );
    };


    const winStart =
      toMins(
        filters.shift_window.start
      );

    const winEnd =
      toMins(
        filters.shift_window.end
      );


    mapped =
      mapped.filter(s => {

        if (
          filters.shift &&
          s.shift &&
          String(s.shift).toUpperCase() ===
          String(filters.shift)
            .replace(/shift\s*/i, '')
            .trim()
            .toUpperCase()
        ) {
          return true;
        }


        if (
          !s.time ||
          s.time === '00:00:00'
        ) {
          return true;
        }


        const timeMins =
          toMins(s.time);


        // Normal shift
        if (winStart < winEnd) {

          return (
            timeMins >= winStart &&
            timeMins < winEnd
          );
        }


        // Overnight shift
        return (
          timeMins >= winStart ||
          timeMins < winEnd
        );
      });
  }


  /*
   * ---------------------------------------------------------
   * 10. STRICT DATE FILTER
   * ---------------------------------------------------------
   */

  if (filters.date) {

    const filterDateFormatted =
      formatDate(filters.date);

    mapped =
      mapped.filter(s => {

        const sDateFormatted =
          formatDate(s.date);

        return (
          sDateFormatted ===
          filterDateFormatted
        );
      });
  }


  /*
   * ---------------------------------------------------------
   * 11. DEDUPLICATE BY MACHINE
   * ---------------------------------------------------------
   */

  if (filters.deduplicate !== false) {

    const latestMachineMap = {};

    for (const shiftItem of mapped) {

      const key =
        shiftItem.machine;

      if (!latestMachineMap[key]) {
        latestMachineMap[key] =
          shiftItem;
      }
    }

    mapped =
      Object.values(
        latestMachineMap
      ).sort(
        (a, b) =>
          a.serial - b.serial
      );
  }


  return mapped;
}


async function getshifttime(shift, factory_id) {
  const cacheKey = factory_id == null ? 'default' : String(factory_id);
  const now = Date.now();
  const cached = shiftSettingsCache.get(cacheKey);
  if (cached && cached.expiresAt > now) return cached.promise;

  const entry = {
    expiresAt: now + SHIFT_SETTINGS_CACHE_TTL_MS,
    promise: null,
  };
  entry.promise = Promise.resolve()
    .then(() => Settings.findOne(factory_id ? { factory_id } : {}))
    .then((settings) => settings?.shift_timings || DEFAULT_SHIFT_TIMINGS)
    .catch((error) => {
      console.error('Get shift time error:', error);
      shiftSettingsCache.delete(cacheKey);
      return DEFAULT_SHIFT_TIMINGS;
    });
  shiftSettingsCache.set(cacheKey, entry);
  return entry.promise;
}

function clearShiftSettingsCache(factory_id) {
  if (factory_id == null) {
    shiftSettingsCache.clear();
    return;
  }
  shiftSettingsCache.delete(String(factory_id));
}

async function getAirconData(latestDocument) {
  const latest = latestDocument || await getLatestDocument({ aircon: true });
  if (!latest) return { aircon: [], avg_humidity: 60 };

  const airconRaw = parseJSON(latest.aircon);
  const aircon = airconRaw.map(item => ({
    machine: String(item.machine || item.serial || '01').padStart(2, '0'),
    serial: parseInt(item.serial || 0, 10),
    average: parseFloat(item.average || 0),
    actual: item.actual !== null ? parseFloat(item.actual) : null,
    article: cleanArticle(item.article),
    warning: item.warning || null
  }));

  const totalHum = aircon.reduce((sum, a) => sum + (a.average || 0), 0);
  const avg_humidity = aircon.length > 0 ? Math.round((totalHum / aircon.length) * 10) / 10 : 60;

  return { aircon, avg_humidity };
}

async function getOrderData(latestDocument) {
  const latest = latestDocument || await getLatestDocument({ order_data: true });
  if (!latest) return [];

  const ordersRaw = parseJSON(latest.order_data);
  return ordersRaw.map(item => ({
    machine: String(item.machine || item.serial || '01').padStart(2, '0'),
    serial: parseInt(item.serial || 0, 10),
    article: cleanArticle(item.article),
    setclothlength: parseFloat(item.setclothlength || 0),
    actualclothlength: parseFloat(item.actualclothlength || 0),
    setorderlength: parseFloat(item.setorderlength || 0),
    actualorderlength: parseFloat(item.actualorderlength || 0),
    units: item.units || 'Meters',
    stopmode: item.stopmode || null
  }));
}

async function getLongStopsData(filters = {}) {
  let docs = [];

  try {
    /*
     * ---------------------------------------------------------
     * 1. GET RAW DATA FROM POSTGRES
     * ---------------------------------------------------------
     */

    const select = { id: true, date: true, time: true, long_stops: true };
    const hasDate = Boolean(filters.date);
    const hasRange = !hasDate && Boolean(filters.start_date || filters.end_date);
    const date = hasDate ? String(filters.date).trim() : '';
    const compactDate = date.replace(/-/g, '');
    const start = hasRange && filters.start_date ? String(filters.start_date) : '1970-01-01';
    const end = hasRange && filters.end_date ? String(filters.end_date) : '2099-12-31';
    const compactStart = start.replace(/-/g, '');
    const compactEnd = end.replace(/-/g, '');

    try {
      docs = await prisma.$queryRaw`
        WITH selected_sources AS (
          SELECT source_id AS id, snapshot_date AS date, snapshot_time AS time
          FROM public.raw_data_long_stop_event_summary
          WHERE (
            (${hasDate} AND snapshot_date IN (${date}, ${compactDate}))
            OR (${hasRange} AND (
              snapshot_date BETWEEN ${start} AND ${end}
              OR snapshot_date BETWEEN ${compactStart} AND ${compactEnd}
              OR snapshot_date = ''
            ))
            OR (NOT ${hasDate} AND NOT ${hasRange})
          )
          GROUP BY source_id, snapshot_date, snapshot_time
          ORDER BY source_id DESC
          LIMIT 50
        )
        SELECT
          source.id,
          source.date,
          source.time,
          COALESCE(jsonb_agg(summary.event_payload ORDER BY summary.event_index)
            FILTER (WHERE summary.event_payload IS NOT NULL), '[]'::jsonb) AS long_stops
        FROM selected_sources AS source
        LEFT JOIN public.raw_data_long_stop_event_summary AS summary
          ON summary.source_id = source.id
        GROUP BY source.id, source.date, source.time
        ORDER BY source.id DESC
      `;
    } catch (summaryError) {
      console.error('Failed to read long-stop event summary; falling back to raw_data:', summaryError);
      if (hasDate) {
        docs = await prisma.raw_data.findMany({
          where: { date: { in: [date, compactDate] } },
          orderBy: { id: 'desc' },
          take: 50,
          select,
        });
      } else if (hasRange) {
        docs = await prisma.raw_data.findMany({
          where: {
            OR: [
              { date: { gte: start, lte: end } },
              { date: { gte: compactStart, lte: compactEnd } },
              { date: '' },
              { date: null },
            ],
          },
          orderBy: { id: 'desc' },
          take: 50,
          select,
        });
      } else {
        docs = await prisma.raw_data.findMany({
          orderBy: { id: 'desc' },
          take: 50,
          select,
        });
      }
    }

    docs = docs
      .map((row) => ({ ...row, long_stops: parseJSON(row.long_stops) }))
      .filter((row) => row.long_stops.length);

  } catch (error) {

    console.error(
      "Error fetching long stops from PostgreSQL:",
      error
    );

    return [];
  }


  /*
   * ---------------------------------------------------------
   * 2. PARSE LONG STOPS JSON
   * ---------------------------------------------------------
   */

  let allLongStops = [];

  for (const doc of docs) {

    const parsed =
      parseJSON(doc.long_stops);

    const docDate =
      formatDate(doc.date);

    const docTime =
      doc.time || '';

    for (const item of parsed) {

      allLongStops.push({
        ...item,

        _docDate: docDate,

        _docTime: docTime
      });
    }
  }


  /*
   * ---------------------------------------------------------
   * 3. MAP LONG STOPS
   * ---------------------------------------------------------
   */

  let mapped = allLongStops.map(
    (item, index) => {

      const serial =
        parseInt(
          item.serial ||
          (index + 1),
          10
        );

      const machine =
        String(serial)
          .padStart(2, '0');


      const itemDate =
        item.date
          ? formatDate(item.date)
          : (
            item._docDate ||
            new Date()
              .toISOString()
              .split('T')[0]
          );


      const startTime =
        item.start_time ||
        item.startTime ||
        item.time ||
        item._docTime ||
        '';


      const endTime =
        item.end_time ||
        item.endTime ||
        '';


      return {
        _id:
          `ls-${serial}-${index}`,

        serial,

        machine,

        loom_number:
          `L-${machine}`,

        date:
          itemDate,

        shift:
          item.shift || null,

        start_time:
          startTime,

        end_time:
          endTime,

        duration_minutes:
          parseInt(
            item.stops_duration ||
            item.duration ||
            0,
            10
          ),

        reason:
          item.reason ||
          (
            item.stops_duration > 15
              ? 'Warp Break / Mechanical'
              : 'Other Stop'
          )
      };
    }
  );


  /*
   * ---------------------------------------------------------
   * 4. MACHINE FILTER
   * ---------------------------------------------------------
   */

  if (filters.machine) {

    const searchM =
      String(filters.machine)
        .padStart(2, '0');

    mapped =
      mapped.filter(ls =>
        ls.machine === searchM ||
        ls.loom_number === filters.machine
      );
  }


  /*
   * ---------------------------------------------------------
   * 5. SHIFT FILTER
   * ---------------------------------------------------------
   */

  if (
    filters.shift &&
    filters.shift !== 'all'
  ) {

    const targetShift =
      String(filters.shift)
        .replace(/shift\s*/i, '')
        .trim()
        .toUpperCase();

    mapped =
      mapped.filter(ls => {

        const stopShift =
          String(ls.shift || '')
            .replace(/shift\s*/i, '')
            .trim()
            .toUpperCase();

        return stopShift === targetShift;
      });
  }


  /*
   * ---------------------------------------------------------
   * 6. SHIFT TIME WINDOW
   * ---------------------------------------------------------
   */

  if (
    filters.shift_window &&
    filters.shift_window.start &&
    filters.shift_window.end
  ) {

    const toMins = (time) => {

      if (!time) return null;

      const parts =
        String(time)
          .split(':')
          .map(Number);

      if (
        parts.length < 2 ||
        isNaN(parts[0]) ||
        isNaN(parts[1])
      ) {
        return null;
      }

      return (
        parts[0] * 60 +
        parts[1]
      );
    };


    const winStart =
      toMins(
        filters.shift_window.start
      );

    const winEnd =
      toMins(
        filters.shift_window.end
      );


    mapped =
      mapped.filter(ls => {

        /*
         * If long stop already has shift B,
         * keep it.
         */
        if (
          filters.shift &&
          ls.shift
        ) {

          const stopShift =
            String(ls.shift)
              .replace(/shift\s*/i, '')
              .trim()
              .toUpperCase();

          const targetShift =
            String(filters.shift)
              .replace(/shift\s*/i, '')
              .trim()
              .toUpperCase();

          if (
            stopShift === targetShift
          ) {
            return true;
          }
        }


        /*
         * Otherwise check start_time.
         */
        const startMins =
          toMins(ls.start_time);

        const endMins =
          toMins(ls.end_time);


        if (
          startMins === null
        ) {
          return false;
        }


        /*
         * Normal shift
         * 14:00 -> 22:00
         */
        if (winStart < winEnd) {

          return (
            startMins >= winStart &&
            startMins < winEnd
          );
        }


        /*
         * Overnight shift
         * 22:00 -> 06:00
         */
        return (
          startMins >= winStart ||
          startMins < winEnd
        );
      });
  }


  /*
   * ---------------------------------------------------------
   * 7. DATE FILTER
   * ---------------------------------------------------------
   */

  if (filters.date) {

    const filterDate =
      formatDate(filters.date);

    mapped =
      mapped.filter(ls =>
        formatDate(ls.date) ===
        filterDate
      );
  }


  /*
   * ---------------------------------------------------------
   * 8. DATE RANGE
   * ---------------------------------------------------------
   */

  if (
    filters.start_date ||
    filters.end_date
  ) {

    const start =
      formatDate(
        filters.start_date ||
        '1970-01-01'
      );

    const end =
      formatDate(
        filters.end_date ||
        '2099-12-31'
      );

    mapped =
      mapped.filter(ls => {

        const date =
          formatDate(ls.date);

        return (
          date >= start &&
          date <= end
        );
      });
  }


  return mapped;
}

async function syncLoomsTable(factoryId) {
  const currentShifts = await getParsedShifts({ nr: 'Current' });
  if (!factoryId || !currentShifts.length) return currentShifts;

  try {
    const existingLooms = await Loom.find({ factory_id: factoryId });
    const loomsByNumber = new Map(existingLooms.map((loom) => [loom.loom_number, loom]));

    await Promise.all(currentShifts.map((shift) => {
      const loomNumber = `L-${shift.machine}`;
      const existing = loomsByNumber.get(loomNumber);
      const loomData = {
        loom_number: loomNumber,
        factory_id: factoryId,
        status: shift.status,
        rpm: shift.speed,
        efficiency: shift.efficiency,
        current_picks: shift.picks,
        target_picks: 500000,
        is_active: true,
        last_online: new Date()
      };

      return existing
        ? Loom.findByIdAndUpdate(existing._id, loomData)
        : Loom.create(loomData);
    }));
  } catch (err) {
    console.error('Error syncing looms table:', err.message);
  }

  return currentShifts;
}

module.exports = {
  parseJSON,
  cleanArticle,
  getshifttime,
  clearShiftSettingsCache,
  getLatestDocument,
  getParsedShifts,
  getAirconData,
  getOrderData,
  getLongStopsData,
  syncLoomsTable
};
