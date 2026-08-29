const db = require('../db');

class CompressorLogQueryBuilder {
  constructor(sql, params) {
    this.sql = sql;
    this.params = params;
    this._sort = '';
    this._limit = '';
  }

  sort(order) {
    if (typeof order === 'object' && order.timestamp) {
      this._sort = ` ORDER BY timestamp ${order.timestamp === -1 ? 'DESC' : 'ASC'}`;
    }
    return this;
  }

  limit(n) {
    this._limit = ` LIMIT ${n}`;
    return this;
  }

  async then(resolve, reject) {
    try {
      const fullSql = this.sql + this._sort + this._limit;
      const res = await db.query(fullSql, this.params);
      resolve(res.rows.map(r => ({ ...r, _id: r.id })));
    } catch (err) {
      reject(err);
    }
  }
}

const CompressorLog = {
  find(filter = {}) {
    let sql = 'SELECT * FROM compressor_logs WHERE 1=1';
    const params = [];

    if (filter.compressor_id) {
      params.push(filter.compressor_id);
      sql += ` AND compressor_id = $${params.length}`;
    }
    if (filter.factory_id) {
      params.push(filter.factory_id);
      sql += ` AND factory_id = $${params.length}`;
    }
    if (filter.timestamp && filter.timestamp.$gte) {
      params.push(filter.timestamp.$gte);
      sql += ` AND timestamp >= $${params.length}`;
    }
    if (filter.timestamp && filter.timestamp.$lte) {
      params.push(filter.timestamp.$lte);
      sql += ` AND timestamp <= $${params.length}`;
    }

    return new CompressorLogQueryBuilder(sql, params);
  },

  async create(data) {
    const {
      compressor_id, factory_id, timestamp = new Date(), pressure = null, runtime_minutes = null, energy_kwh = null, status = null
    } = data;

    const res = await db.query(
      `INSERT INTO compressor_logs (compressor_id, factory_id, timestamp, pressure, runtime_minutes, energy_kwh, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [compressor_id, factory_id, timestamp, pressure, runtime_minutes, energy_kwh, status]
    );
    return { ...res.rows[0], _id: res.rows[0].id };
  }
};

module.exports = CompressorLog;