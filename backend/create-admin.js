require('dotenv').config();
const db = require('./db');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const User = require('./models/User.model');
const Role = require('./models/Role.model');
const Factory = require('./models/Factory.model');

async function createAdmin() {
  try {
    await db.initSchema();

    // Get Factory Admin role
    const factoryAdminRole = await Role.findOne({ name: 'Factory Admin' });
    if (!factoryAdminRole) {
      console.error('Factory Admin role not found. Run seed.js first.');
      process.exit(1);
    }

    // Get demo factory
    const factory = await Factory.findOne({ code: 'DEMO_FACTORY' });
    if (!factory) {
      console.error('Demo factory not found. Run seed.js first.');
      process.exit(1);
    }

    // Check if admin already exists
    const existingAdmin = await User.findOne({ email: 'scalesoft@gmail.com' });
    if (existingAdmin) {
      console.log('Admin user already exists');
      process.exit(0);
    }

    // Hash password
    const hashedPassword = await bcrypt.hash('ScaleSoft@2004', 10);

    // Create admin user
    const userId = `user_${crypto.randomBytes(6).toString('hex')}`;
    await User.create({
      user_id: userId,
      email: 'scalesoft@gmail.com',
      password: hashedPassword,
      name: 'ScaleSoft Admin',
      role_id: factoryAdminRole.id,
      factory_id: factory.id,
      is_active: true
    });

    console.log('✓ Admin user created successfully');
    console.log('  Email: scalesoft@gmail.com');
    console.log('  Password: ScaleSoft@2004');
    console.log('  Role: Factory Admin');
    console.log('  Factory:', factory.name);

    process.exit(0);
  } catch (error) {
    console.error('Error creating admin:', error);
    process.exit(1);
  }
}

createAdmin();
