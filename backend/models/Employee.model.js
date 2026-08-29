const db = require('../db');

const Employee = {
  async find(filter = {}) {
    let sql = 'SELECT * FROM employees WHERE 1=1';
    const params = [];
    if (filter.factory_id) {
      params.push(filter.factory_id);
      sql += ` AND factory_id = $${params.length}`;
    }
    if (filter.is_active !== undefined) {
      params.push(filter.is_active);
      sql += ` AND is_active = $${params.length}`;
    }
    if (filter.type) {
      params.push(filter.type);
      sql += ` AND type = $${params.length}`;
    }
    if (filter.employee_id) {
      params.push(filter.employee_id);
      sql += ` AND employee_id = $${params.length}`;
    }
    sql += ' ORDER BY created_at DESC';
    const res = await db.query(sql, params);
    return res.rows.map(r => ({ ...r, _id: r.id }));
  },

  async findOne(filter = {}) {
    if (filter.employee_id) {
      const res = await db.query('SELECT * FROM employees WHERE employee_id = $1 LIMIT 1', [filter.employee_id]);
      if (res.rows[0]) return { ...res.rows[0], _id: res.rows[0].id };
    }
    if (filter._id || filter.id) {
      return this.findById(filter._id || filter.id);
    }
    return null;
  },

  async findById(id) {
    const res = await db.query('SELECT * FROM employees WHERE id = $1', [id]);
    if (res.rows[0]) return { ...res.rows[0], _id: res.rows[0].id };
    return null;
  },

  async create(data) {
    const {
      employee_id, name, factory_id, type, phone = null, email = null, shift = null, is_active = true, hired_date = null
    } = data;
    const res = await db.query(
      `INSERT INTO employees (employee_id, name, factory_id, type, phone, email, shift, is_active, hired_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [employee_id, name, factory_id, type, phone, email, shift, is_active, hired_date]
    );
    return { ...res.rows[0], _id: res.rows[0].id };
  },

  async findByIdAndUpdate(id, update, options = {}) {
    const emp = await this.findById(id);
    if (!emp) return null;

    const name = update.name !== undefined ? update.name : emp.name;
    const type = update.type !== undefined ? update.type : emp.type;
    const phone = update.phone !== undefined ? update.phone : emp.phone;
    const email = update.email !== undefined ? update.email : emp.email;
    const shift = update.shift !== undefined ? update.shift : emp.shift;
    const is_active = update.is_active !== undefined ? update.is_active : emp.is_active;

    const res = await db.query(
      `UPDATE employees SET name = $1, type = $2, phone = $3, email = $4, shift = $5, is_active = $6
       WHERE id = $7 RETURNING *`,
      [name, type, phone, email, shift, is_active, id]
    );
    return { ...res.rows[0], _id: res.rows[0].id };
  },

  async findByIdAndDelete(id) {
    const res = await db.query('DELETE FROM employees WHERE id = $1 RETURNING *', [id]);
    if (res.rows[0]) return { ...res.rows[0], _id: res.rows[0].id };
    return null;
  },

  async countDocuments(filter = {}) {
    let sql = 'SELECT COUNT(*) FROM employees WHERE 1=1';
    const params = [];
    if (filter.factory_id) {
      params.push(filter.factory_id);
      sql += ` AND factory_id = $${params.length}`;
    }
    if (filter.is_active !== undefined) {
      params.push(filter.is_active);
      sql += ` AND is_active = $${params.length}`;
    }
    const res = await db.query(sql, params);
    return parseInt(res.rows[0].count, 10);
  }
};

module.exports = Employee;