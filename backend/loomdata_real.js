/**
 * generate_raw_data.js
 * ------------------------------------------------------------
 * 1 mahinyacha (30 divas) loom-monitoring data generate karun
 * MongoDB च्या "raw_data" collection मध्ये insert karnyasathi script.
 *
 * FORMAT: exact same ahe jasa tumchya 3 sample files madhe hota
 *   { aircon, shifts, long_stops, wop, order, date, time }
 * Fakt VALUES badalltat (realistic random walk), format tasach rahato -
 * म्हणजे aircon/shifts/long_stops/wop/order he ajunhi JSON.stringify
 * kelele STRINGS asतात (double-encoded), sample files sarkhe.
 *
 * FREQUENCY: dar 5 min la 1 record -> 1 divas madhe 288 records
 *            30 divas x 288 = 8640 records total
 *
 * USAGE:
 *   npm install mongodb
 *   MONGODB_URI="mongodb://localhost:27017" \
 *   MONGODB_DB="loom_monitoring" \
 *   node generate_raw_data.js
 *
 * Optional env vars:
 *   START_DATE=2026-02-25   (default: day after last sample = 2026-02-25)
 *   DAYS=30                 (kiti divas cha data pahije)
 *   INTERVAL_MIN=5          (data frequency in minutes)
 *   BATCH_SIZE=288          (kiti records ekdum insertMany karaycha)
 * ------------------------------------------------------------
 */

const { Pool } = require("pg");

// ---------------------- CONFIG ----------------------
const PGHOST = process.env.PGHOST || "212.2.240.97";
const PGPORT = parseInt(process.env.PGPORT || "5432", 10);
const PGUSER = process.env.PGUSER || "admin";
const PGPASSWORD = process.env.PGPASSWORD || "ScalesoftDB";
const PGDATABASE = process.env.PGDATABASE || "scaletextile";
const TABLE_NAME = process.env.TABLE_NAME || "raw_data";

const START_DATE = process.env.START_DATE || "2026-12-13"; // YYYY-MM-DD
const DAYS = parseInt(process.env.DAYS || "7", 10);
const INTERVAL_MIN = parseInt(process.env.INTERVAL_MIN || "5", 10);
const BATCH_SIZE = parseInt(process.env.BATCH_SIZE || "288", 10);

// 20 machines observed in sample data (serial 1..20, machine "01".."20")
const MACHINE_SERIALS = Array.from({ length: 20 }, (_, i) => i + 1);
// aircon sample only reports a subset of machines (matches original file)
const AIRCON_SERIALS = [1, 2, 3, 4, 5, 6, 11, 12, 13, 14, 16];
const ARTICLES = [
  "surve",
  "Undefined",
  "Govind",
  "master",
  "5520",
  "surve%2072",
  "RMTF",
  "378",
  "72",
];
const SHIFTS = ["A", "B", "C"]; // 8hr shifts: A=06-14, B=14-22, C=22-06
const NR_VALUES = ["Current", -1, -2, -3, -4, -5, -6, -7];

// ---------------------- HELPERS ----------------------
function pad2(n) {
  return String(n).padStart(2, "0");
}

function fmtDateYYYYMMDD(d) {
  return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`;
}

function fmtDateDashed(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function fmtTimeHHMMSS(d) {
  return `${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;
}

function fmtTimeColon(d) {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randFloat(min, max, decimals = 1) {
  const v = Math.random() * (max - min) + min;
  return v.toFixed(decimals);
}

// small random-walk jitter, clamps within [min,max]
function jitter(value, step, min, max) {
  let v = value + (Math.random() * 2 - 1) * step;
  if (v < min) v = min;
  if (v > max) v = max;
  return v;
}

function currentShiftFor(d) {
  const h = d.getHours();
  if (h >= 6 && h < 14) return "A";
  if (h >= 14 && h < 22) return "B";
  return "C";
}

// ---------------------- PER-MACHINE STATE ----------------------
// Har machine sathi ek "base" state thevto jyamule values divsabhar
// smoothly randomly-walk hotात, agdi random jump nahi (realistic look).
function initMachineStates() {
  const states = {};
  for (const serial of MACHINE_SERIALS) {
    states[serial] = {
      serial,
      machine: pad2(serial),
      article: ARTICLES[randInt(0, ARTICLES.length - 1)],
      efficiency: randFloat(70, 95, 2),
      speed: randInt(800, 960),
      aircon_avg: randFloat(30, 70, 1),
      // cumulative counters within current shift (reset every shift change)
      runningtime: randInt(0, 5000),
      picks: randInt(0, 80000),
      _length: randFloat(20, 60, 1),
      warp: randInt(0, 10),
      warptime: randInt(0, 1000),
      filling: randInt(0, 20),
      fillingtime: randInt(0, 1000),
      other: randInt(0, 5),
      othertime: randInt(0, 200),
      stops: randInt(0, 15),
      stopstime: randInt(0, 2000),
      lastShift: null,
      // wop / order cumulative (reset daily)
      groundlength: randFloat(100, 5000, 1),
      groundtime: randFloat(1000, 900000, 3),
      actualclothlength: randFloat(20, 400, 1),
      actualorderlength: randFloat(-5000, 5000, 1),
      setclothlength: randFloat(400, 610, 1),
      setorderlength: randFloat(5000, 9500, 1),
    };
  }
  return states;
}

// ---------------------- GENERATORS ----------------------
function generateAircon(states) {
  return AIRCON_SERIALS.map((serial) => {
    const st = states[serial];
    st.aircon_avg = jitter(parseFloat(st.aircon_avg), 1.5, 20, 75).toFixed(1);
    return {
      actual: null,
      article: null,
      average: st.aircon_avg,
      machine: st.machine,
      serial,
      warning: null,
    };
  });
}

function generateShiftRecord(st, nr, tickDate, dashedDateOverride, shiftOverride) {
  // walk core metrics a little each tick
  st.efficiency = jitter(parseFloat(st.efficiency), 1.2, 45, 98).toFixed(2);
  st.speed = Math.round(jitter(st.speed, 8, 750, 970));
  st.runningtime += randInt(280, 300); // ~ +5 min worth of seconds, minus stoppages
  st.picks += randInt(4000, 5200);
  st.warp += Math.random() < 0.1 ? randInt(0, 2) : 0;
  st.warptime += randInt(0, 90);
  st.filling += Math.random() < 0.15 ? randInt(0, 2) : 0;
  st.fillingtime += randInt(0, 60);
  st.other += Math.random() < 0.05 ? 1 : 0;
  st.othertime += randInt(0, 20);
  st.stops += Math.random() < 0.2 ? randInt(0, 2) : 0;
  st.stopstime += randInt(0, 120);
  st._length = jitter(parseFloat(st._length), 2, 20, 220).toFixed(1);

  const runningtime = st.runningtime;
  const totalCmpxBase = runningtime + st.stopstime || 1;

  return {
    date: dashedDateOverride,
    efficiency: st.efficiency,
    speed: st.speed,
    runningtime,
    picks: st.picks,
    bobbin: 0,
    bobbincmpx: "0.00",
    bobbintime: 0,
    filling: st.filling,
    fillingcmpx: ((st.fillingtime / totalCmpxBase) * 100).toFixed(2),
    fillingtime: st.fillingtime,
    hand: null,
    handcmpx: null,
    handtime: null,
    _length: st._length,
    machine: st.machine,
    nr,
    other: st.other,
    othercmpx: ((st.othertime / totalCmpxBase) * 100).toFixed(2),
    othertime: st.othertime,
    serial: st.serial,
    shift: shiftOverride,
    starts: null,
    time: fmtTimeColon(tickDate),
    warp: st.warp,
    warpcmpx: ((st.warptime / totalCmpxBase) * 100).toFixed(2),
    warptime: st.warptime,
    stops: st.stops,
    stopscmpx: ((st.stopstime / totalCmpxBase) * 100).toFixed(2),
    stopstime: st.stopstime,
    weavereff: st.efficiency,
    running_efficiency: st.efficiency,
    article: st.article,
  };
}

function generateShifts(states, tickDate) {
  const records = [];
  const dashedToday = fmtDateDashed(tickDate);
  const shiftToday = currentShiftFor(tickDate);

  // reset per-shift cumulative counters when shift changes
  for (const serial of MACHINE_SERIALS) {
    const st = states[serial];
    if (st.lastShift !== shiftToday) {
      st.runningtime = randInt(0, 400);
      st.picks = randInt(0, 6000);
      st.warp = randInt(0, 3);
      st.warptime = randInt(0, 200);
      st.filling = randInt(0, 5);
      st.fillingtime = randInt(0, 300);
      st.other = randInt(0, 2);
      st.othertime = randInt(0, 50);
      st.stops = randInt(0, 5);
      st.stopstime = randInt(0, 400);
      st.lastShift = shiftToday;
    }
  }

  for (const serial of MACHINE_SERIALS) {
    const st = states[serial];
    // "Current" shift record
    records.push(
      generateShiftRecord(st, "Current", tickDate, dashedToday, shiftToday)
    );

    // historical shift records (-1 .. -7): synthetic but same shape,
    // walk further back in time / shift rotation for date+shift labels
    let backDate = new Date(tickDate);
    let shiftIdx = SHIFTS.indexOf(shiftToday);
    for (let i = 1; i <= 7; i++) {
      shiftIdx -= 1;
      if (shiftIdx < 0) {
        shiftIdx = SHIFTS.length - 1;
        backDate = new Date(backDate.getTime() - 24 * 60 * 60 * 1000);
      }
      const histState = {
        efficiency: randFloat(45, 98, 2),
        speed: randInt(750, 970),
        runningtime: randInt(14000, 25000),
        picks: randInt(200000, 400000),
        _length: randFloat(90, 220, 1),
        warp: randInt(0, 30),
        warptime: randInt(0, 4000),
        filling: randInt(0, 50),
        fillingtime: randInt(0, 3500),
        other: randInt(0, 6),
        othertime: randInt(0, 600),
        stops: randInt(5, 60),
        stopstime: randInt(500, 7000),
        machine: st.machine,
        serial: st.serial,
        article: st.article,
      };
      const totalCmpxBase =
        histState.runningtime + histState.stopstime || 1;
      records.push({
        date: fmtDateDashed(backDate),
        efficiency: histState.efficiency,
        speed: histState.speed,
        runningtime: histState.runningtime,
        picks: histState.picks,
        bobbin: 0,
        bobbincmpx: "0.00",
        bobbintime: 0,
        filling: histState.filling,
        fillingcmpx: ((histState.fillingtime / totalCmpxBase) * 100).toFixed(2),
        fillingtime: histState.fillingtime,
        hand: null,
        handcmpx: null,
        handtime: null,
        _length: histState._length,
        machine: histState.machine,
        nr: -i,
        other: histState.other,
        othercmpx: ((histState.othertime / totalCmpxBase) * 100).toFixed(2),
        othertime: histState.othertime,
        serial: histState.serial,
        shift: SHIFTS[shiftIdx],
        starts: null,
        time: fmtTimeColon(tickDate),
        warp: histState.warp,
        warpcmpx: ((histState.warptime / totalCmpxBase) * 100).toFixed(2),
        warptime: histState.warptime,
        stops: histState.stops,
        stopscmpx: ((histState.stopstime / totalCmpxBase) * 100).toFixed(2),
        stopstime: histState.stopstime,
        weavereff: histState.efficiency,
        running_efficiency: histState.efficiency,
        article: histState.article,
      });
    }
  }
  return records;
}

function generateLongStops(tickDate) {
  const count = randInt(20, 140); // varies day to day, like sample (140 in one file)
  const records = [];
  for (let i = 0; i < count; i++) {
    const serial = MACHINE_SERIALS[randInt(0, MACHINE_SERIALS.length - 1)];
    const daysBack = randInt(0, 1);
    const evDate = new Date(tickDate.getTime() - daysBack * 24 * 60 * 60 * 1000);
    const startH = randInt(0, 23);
    const startM = randInt(0, 59);
    const startS = randInt(0, 59);
    const start = new Date(evDate);
    start.setHours(startH, startM, startS, 0);
    const durationMin = randInt(5, 20);
    const end = new Date(start.getTime() + durationMin * 60 * 1000);
    records.push({
      serial,
      date: fmtDateDashed(evDate),
      shift: currentShiftFor(start),
      start_time: `${fmtDateDashed(start)} ${fmtTimeColon(start)}`,
      end_time: `${fmtDateDashed(end)} ${fmtTimeColon(end)}`,
      stops_duration: durationMin,
    });
  }
  return records;
}

function generateWop(states, tickDate) {
  const dashed = fmtDateDashed(tickDate);
  return MACHINE_SERIALS.map((serial) => {
    const st = states[serial];
    st.groundlength = jitter(parseFloat(st.groundlength), 15, -8000, 8000);
    st.groundtime = jitter(parseFloat(st.groundtime), 5000, 0, 950000);
    return {
      article: st.article,
      enabled: 1,
      fancylength: null,
      fancytime: null,
      groundlength: st.groundlength.toFixed(1),
      groundtime: parseFloat(st.groundtime.toFixed(3)),
      leftlength: null,
      lefttime: null,
      machine: st.machine,
      rightlength: null,
      righttime: null,
      serial,
    };
  });
}

function generateOrder(states) {
  return MACHINE_SERIALS.map((serial) => {
    const st = states[serial];
    st.actualclothlength = jitter(parseFloat(st.actualclothlength), 10, 0, 650);
    st.actualorderlength = jitter(parseFloat(st.actualorderlength), 20, -8000, 8000);
    return {
      actualclothlength: st.actualclothlength.toFixed(1),
      actualorderlength: st.actualorderlength.toFixed(1),
      article: st.article,
      machine: st.machine,
      serial,
      setclothlength: st.setclothlength,
      setorderlength: st.setorderlength,
      stopmode: null,
      units: "Meters",
    };
  });
}

function generateRecord(states, tickDate) {
  const aircon = generateAircon(states);
  const shifts = generateShifts(states, tickDate);
  const long_stops = generateLongStops(tickDate);
  const wop = generateWop(states, tickDate);
  const order = generateOrder(states);

  // IMPORTANT: same format as original files -> sub-arrays are
  // JSON-stringified (double-encoded), not native arrays.
  return {
    aircon: JSON.stringify(aircon),
    shifts: JSON.stringify(shifts),
    long_stops: JSON.stringify(long_stops),
    wop: JSON.stringify(wop),
    order: JSON.stringify(order),
    date: fmtDateYYYYMMDD(tickDate),
    time: fmtTimeHHMMSS(tickDate),
  };
}

// ---------------------- MAIN ----------------------
async function main() {
  const pool = new Pool({
    host: PGHOST,
    port: PGPORT,
    user: PGUSER,
    password: PGPASSWORD,
    database: PGDATABASE,
  });

  const client = await pool.connect();

  try {
    // Create table if it doesn't exist
    await client.query(`
      CREATE TABLE IF NOT EXISTS ${TABLE_NAME} (
        id SERIAL PRIMARY KEY,
        date VARCHAR(20),
        time VARCHAR(20),
        aircon TEXT,
        shifts TEXT,
        long_stops TEXT,
        wop TEXT,
        order_data TEXT,
        created_at TIMESTAMP DEFAULT NOW(),
        UNIQUE(date, time)
      )
    `);

    // Make the upsert target valid on existing databases.
    // CREATE TABLE ... IF NOT EXISTS does not retrofit constraints, so we
    // ensure a unique index exists before using ON CONFLICT (date, time).
    await client.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_${TABLE_NAME}_date_time_unique
      ON ${TABLE_NAME}(date, time)
    `);

    // Create index for faster queries
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_${TABLE_NAME}_date_time ON ${TABLE_NAME}(date, time)
    `);

  const states = initMachineStates();

  const [y, m, d] = START_DATE.split("-").map(Number);
  let cursor = new Date(y, m - 1, d, 0, 0, 0, 0);

  let totalInserted = 0;
  let batch = [];

  const totalTicks = DAYS * Math.floor((24 * 60) / INTERVAL_MIN);
  console.log(
    `Generating ${totalTicks} records (${DAYS} days x ${Math.floor(
      (24 * 60) / INTERVAL_MIN
    )}/day) starting ${START_DATE} ...`
  );

    for (let i = 0; i < totalTicks; i++) {
      const record = generateRecord(states, cursor);
      batch.push(record);

      if (batch.length >= BATCH_SIZE) {
        for (const rec of batch) {
          await client.query(
            `INSERT INTO ${TABLE_NAME} (date, time, aircon, shifts, long_stops, wop, order_data)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             ON CONFLICT (date, time) DO UPDATE SET
               aircon = $3, shifts = $4, long_stops = $5, wop = $6, order_data = $7`,
            [
              rec.date,
              rec.time,
              JSON.stringify(rec.aircon),
              JSON.stringify(rec.shifts),
              JSON.stringify(rec.long_stops),
              JSON.stringify(rec.wop),
              JSON.stringify(rec.order),
            ]
          );
        }
        totalInserted += batch.length;
        console.log(`Inserted ${totalInserted}/${totalTicks}`);
        batch = [];
      }

      cursor = new Date(cursor.getTime() + INTERVAL_MIN * 60 * 1000);
    }

    if (batch.length) {
      for (const rec of batch) {
        await client.query(
          `INSERT INTO ${TABLE_NAME} (date, time, aircon, shifts, long_stops, wop, order_data)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (date, time) DO UPDATE SET
             aircon = $3, shifts = $4, long_stops = $5, wop = $6, order_data = $7`,
          [
            rec.date,
            rec.time,
            JSON.stringify(rec.aircon),
            JSON.stringify(rec.shifts),
            JSON.stringify(rec.long_stops),
            JSON.stringify(rec.wop),
            JSON.stringify(rec.order),
          ]
        );
      }
      totalInserted += batch.length;
    }

    console.log(`Done. Total inserted: ${totalInserted}`);
  } finally {
    client.release();
    await pool.end();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error("Failed:", err);
    process.exit(1);
  });
}

module.exports = { initMachineStates, generateRecord, main }
