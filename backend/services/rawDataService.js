const RawData = require('../models/RawData.model');
const Loom = require('../models/Loom.model');
const db = require('../db');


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

async function getLatestDocument() {
  const res = await db.query('SELECT * FROM raw_data ORDER BY id DESC LIMIT 1');
  return res.rows[0] ? { ...res.rows[0], _id: res.rows[0].id } : null;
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
      const dStr = String(filters.date).trim();
      const dClean = dStr.replace(/-/g, '');

      let sql = `
        SELECT *
        FROM raw_data
        WHERE (
          date = $1
          OR date = $2
          OR shifts::text LIKE '%' || $1 || '%'
          OR shifts::text LIKE '%' || $2 || '%'
        )
      `;

      const params = [dStr, dClean];

      /*
       * If shift window is provided, filter by time also.
       *
       * Example:
       * Shift B = 14:00 to 22:00
       */
      if (
        filters.shift_window &&
        filters.shift_window.start &&
        filters.shift_window.end
      ) {
        sql += `
          AND (
            time >= $3
            AND time < $4
          )
        `;

        params.push(
          filters.shift_window.start,
          filters.shift_window.end
        );
      }

      sql += `
        ORDER BY id DESC
        LIMIT 200
      `;

      console.log("=================================");
      console.log("GET PARSED SHIFTS");
      console.log("Filters:", JSON.stringify(filters, null, 2));
      console.log("SQL:", sql);
      console.log("Params:", params);
      console.log("=================================");

      const res = await db.query(sql, params);

      docs = res.rows.map(r => ({
        ...r,
        _id: r.id
      }));

      console.log("Postgres rows:", docs.length);

    } else if (filters.start_date || filters.end_date) {

      const start = filters.start_date
        ? String(filters.start_date)
        : '1970-01-01';

      const end = filters.end_date
        ? String(filters.end_date)
        : '2099-12-31';

      const sql = `
        SELECT *
        FROM raw_data
        WHERE (
          date >= $1
          AND date <= $2
        )
        OR date = ''
        OR date IS NULL
        ORDER BY id DESC
        LIMIT 200
      `;

      const res = await db.query(sql, [start, end]);

      docs = res.rows.map(r => ({
        ...r,
        _id: r.id
      }));

    } else {

      const res = await db.query(`
        SELECT *
        FROM raw_data
        ORDER BY id DESC
        LIMIT 1
      `);

      docs = res.rows.map(r => ({
        ...r,
        _id: r.id
      }));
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

  let shiftSettings = null;

  try {
    const Settings = require('../models/Settings.model');

    const settingsDoc = await Settings.findOne(
      filters.factory_id
        ? { factory_id: filters.factory_id }
        : {}
    );

    if (settingsDoc?.shift_timings) {
      shiftSettings = settingsDoc.shift_timings;
    }

  } catch (e) {
    console.error(
      'Failed to load settings in rawDataService:',
      e
    );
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


  console.log(
    "Final parsed shifts:",
    mapped.length
  );

  return mapped;
}


async function getshifttime(shift, factory_id) {
  try {
    let sql = `SELECT shift_timings FROM settings ORDER BY id DESC LIMIT 1`;
    let params = [];
    if (factory_id) {
      sql = `SELECT shift_timings FROM settings WHERE factory_id = $1 ORDER BY id DESC LIMIT 1`;
      params = [factory_id];
    }
    const result = await db.query(sql, params);
    if (result.rows[0]?.shift_timings) {
      return result.rows[0].shift_timings;
    }
    return {
      shift_a: { name: 'Shift A', start: '06:00', end: '14:00' },
      shift_b: { name: 'Shift B', start: '14:00', end: '22:00' },
      shift_c: { name: 'Shift C', start: '22:00', end: '06:00' }
    };
  } catch (error) {
    console.error('Get shift time error:', error);
    return {
      shift_a: { name: 'Shift A', start: '06:00', end: '14:00' },
      shift_b: { name: 'Shift B', start: '14:00', end: '22:00' },
      shift_c: { name: 'Shift C', start: '22:00', end: '06:00' }
    };
  }
}

async function getAirconData() {
  const latest = await getLatestDocument();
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

async function getOrderData() {
  const latest = await getLatestDocument();
  if (!latest) return [];

  const ordersRaw = parseJSON(latest.order);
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

    if (filters.date) {
      const dStr = String(filters.date).trim();
      const dClean = dStr.replace(/-/g, '');

      const sql = `
        SELECT *
        FROM raw_data
        WHERE (
          date = $1
          OR date = $2
          OR long_stops::text LIKE '%' || $1 || '%'
          OR long_stops::text LIKE '%' || $2 || '%'
        )
        AND long_stops IS NOT NULL AND long_stops::text != '[]' AND long_stops::text != '' AND long_stops::text != 'null'
        ORDER BY id DESC
        LIMIT 50
      `;

      const res = await db.query(sql, [
        dStr,
        dClean
      ]);

      docs = res.rows.map(row => ({
        ...row,
        _id: row.id
      }));

      /*
       * If no rows found with long_stops data,
       * fetch date rows anyway.
       */
      if (!docs.length) {
        const fallbackSql = `
          SELECT *
          FROM raw_data
          WHERE (
            date = $1
            OR date = $2
            OR long_stops::text LIKE '%' || $1 || '%'
            OR long_stops::text LIKE '%' || $2 || '%'
          )
          ORDER BY id DESC
          LIMIT 50
        `;

        const fallbackRes = await db.query(
          fallbackSql,
          [dStr, dClean]
        );

        docs = fallbackRes.rows.map(row => ({
          ...row,
          _id: row.id
        }));
      }

    } else {

      const sql = `
        SELECT *
        FROM raw_data
        WHERE long_stops IS NOT NULL AND long_stops::text != '[]' AND long_stops::text != '' AND long_stops::text != 'null'
        ORDER BY id DESC
        LIMIT 50
      `;

      const res = await db.query(sql);

      docs = res.rows.map(row => ({
        ...row,
        _id: row.id
      }));
    }

    console.log(
      "Long stops PostgreSQL rows:",
      docs.length
    );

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


  console.log(
    "Total parsed long stops:",
    allLongStops.length
  );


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


  /*
   * ---------------------------------------------------------
   * DEBUG
   * ---------------------------------------------------------
   */

  console.log(
    "Final long stops:",
    mapped.length
  );

  console.log(
    "Long stop filter:",
    JSON.stringify(
      {
        date: filters.date,
        shift: filters.shift,
        shift_window:
          filters.shift_window,
        machine: filters.machine
      },
      null,
      2
    )
  );


  return mapped;
}

async function syncLoomsTable(factoryId) {
  try {
    const currentShifts = await getParsedShifts({ nr: 'Current' });
    if (!currentShifts.length) return;

    for (const shift of currentShifts) {
      const loomNumber = `L-${shift.machine}`;
      const existing = await Loom.findOne({ factory_id: factoryId, loom_number: loomNumber });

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

      if (existing) {
        await Loom.findByIdAndUpdate(existing._id, loomData);
      } else if (factoryId) {
        await Loom.create(loomData);
      }
    }
  } catch (err) {
    console.error('Error syncing looms table:', err.message);
  }
}

module.exports = {
  parseJSON,
  cleanArticle,
  getshifttime,
  getLatestDocument,
  getParsedShifts,
  getAirconData,
  getOrderData,
  getLongStopsData,
  syncLoomsTable
};
