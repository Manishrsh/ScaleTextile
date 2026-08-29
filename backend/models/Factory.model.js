const db = require('../db');

const Factory = {
  async find(filter = {}) {
    let sql = 'SELECT * FROM factories WHERE 1=1';
    const params = [];
    if (filter.code) {
      params.push(filter.code);
      sql += ` AND code = $${params.length}`;
    }
    if (filter.is_active !== undefined) {
      params.push(filter.is_active);
      sql += ` AND is_active = $${params.length}`;
    }
    sql += ' ORDER BY id ASC';
    const res = await db.query(sql, params);
    return res.rows.map(r => ({ ...r, _id: r.id }));
  },

  async findOne(filter) {
    if (filter.code) {
      const res = await db.query('SELECT * FROM factories WHERE code = $1 LIMIT 1', [filter.code]);
      if (res.rows[0]) return { ...res.rows[0], _id: res.rows[0].id };
    }
    if (filter._id || filter.id) {
      return this.findById(filter._id || filter.id);
    }
    return null;
  },

  async findById(id) {
    const res = await db.query('SELECT * FROM factories WHERE id = $1', [id]);
    if (res.rows[0]) return { ...res.rows[0], _id: res.rows[0].id };
    return null;
  },

  async create(data) {
    const { name, code, location = '', owner_id = null, total_looms = 0, total_employees = 0, is_active = true } = data;
    const res = await db.query(
      `INSERT INTO factories (name, code, location, owner_id, total_looms, total_employees, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [name, code, location, owner_id, total_looms, total_employees, is_active]
    );
    return { ...res.rows[0], _id: res.rows[0].id };
  },

  async findByIdAndUpdate(id, update, options = {}) {
    const factory = await this.findById(id);
    if (!factory) return null;

    const name = update.name || factory.name;
    const code = update.code || factory.code;
    const location = update.location !== undefined ? update.location : factory.location;
    const total_looms = update.total_looms !== undefined ? update.total_looms : factory.total_looms;
    const total_employees = update.total_employees !== undefined ? update.total_employees : factory.total_employees;
    const is_active = update.is_active !== undefined ? update.is_active : factory.is_active;

    const res = await db.query(
      `UPDATE factories 
       SET name = $1, code = $2, location = $3, total_looms = $4, total_employees = $5, is_active = $6
       WHERE id = $7 RETURNING *`,
      [name, code, location, total_looms, total_employees, is_active, id]
    );
    return { ...res.rows[0], _id: res.rows[0].id };
  }
};

module.exports = Factory;