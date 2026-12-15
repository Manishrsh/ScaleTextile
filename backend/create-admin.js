require('dotenv').config();
const db = require('./db');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const User = require('./models/User.model');
const Role = require('./models/Role.model');
const Factory = require('./models/Factory.model');
const { grantAllActivePermissions } = require('./services/rolePermissions');

async function createAdmin() {
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;
  const adminName = process.env.ADMIN_NAME?.trim() || 'Factory Administrator';

  try {
    if (!adminEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
      throw new Error('Set a valid ADMIN_EMAIL before running the admin setup.');
    }

    await db.initSchema();

    const factoryAdminRole = await Role.findOne({ name: 'Factory Admin' });
    if (!factoryAdminRole) throw new Error('Factory Admin role not found. Run seed.js first.');

    const existingAdmin = await User.findOne({ email: adminEmail });
    let factory;
    if (!existingAdmin) {
      if (typeof adminPassword !== 'string' || adminPassword.length < 12 || adminPassword.length > 72) {
        throw new Error('Set ADMIN_PASSWORD to a value between 12 and 72 characters for a new admin account.');
      }
      factory = await Factory.findOne({ code: 'DEMO_FACTORY' });
      if (!factory) throw new Error('Demo factory not found. Run seed.js first.');
    }

    await grantAllActivePermissions(factoryAdminRole.id);

    if (existingAdmin) {
      await User.updateOne(
        { user_id: existingAdmin.user_id },
        { role_id: factoryAdminRole.id },
      );
      console.log('Existing account assigned to the Factory Admin role. Its password and active status were not changed.');
    } else {
      await User.create({
        user_id: `user_${crypto.randomBytes(6).toString('hex')}`,
        email: adminEmail,
        password: await bcrypt.hash(adminPassword, 10),
        name: adminName,
        role_id: factoryAdminRole.id,
        factory_id: factory.id,
        is_active: true,
      });
      console.log('Admin account created and assigned to the Factory Admin role.');
    }
  } catch (error) {
    console.error('Admin setup failed:', error.message);
    process.exitCode = 1;
  } finally {
    await db.close();
  }
}

createAdmin();
