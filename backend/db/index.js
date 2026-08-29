const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

// Configure pool from env variables or defaults
const poolConfig = process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL }
  : {
      host: process.env.PGHOST || 'localhost',
      port: process.env.PGPORT || 5432,
      user: process.env.PGUSER || 'postgres',
      password: process.env.PGPASSWORD || 'postgres',
      database: process.env.PGDATABASE || 'scale_textile'
    };

const pool = new Pool(poolConfig);

pool.on('error', (err) => {
  console.error('Unexpected error on idle PostgreSQL client', err);
});

/**
 * Execute parametric SQL query
 * @param {string} text - SQL Query text
 * @param {Array} params - Parametric query values
 */
const query = (text, params) => pool.query(text, params);

/**
 * Initialize database schema by running schema.sql
 */
const initSchema = async () => {
  try {
    const schemaPath = path.join(__dirname, '..', 'schema.sql');
    if (fs.existsSync(schemaPath)) {
      const sql = fs.readFileSync(schemaPath, 'utf8');
      await pool.query(sql);
      console.log('PostgreSQL database schema initialized successfully');
    }
  } catch (err) {
    console.error('Failed to initialize PostgreSQL schema:', err.message);
  }
};

module.exports = {
  query,
  pool,
  initSchema
};
