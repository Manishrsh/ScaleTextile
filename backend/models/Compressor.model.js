const db = require('../db');

const Compressor = {
  async find(filter = {}) {
    let sql = 'SELECT * FROM compressors WHERE 1=1';
    const params = [];
    if (filter.factory_id) {
      params.push(filter.factory_id);
      sql += ` AND factory_id = $${params.length}`;
    }
    if (filter.is_active !== undefined) {
      params.push(filter.is_active);
      sql += ` AND is_active = $${params.length}`;
    }
    sql += ' ORDER BY id ASC';
    const res = await db.query(sql, params);
    return res.rows.map(r => ({ ...r, _id: r.id }));
  },

  async findOne(filter = {}) {
    if (filter.compressor_number) {
      const res = await db.query('SELECT * FROM compressors WHERE compressor_number = $1 LIMIT 1', [filter.compressor_number]);
      if (res.rows[0]) return { ...res.rows[0], _id: res.rows[0].id };
    }
    if (filter._id || filter.id) {
      return this.findById(filter._id || filter.id);
    }
    return null;
  },

  async findById(id) {
    const res = await db.query('SELECT * FROM compressors WHERE id = $1', [id]);
    if (res.rows[0]) return { ...res.rows[0], _id: res.rows[0].id };
    return null;
  },

  async create(data) {
    const {
      compressor_number, factory_id, status = 'stopped', current_pressure = 0, target_pressure = 0,
      runtime_hours = 0, last_maintenance = null, next_maintenance = null, is_active = true
    } = data;

    const res = await db.query(
      `INSERT INTO compressors (compressor_number, factory_id, status, current_pressure, target_pressure, runtime_hours, last_maintenance, next_maintenance, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [compressor_number, factory_id, status, current_pressure, target_pressure, runtime_hours, last_maintenance, next_maintenance, is_active]
    );
    return { ...res.rows[0], _id: res.rows[0].id };
  },

  async findByIdAndUpdate(id, update, options = {}) {
    const comp = await this.findById(id);
    if (!comp) return null;

    const status = update.status !== undefined ? update.status : comp.status;
    const current_pressure = update.current_pressure !== undefined ? update.current_pressure : comp.current_pressure;
    const target_pressure = update.target_pressure !== undefined ? update.target_pressure : comp.target_pressure;
    const runtime_hours = update.runtime_hours !== undefined ? update.runtime_hours : comp.runtime_hours;
    const last_maintenance = update.last_maintenance !== undefined ? update.last_maintenance : comp.last_maintenance;

    const res = await db.query(
      `UPDATE compressors SET status = $1, current_pressure = $2, target_pressure = $3, runtime_hours = $4, last_maintenance = $5
       WHERE id = $6 RETURNING *`,
      [status, current_pressure, target_pressure, runtime_hours, last_maintenance, id]
    );
    return { ...res.rows[0], _id: res.rows[0].id };
  }
};

module.exports = Compressor;