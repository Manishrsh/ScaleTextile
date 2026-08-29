require('dotenv').config();
const db = require('./db');
const Loom = require('./models/Loom.model');
const LoomLog = require('./models/LoomLog.model');
const PowerLog = require('./models/PowerLog.model');
const HumidityLog = require('./models/HumidityLog.model');
const Compressor = require('./models/Compressor.model');
const CompressorLog = require('./models/CompressorLog.model');
const Employee = require('./models/Employee.model');
const Alert = require('./models/Alert.model');
const Factory = require('./models/Factory.model');

async function simulateData() {
  try {
    await db.initSchema();

    const factory = await Factory.findOne({ code: 'DEMO_FACTORY' });
    if (!factory) {
      console.error('Factory not found. Run seed.js first.');
      process.exit(1);
    }

    console.log('\n🏭 Creating Demo Data...\n');

    // Create Looms
    console.log('Creating looms...');
    await db.query('DELETE FROM looms WHERE factory_id = $1', [factory.id]);
    const looms = [];
    for (let i = 1; i <= 20; i++) {
      const status = i <= 15 ? 'running' : i <= 18 ? 'stopped' : 'offline';
      const loom = await Loom.create({
        loom_number: `L-${String(i).padStart(3, '0')}`,
        factory_id: factory.id,
        status,
        rpm: status === 'running' ? 250 + Math.random() * 50 : 0,
        efficiency: status === 'running' ? 80 + Math.random() * 15 : 0,
        current_picks: Math.floor(Math.random() * 10000),
        target_picks: 50000,
        is_active: true,
        last_online: new Date()
      });
      looms.push(loom);
    }
    console.log(`✓ Created ${looms.length} looms`);

    // Create Loom Logs (last 24 hours, 2-min intervals)
    console.log('Creating loom logs...');
    await db.query('DELETE FROM loom_logs WHERE factory_id = $1', [factory.id]);
    const now = Date.now();

    for (const loom of looms) {
      for (let i = 0; i < 50; i++) { // Optimized batch count for fast simulation
        const timestamp = new Date(now - i * 15 * 60 * 1000);
        const hour = timestamp.getHours();
        const shift = hour < 8 ? 'C' : hour < 16 ? 'A' : 'B';

        await LoomLog.create({
          loom_id: loom.id,
          factory_id: factory.id,
          timestamp,
          status: loom.status === 'offline' ? 'offline' : (Math.random() > 0.15 ? 'running' : 'stopped'),
          rpm: loom.status === 'running' ? 240 + Math.random() * 40 : 0,
          picks: Math.floor(Math.random() * 100),
          efficiency: loom.status === 'running' ? 75 + Math.random() * 20 : 0,
          shift,
          stop_reason: Math.random() > 0.8 ? ['warp_break', 'filling_break', 'maintenance'][Math.floor(Math.random() * 3)] : null
        });
      }
    }
    console.log('✓ Created loom logs');

    // Create Power Logs
    console.log('Creating power logs...');
    await db.query('DELETE FROM power_logs WHERE factory_id = $1', [factory.id]);
    for (let i = 0; i < 48; i++) { // 24 hours, every 30 min
      const timestamp = new Date(now - i * 30 * 60 * 1000);
      await PowerLog.create({
        factory_id: factory.id,
        timestamp,
        phase_r: { voltage: 230 + Math.random() * 10, current: 50 + Math.random() * 20, power_factor: 0.85 + Math.random() * 0.1 },
        phase_y: { voltage: 228 + Math.random() * 12, current: 48 + Math.random() * 22, power_factor: 0.83 + Math.random() * 0.12 },
        phase_b: { voltage: 232 + Math.random() * 8, current: 52 + Math.random() * 18, power_factor: 0.86 + Math.random() * 0.09 },
        frequency: 50 + Math.random() * 0.5,
        total_kwh: 100 + Math.random() * 50,
        shift: timestamp.getHours() < 8 ? 'C' : timestamp.getHours() < 16 ? 'A' : 'B'
      });
    }
    console.log('✓ Created power logs');

    // Create Humidity Logs
    console.log('Creating humidity logs...');
    await db.query('DELETE FROM humidity_logs WHERE factory_id = $1', [factory.id]);
    for (let i = 0; i < 48; i++) {
      const timestamp = new Date(now - i * 30 * 60 * 1000);
      await HumidityLog.create({
        factory_id: factory.id,
        timestamp,
        humidity: 55 + Math.random() * 10,
        temperature: 24 + Math.random() * 4,
        sensor_id: 'H-01',
        location: 'Main Floor'
      });
    }
    console.log('✓ Created humidity logs');

    // Create Compressors
    console.log('Creating compressors...');
    await db.query('DELETE FROM compressors WHERE factory_id = $1', [factory.id]);
    const compressorData = [
      { compressor_number: 'C-01', status: 'running', current_pressure: 7.2, target_pressure: 7.5, runtime_hours: 1240 },
      { compressor_number: 'C-02', status: 'running', current_pressure: 7.4, target_pressure: 7.5, runtime_hours: 980 },
      { compressor_number: 'C-03', status: 'stopped', current_pressure: 0, target_pressure: 7.5, runtime_hours: 1580 }
    ];
    for (let c of compressorData) {
      await Compressor.create({ ...c, factory_id: factory.id, is_active: true });
    }
    console.log('✓ Created compressors');

    // Create Employees
    console.log('Creating employees...');
    await db.query('DELETE FROM employees WHERE factory_id = $1', [factory.id]);
    for (let i = 1; i <= 25; i++) {
      await Employee.create({
        employee_id: `EMP-${String(i).padStart(4, '0')}`,
        name: `Employee ${i}`,
        factory_id: factory.id,
        type: i <= 20 ? 'weaver' : 'supervisor',
        shift: ['A', 'B', 'C'][i % 3],
        is_active: true,
        hired_date: new Date(2024, 0, 1)
      });
    }
    console.log('✓ Created employees');

    // Create Alerts
    console.log('Creating alerts...');
    await db.query('DELETE FROM alerts WHERE factory_id = $1', [factory.id]);
    const alertData = [
      { type: 'machine_offline', severity: 'high', message: 'Loom L-019 has been offline for 30 minutes' },
      { type: 'power_imbalance', severity: 'medium', message: 'Phase Y voltage imbalance detected: 12%' },
      { type: 'humidity_threshold', severity: 'low', message: 'Humidity below threshold: 48%' }
    ];
    for (let a of alertData) {
      await Alert.create({ ...a, factory_id: factory.id, is_resolved: false, created_at: new Date() });
    }
    console.log('✓ Created alerts');

    console.log('\n✅ Demo data simulation complete!\n');
    process.exit(0);
  } catch (error) {
    console.error('Error simulating data:', error);
    process.exit(1);
  }
}

simulateData();
