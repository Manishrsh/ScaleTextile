require('dotenv').config();
const mongoose = require('mongoose');
const Role = require('./models/Role.model');
const Factory = require('./models/Factory.model');
const User = require('./models/User.model');
const Employee = require('./models/Employee.model');
const Article = require('./models/Article.model');
const Loom = require('./models/Loom.model');
const Order = require('./models/Order.model');
const Beam = require('./models/Beam.model');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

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

    // --- Clean up old demo data ---
    await Order.deleteMany({ factory_id: factory._id });
    await Beam.deleteMany({ factory_id: factory._id });
    await Loom.deleteMany({ factory_id: factory._id });
    await Article.deleteMany({ factory_id: factory._id });
    const demoEmployees = await Employee.find({ factory_id: factory._id, name: /Demo Weaver/ });
    const demoEmployeeEmails = demoEmployees.map(e => e.email).filter(Boolean);
    if (demoEmployeeEmails.length > 0) {
      await User.deleteMany({ email: { $in: demoEmployeeEmails } });
    }
    await Employee.deleteMany({ factory_id: factory._id });
    console.log('✓ Cleaned up old demo data');

    // --- Create Demo Articles ---
    const articlesData = [
      { article_code: 'ART-001', name: 'Denim 12oz', factory_id: factory._id },
      { article_code: 'ART-002', name: 'Cotton Twill', factory_id: factory._id },
      { article_code: 'ART-003', name: 'Linen Blend', factory_id: factory._id },
    ];
    const articles = await Article.insertMany(articlesData);
    console.log(`✓ Created ${articles.length} demo articles`);

    // --- Create Demo Employees & Users (Weavers) ---
    const weaverRole = await Role.findOne({ name: 'Weaver' });
    const employeesData = [];
    const usersData = [];
    for (let i = 1; i <= 3; i++) {
      const email = `weaver${i}@demo.com`;
      employeesData.push({
        name: `Demo Weaver ${i}`,
        employee_id: `W00${i}`,
        type: 'weaver',
        email: email,
        factory_id: factory._id,
        is_active: true,
      });
      usersData.push({
        user_id: `user_${crypto.randomBytes(6).toString('hex')}`,
        name: `Demo Weaver ${i}`,
        email: email,
        password: await bcrypt.hash('password123', 10),
        role_id: weaverRole._id,
        factory_id: factory._id,
        is_active: true,
      });
    }
    const employees = await Employee.insertMany(employeesData);
    await User.insertMany(usersData);
    console.log(`✓ Created ${employees.length} demo employees and users`);

    // --- Create Demo Looms ---
    const loomsData = [];
    for (let i = 1; i <= 5; i++) {
      loomsData.push({
        loom_number: `L-${String(i).padStart(3, '0')}`,
        factory_id: factory._id,
        status: i % 2 === 0 ? 'stopped' : 'running',
        efficiency: 85 + Math.floor(Math.random() * 10),
        rpm: 500 + Math.floor(Math.random() * 100),
        assigned_weaver_id: employees[i % employees.length]._id, // Assign weavers cyclically
      });
    }
    const looms = await Loom.insertMany(loomsData);
    console.log(`✓ Created ${looms.length} demo looms`);

    // --- Create Demo Orders ---
    const ordersData = [
      {
        order_number: 'ORD-2024-001',
        customer_name: 'Global Textiles',
        article_id: articles[0]._id,
        total_length: 5000,
        produced_length: 1200,
        status: 'in_progress',
        factory_id: factory._id,
      },
      {
        order_number: 'ORD-2024-002',
        customer_name: 'Fashion Forward',
        article_id: articles[1]._id,
        total_length: 10000,
        produced_length: 0,
        status: 'pending',
        factory_id: factory._id,
      },
    ];
    const orders = await Order.insertMany(ordersData);
    console.log(`✓ Created ${orders.length} demo orders`);

    // --- Create Demo Beams ---
    const beamsData = [
      {
        beam_number: 'B-001',
        factory_id: factory._id,
        order_id: orders[0]._id,
        total_length: 2500,
        status: 'in_use',
        assigned_loom_id: looms[0]._id,
      },
      {
        beam_number: 'B-002',
        factory_id: factory._id,
        order_id: orders[0]._id,
        total_length: 2500,
        status: 'available',
      },
    ];
    const beams = await Beam.insertMany(beamsData);
    console.log(`✓ Created ${beams.length} demo beams`);

    console.log('\nSeed data created successfully!');
    await mongoose.connection.close();
  } catch (error) {
    console.error('Seed error:', error);
    process.exit(1);
  }
}

seed();
