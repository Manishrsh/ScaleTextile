const db = require('../db');

class AlertQueryBuilder {
  constructor(sql, params) {
    this.sql = sql;
    this.params = params;
    this._sort = '';
    this._limit = '';
  }

  populate(fields) {
    return this;
  }

  sort(order) {
    if (typeof order === 'object' && order.created_at) {
      this._sort = ` ORDER BY created_at ${order.created_at === -1 ? 'DESC' : 'ASC'}`;
    }
    return this;
  }

  limit(n) {
    this._limit = ` LIMIT ${n}`;
    return this;
  }

  async then(resolve, reject) {
    try {
      const fullSql = this.sql + (this._sort || ' ORDER BY created_at DESC') + this._limit;
      const res = await db.query(fullSql, this.params);
      resolve(res.rows.map(r => ({ ...r, _id: r.id })));
    } catch (err) {
      reject(err);
    }
  }
}

const Alert = {
  find(filter = {}) {
    let sql = 'SELECT * FROM alerts WHERE 1=1';
    const params = [];

    if (filter.factory_id) {
      params.push(filter.factory_id);
      sql += ` AND factory_id = $${params.length}`;
    }
    if (filter.is_resolved !== undefined) {
      params.push(filter.is_resolved);
      sql += ` AND is_resolved = $${params.length}`;
    }

    return new AlertQueryBuilder(sql, params);
  },

  async create(data) {
    const {
      factory_id, type, severity = 'medium', message, loom_id = null, compressor_id = null,
      is_resolved = false, resolved_at = null
    } = data;

    const res = await db.query(
      `INSERT INTO alerts (factory_id, type, severity, message, loom_id, compressor_id, is_resolved, resolved_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [factory_id, type, severity, message, loom_id, compressor_id, is_resolved, resolved_at]
    );
    return { ...res.rows[0], _id: res.rows[0].id };
  },

  async findByIdAndUpdate(id, update, options = {}) {
    const is_resolved = update.is_resolved !== undefined ? update.is_resolved : true;
    const resolved_at = update.resolved_at !== undefined ? update.resolved_at : new Date();

    const res = await db.query(
      `UPDATE alerts SET is_resolved = $1, resolved_at = $2 WHERE id = $3 RETURNING *`,
      [is_resolved, resolved_at, id]
    );
    if (res.rows[0]) return { ...res.rows[0], _id: res.rows[0].id };
    return null;
  }
};

module.exports = Alert;