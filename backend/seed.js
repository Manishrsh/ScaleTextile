require('dotenv').config();
const db = require('./db');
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

async function seed() {
  try {
    await db.initSchema();
    console.log('PostgreSQL schema initialized');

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
      let r = await Role.findOne({ name: roleData.name });
      if (!r) {
        r = await Role.create(roleData);
      } else {
        r = await Role.updateOne({ name: roleData.name }, roleData);
      }
      console.log(`✓ Created/Updated role: ${roleData.name}`);
    }

    // Create demo factory
    let factory = await Factory.findOne({ code: 'DEMO_FACTORY' });
    if (!factory) {
      factory = await Factory.create({
        name: 'Demo Textile Factory',
        code: 'DEMO_FACTORY',
        location: 'Demo Location',
        total_looms: 0,
        total_employees: 0,
        is_active: true
      });
    }
    console.log(`✓ Created/Updated demo factory: ${factory.name}`);

    // --- Clean up old demo data ---
    await db.query('DELETE FROM beams WHERE factory_id = $1', [factory.id]);
    await db.query('DELETE FROM looms WHERE factory_id = $1', [factory.id]);
    await db.query('DELETE FROM orders WHERE factory_id = $1', [factory.id]);
    await db.query('DELETE FROM articles WHERE factory_id = $1', [factory.id]);
    await db.query('DELETE FROM users WHERE factory_id = $1 AND email LIKE %demo.com%', [factory.id]).catch(() => {});
    await db.query('DELETE FROM employees WHERE factory_id = $1', [factory.id]);
    console.log('✓ Cleaned up old demo data');

    // --- Create Demo Articles ---
    const articlesData = [
      { article_code: 'ART-001', name: 'Denim 12oz', factory_id: factory.id },
      { article_code: 'ART-002', name: 'Cotton Twill', factory_id: factory.id },
      { article_code: 'ART-003', name: 'Linen Blend', factory_id: factory.id },
    ];
    const articles = [];
    for (let a of articlesData) {
      articles.push(await Article.create(a));
    }
    console.log(`✓ Created ${articles.length} demo articles`);

    // --- Create Demo Employees & Users (Weavers) ---
    const weaverRole = await Role.findOne({ name: 'Weaver' });
    const employees = [];
    for (let i = 1; i <= 3; i++) {
      const email = `weaver${i}@demo.com`;
      const emp = await Employee.create({
        name: `Demo Weaver ${i}`,
        employee_id: `W00${i}`,
        type: 'weaver',
        email: email,
        factory_id: factory.id,
        is_active: true,
      });
      employees.push(emp);

      await User.create({
        user_id: `user_${crypto.randomBytes(6).toString('hex')}`,
        name: `Demo Weaver ${i}`,
        email: email,
        password: await bcrypt.hash('password123', 10),
        role_id: weaverRole.id,
        factory_id: factory.id,
        is_active: true,
      });
    }
    console.log(`✓ Created ${employees.length} demo employees and users`);

    // --- Create Demo Looms ---
    const looms = [];
    for (let i = 1; i <= 5; i++) {
      const loom = await Loom.create({
        loom_number: `L-${String(i).padStart(3, '0')}`,
        factory_id: factory.id,
        status: i % 2 === 0 ? 'stopped' : 'running',
        efficiency: 85 + Math.floor(Math.random() * 10),
        rpm: 500 + Math.floor(Math.random() * 100),
        assigned_weaver_id: employees[i % employees.length].id,
      });
      looms.push(loom);
    }
    console.log(`✓ Created ${looms.length} demo looms`);

    // --- Create Demo Orders ---
    const ordersData = [
      {
        order_number: 'ORD-2024-001',
        customer_name: 'Global Textiles',
        article_id: articles[0].id,
        total_length: 5000,
        produced_length: 1200,
        status: 'in_progress',
        factory_id: factory.id,
      },
      {
        order_number: 'ORD-2024-002',
        customer_name: 'Fashion Forward',
        article_id: articles[1].id,
        total_length: 10000,
        produced_length: 0,
        status: 'pending',
        factory_id: factory.id,
      },
    ];
    const orders = [];
    for (let o of ordersData) {
      orders.push(await Order.create(o));
    }
    console.log(`✓ Created ${orders.length} demo orders`);

    // --- Create Demo Beams ---
    const beamsData = [
      {
        beam_number: 'B-001',
        factory_id: factory.id,
        order_id: orders[0].id,
        total_length: 2500,
        status: 'in_use',
        assigned_loom_id: looms[0].id,
      },
      {
        beam_number: 'B-002',
        factory_id: factory.id,
        order_id: orders[0].id,
        total_length: 2500,
        status: 'available',
      },
    ];
    const beams = [];
    for (let b of beamsData) {
      beams.push(await Beam.create(b));
    }
    console.log(`✓ Created ${beams.length} demo beams`);

    console.log('\nSeed data created successfully!');
    process.exit(0);
  } catch (error) {
    console.error('Seed error:', error);
    process.exit(1);
  }
}

seed();
