require('dotenv').config();
const mongoose = require('mongoose');
const Loom = require('./models/Loom.model');
const LoomLog = require('./models/LoomLog.model');
const PowerLog = require('./models/PowerLog.model');
const HumidityLog = require('./models/HumidityLog.model');
const Compressor = require('./models/Compressor.model');
const CompressorLog = require('./models/CompressorLog.model');
const Employee = require('./models/Employee.model');
const Alert = require('./models/Alert.model');
const Factory = require('./models/Factory.model');

const MONGO_URL = process.env.MONGO_URL;
const DB_NAME = process.env.DB_NAME;

async function simulateData() {
  try {
    await mongoose.connect(MONGO_URL, { dbName: DB_NAME });
    console.log('Connected to MongoDB');

    const factory = await Factory.findOne({ code: 'DEMO_FACTORY' });
    if (!factory) {
      console.error('Factory not found');
      process.exit(1);
    }

    console.log('\n🏭 Creating Demo Data...\n');

    // Create Looms
    console.log('Creating looms...');
    const loomData = [];
    for (let i = 1; i <= 20; i++) {
      const status = i <= 15 ? 'running' : i <= 18 ? 'stopped' : 'offline';
      loomData.push({
        loom_number: `L-${String(i).padStart(3, '0')}`,
        factory_id: factory._id,
        status,
        rpm: status === 'running' ? 250 + Math.random() * 50 : 0,
        efficiency: status === 'running' ? 80 + Math.random() * 15 : 0,
        current_picks: Math.floor(Math.random() * 10000),
        target_picks: 50000,
        is_active: true,
        last_online: new Date()
      });
    }
    await Loom.deleteMany({ factory_id: factory._id });
    const looms = await Loom.insertMany(loomData);
    console.log(`✓ Created ${looms.length} looms`);

    // Create Loom Logs (last 24 hours, 2-min intervals)
    console.log('Creating loom logs...');
    const loomLogs = [];
    const now = new Date();
    const shifts = ['A', 'B', 'C'];
    
    for (const loom of looms) {
      for (let i = 0; i < 720; i++) { // 24 hours * 30 logs per hour
        const timestamp = new Date(now - i * 2 * 60 * 1000);
        const hour = timestamp.getHours();
        const shift = hour < 8 ? 'C' : hour < 16 ? 'A' : 'B';
        
        loomLogs.push({
          loom_id: loom._id,
          factory_id: factory._id,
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
    await LoomLog.deleteMany({ factory_id: factory._id });
    await LoomLog.insertMany(loomLogs);
    console.log(`✓ Created ${loomLogs.length} loom logs`);

    // Create Power Logs
    console.log('Creating power logs...');
    const powerLogs = [];
    for (let i = 0; i < 288; i++) { // 24 hours, every 5 min
      const timestamp = new Date(now - i * 5 * 60 * 1000);
      powerLogs.push({
        factory_id: factory._id,
        timestamp,
        phase_r: { voltage: 230 + Math.random() * 10, current: 50 + Math.random() * 20, power_factor: 0.85 + Math.random() * 0.1 },
        phase_y: { voltage: 228 + Math.random() * 12, current: 48 + Math.random() * 22, power_factor: 0.83 + Math.random() * 0.12 },
        phase_b: { voltage: 232 + Math.random() * 8, current: 52 + Math.random() * 18, power_factor: 0.86 + Math.random() * 0.09 },
        frequency: 50 + Math.random() * 0.5,
        total_kwh: 100 + Math.random() * 50,
        shift: timestamp.getHours() < 8 ? 'C' : timestamp.getHours() < 16 ? 'A' : 'B'
      });
    }
    await PowerLog.deleteMany({ factory_id: factory._id });
    await PowerLog.insertMany(powerLogs);
    console.log(`✓ Created ${powerLogs.length} power logs`);

    // Create Humidity Logs
    console.log('Creating humidity logs...');
    const humidityLogs = [];
    for (let i = 0; i < 288; i++) {
      const timestamp = new Date(now - i * 5 * 60 * 1000);
      humidityLogs.push({
        factory_id: factory._id,
        timestamp,
        humidity: 55 + Math.random() * 10,
        temperature: 24 + Math.random() * 4,
        sensor_id: 'H-01',
        location: 'Main Floor'
      });
    }
    await HumidityLog.deleteMany({ factory_id: factory._id });
    await HumidityLog.insertMany(humidityLogs);
    console.log(`✓ Created ${humidityLogs.length} humidity logs`);

    // Create Compressors
    console.log('Creating compressors...');
    const compressorData = [
      { compressor_number: 'C-01', status: 'running', current_pressure: 7.2, target_pressure: 7.5, runtime_hours: 1240 },
      { compressor_number: 'C-02', status: 'running', current_pressure: 7.4, target_pressure: 7.5, runtime_hours: 980 },
      { compressor_number: 'C-03', status: 'stopped', current_pressure: 0, target_pressure: 7.5, runtime_hours: 1580 }
    ];
    await Compressor.deleteMany({ factory_id: factory._id });
    const compressors = await Compressor.insertMany(
      compressorData.map(c => ({ ...c, factory_id: factory._id, is_active: true }))
    );
    console.log(`✓ Created ${compressors.length} compressors`);

    // Create Employees
    console.log('Creating employees...');
    const employeeData = [];
    for (let i = 1; i <= 25; i++) {
      employeeData.push({
        employee_id: `EMP-${String(i).padStart(4, '0')}`,
        name: `Employee ${i}`,
        factory_id: factory._id,
        type: i <= 20 ? 'weaver' : 'supervisor',
        shift: ['A', 'B', 'C'][i % 3],
        is_active: true,
        hired_date: new Date(2024, 0, 1)
      });
    }
    await Employee.deleteMany({ factory_id: factory._id });
    const employees = await Employee.insertMany(employeeData);
    console.log(`✓ Created ${employees.length} employees`);

    // Create Alerts
    console.log('Creating alerts...');
    const alertData = [
      { type: 'machine_offline', severity: 'high', message: 'Loom L-019 has been offline for 30 minutes' },
      { type: 'power_imbalance', severity: 'medium', message: 'Phase Y voltage imbalance detected: 12%' },
      { type: 'humidity_threshold', severity: 'low', message: 'Humidity below threshold: 48%' }
    ];
    await Alert.deleteMany({ factory_id: factory._id });
    await Alert.insertMany(
      alertData.map(a => ({ ...a, factory_id: factory._id, is_resolved: false, created_at: new Date() }))
    );
    console.log(`✓ Created ${alertData.length} alerts`);

    console.log('\n✅ Demo data simulation complete!\n');
    await mongoose.connection.close();
  } catch (error) {
    console.error('Error simulating data:', error);
    process.exit(1);
  }
}

simulateData();
