const db = require('../db');

const Beam = {
  async find(filter = {}) {
    let sql = 'SELECT * FROM beams WHERE 1=1';
    const params = [];
    if (filter.factory_id) {
      params.push(filter.factory_id);
      sql += ` AND factory_id = $${params.length}`;
    }
    if (filter.status) {
      params.push(filter.status);
      sql += ` AND status = $${params.length}`;
    }
    sql += ' ORDER BY created_at DESC';
    const res = await db.query(sql, params);
    return res.rows.map(r => ({ ...r, _id: r.id }));
  },

  async findOne(filter = {}) {
    if (filter.beam_number) {
      const res = await db.query('SELECT * FROM beams WHERE beam_number = $1 LIMIT 1', [filter.beam_number]);
      if (res.rows[0]) return { ...res.rows[0], _id: res.rows[0].id };
    }
    if (filter._id || filter.id) {
      return this.findById(filter._id || filter.id);
    }
    return null;
  },

  async findById(id) {
    const res = await db.query('SELECT * FROM beams WHERE id = $1', [id]);
    if (res.rows[0]) return { ...res.rows[0], _id: res.rows[0].id };
    return null;
  },

  async create(data) {
    const {
      beam_number, factory_id, order_id = null, total_length, used_length = 0,
      remaining_length = null, warp_count = 0, status = 'available', assigned_loom_id = null
    } = data;
    const calcRem = remaining_length !== null ? remaining_length : (total_length - used_length);

    const res = await db.query(
      `INSERT INTO beams (beam_number, factory_id, order_id, total_length, used_length, remaining_length, warp_count, status, assigned_loom_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [beam_number, factory_id, order_id, total_length, used_length, calcRem, warp_count, status, assigned_loom_id]
    );
    return { ...res.rows[0], _id: res.rows[0].id };
  },

  async findByIdAndUpdate(id, update, options = {}) {
    const beam = await this.findById(id);
    if (!beam) return null;

    const total_length = update.total_length !== undefined ? update.total_length : beam.total_length;
    const used_length = update.used_length !== undefined ? update.used_length : beam.used_length;
    const remaining_length = total_length - used_length;
    const status = update.status !== undefined ? update.status : beam.status;
    const assigned_loom_id = update.assigned_loom_id !== undefined ? update.assigned_loom_id : beam.assigned_loom_id;

    const res = await db.query(
      `UPDATE beams SET total_length = $1, used_length = $2, remaining_length = $3, status = $4, assigned_loom_id = $5
       WHERE id = $6 RETURNING *`,
      [total_length, used_length, remaining_length, status, assigned_loom_id, id]
    );
    return { ...res.rows[0], _id: res.rows[0].id };
  },

  async findByIdAndDelete(id) {
    const res = await db.query('DELETE FROM beams WHERE id = $1 RETURNING *', [id]);
    if (res.rows[0]) return { ...res.rows[0], _id: res.rows[0].id };
    return null;
  }
};

module.exports = Beam;