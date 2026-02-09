require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const User = require('./models/User.model');
const Role = require('./models/Role.model');
const Factory = require('./models/Factory.model');

const MONGO_URL = process.env.MONGO_URL;
const DB_NAME = process.env.DB_NAME;

async function createAdmin() {
  try {
    await mongoose.connect(MONGO_URL, { dbName: DB_NAME });
    console.log('Connected to MongoDB');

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
      await mongoose.connection.close();
      return;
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
      role_id: factoryAdminRole._id,
      factory_id: factory._id,
      is_active: true
    });

    console.log('✓ Admin user created successfully');
    console.log('  Email: scalesoft@gmail.com');
    console.log('  Password: ScaleSoft@2004');
    console.log('  Role: Factory Admin');
    console.log('  Factory:', factory.name);

    await mongoose.connection.close();
  } catch (error) {
    console.error('Error creating admin:', error);
    process.exit(1);
  }
}

createAdmin();
