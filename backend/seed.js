require('dotenv').config();
const mongoose = require('mongoose');
const Role = require('./models/Role.model');
const Factory = require('./models/Factory.model');

const MONGO_URL = process.env.MONGO_URL;
const DB_NAME = process.env.DB_NAME;

async function seed() {
  try {
    await mongoose.connect(MONGO_URL, { dbName: DB_NAME });
    console.log('Connected to MongoDB');

    // Create roles
    const roles = [
      {
        name: 'SaaS Owner',
        permissions: {
          menus: ['Dashboard', 'Loom Monitoring', 'Power Monitoring', 'H-Plant Monitoring', 'Compressor Monitoring', 'Analytics', 'Order/Beam/Warp', 'Transactions', 'Reports', 'Settings'],
          apis: ['*']
        },
        description: 'Full system access'
      },
      {
        name: 'Factory Admin',
        permissions: {
          menus: ['Dashboard', 'Loom Monitoring', 'Power Monitoring', 'H-Plant Monitoring', 'Compressor Monitoring', 'Analytics', 'Order/Beam/Warp', 'Transactions', 'Reports', 'Settings'],
          apis: ['dashboard.*', 'looms.*', 'power.*', 'hplant.*', 'compressors.*', 'analytics.*', 'orders.*', 'transactions.*', 'reports.*', 'settings.*']
        },
        description: 'Factory-level admin access'
      },
      {
        name: 'Supervisor',
        permissions: {
          menus: ['Dashboard', 'Loom Monitoring', 'Power Monitoring', 'H-Plant Monitoring', 'Compressor Monitoring', 'Analytics', 'Transactions', 'Reports'],
          apis: ['dashboard.*', 'looms.view', 'looms.update', 'power.*', 'hplant.*', 'compressors.*', 'analytics.*', 'transactions.view', 'reports.*']
        },
        description: 'Supervisor access'
      },
      {
        name: 'Weaver',
        permissions: {
          menus: ['Dashboard', 'Loom Monitoring'],
          apis: ['dashboard.view', 'looms.view']
        },
        description: 'Weaver access - own loom only'
      }
    ];

    for (const roleData of roles) {
      await Role.findOneAndUpdate(
        { name: roleData.name },
        roleData,
        { upsert: true, new: true }
      );
      console.log(`✓ Created/Updated role: ${roleData.name}`);
    }

    // Create demo factory
    const factory = await Factory.findOneAndUpdate(
      { code: 'DEMO_FACTORY' },
      {
        name: 'Demo Textile Factory',
        code: 'DEMO_FACTORY',
        location: 'Demo Location',
        total_looms: 0,
        total_employees: 0,
        is_active: true
      },
      { upsert: true, new: true }
    );
    console.log(`✓ Created/Updated demo factory: ${factory.name}`);

    console.log('\nSeed data created successfully!');
    await mongoose.connection.close();
  } catch (error) {
    console.error('Seed error:', error);
    process.exit(1);
  }
}

seed();
