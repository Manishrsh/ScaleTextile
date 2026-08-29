const db = require('../db');

const Permission = {
  async find(filter = {}) {
    let sql = 'SELECT * FROM permissions WHERE 1=1';
    const params = [];
    if (filter.is_active !== undefined) {
      params.push(filter.is_active);
      sql += ` AND is_active = $${params.length}`;
    }
    sql += ' ORDER BY id ASC';
    const res = await db.query(sql, params);
    return res.rows.map(r => ({ ...r, _id: r.id }));
  },

  async findOne(filter) {
    if (filter.name) {
      const res = await db.query('SELECT * FROM permissions WHERE name = $1 LIMIT 1', [filter.name]);
      if (res.rows[0]) return { ...res.rows[0], _id: res.rows[0].id };
    }
    return null;
  },

  async create(data) {
    const { name, description = '', is_active = true } = data;
    const res = await db.query(
      `INSERT INTO permissions (name, description, is_active)
       VALUES ($1, $2, $3)
       ON CONFLICT (name) DO UPDATE SET description = EXCLUDED.description, is_active = EXCLUDED.is_active
       RETURNING *`,
      [name, description, is_active]
    );
    return { ...res.rows[0], _id: res.rows[0].id };
  }
};

module.exports = Permission;
