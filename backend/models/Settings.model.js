const db = require('../db');

const Settings = {
  async findOne(filter = {}) {
    let sql = 'SELECT * FROM settings WHERE 1=1';
    const params = [];
    if (filter.factory_id) {
      params.push(filter.factory_id);
      sql += ` AND factory_id = $${params.length}`;
    }
    sql += ' ORDER BY id ASC LIMIT 1';
    const res = await db.query(sql, params);
    if (!res.rows[0]) return null;

    const s = { ...res.rows[0], _id: res.rows[0].id };
    s.save = async function() {
      const uRes = await db.query(
        `UPDATE settings SET shift_timings = $1, thresholds = $2, whatsapp = $3, updated_at = CURRENT_TIMESTAMP WHERE id = $4 RETURNING *`,
        [JSON.stringify(this.shift_timings), JSON.stringify(this.thresholds), JSON.stringify(this.whatsapp), this.id]
      );
      return { ...uRes.rows[0], _id: uRes.rows[0].id };
    };
    return s;
  },

  async create(data) {
    const {
      factory_id,
      shift_timings = {},
      thresholds = {},
      whatsapp = { enabled: false, phone_numbers: [] }
    } = data;

    const res = await db.query(
      `INSERT INTO settings (factory_id, shift_timings, thresholds, whatsapp)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (factory_id) DO UPDATE SET shift_timings = EXCLUDED.shift_timings, thresholds = EXCLUDED.thresholds, whatsapp = EXCLUDED.whatsapp, updated_at = CURRENT_TIMESTAMP
       RETURNING *`,
      [factory_id, JSON.stringify(shift_timings), JSON.stringify(thresholds), JSON.stringify(whatsapp)]
    );

    const s = { ...res.rows[0], _id: res.rows[0].id };
    s.save = async function() {
      const uRes = await db.query(
        `UPDATE settings SET shift_timings = $1, thresholds = $2, whatsapp = $3, updated_at = CURRENT_TIMESTAMP WHERE id = $4 RETURNING *`,
        [JSON.stringify(this.shift_timings), JSON.stringify(this.thresholds), JSON.stringify(this.whatsapp), this.id]
      );
      return { ...uRes.rows[0], _id: uRes.rows[0].id };
    };
    return s;
  }
};

module.exports = Settings;