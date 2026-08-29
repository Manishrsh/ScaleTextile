const db = require('../db');

class LongStopQueryBuilder {
  constructor(sql, params) {
    this.sql = sql;
    this.params = params;
    this._sort = '';
    this._limit = '';
  }

  sort(order) {
    if (typeof order === 'object' && order.start_time) {
      this._sort = ` ORDER BY start_time ${order.start_time === -1 ? 'DESC' : 'ASC'}`;
    }
    return this;
  }

  limit(n) {
    this._limit = ` LIMIT ${n}`;
    return this;
  }

  async then(resolve, reject) {
    try {
      const fullSql = this.sql + (this._sort || ' ORDER BY start_time DESC') + this._limit;
      const res = await db.query(fullSql, this.params);
      resolve(res.rows.map(r => ({ ...r, _id: r.id })));
    } catch (err) {
      reject(err);
    }
  }
}

const LongStop = {
  find(filter = {}) {
    let sql = 'SELECT * FROM long_stops WHERE 1=1';
    const params = [];

    if (filter.loom_id) {
      params.push(filter.loom_id);
      sql += ` AND loom_id = $${params.length}`;
    }
    if (filter.factory_id) {
      params.push(filter.factory_id);
      sql += ` AND factory_id = $${params.length}`;
    }
    if (filter.resolved !== undefined) {
      params.push(filter.resolved);
      sql += ` AND resolved = $${params.length}`;
    }

    return new LongStopQueryBuilder(sql, params);
  },

  async create(data) {
    const {
      loom_id, factory_id, start_time = new Date(), end_time = null, duration_minutes = null,
      reason = null, shift = null, resolved = false, notes = null
    } = data;

    const res = await db.query(
      `INSERT INTO long_stops (loom_id, factory_id, start_time, end_time, duration_minutes, reason, shift, resolved, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [loom_id, factory_id, start_time, end_time, duration_minutes, reason, shift, resolved, notes]
    );
    return { ...res.rows[0], _id: res.rows[0].id };
  },

  async findByIdAndUpdate(id, update, options = {}) {
    const end_time = update.end_time !== undefined ? update.end_time : new Date();
    const duration_minutes = update.duration_minutes !== undefined ? update.duration_minutes : null;
    const resolved = update.resolved !== undefined ? update.resolved : true;

    const res = await db.query(
      `UPDATE long_stops SET end_time = $1, duration_minutes = $2, resolved = $3 WHERE id = $4 RETURNING *`,
      [end_time, duration_minutes, resolved, id]
    );
    if (res.rows[0]) return { ...res.rows[0], _id: res.rows[0].id };
    return null;
  }
};

module.exports = LongStop;