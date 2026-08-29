const db = require('../db');

class HumidityLogQueryBuilder {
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

const HumidityLog = {
  find(filter = {}) {
    let sql = 'SELECT * FROM humidity_logs WHERE 1=1';
    const params = [];

    if (filter.factory_id) {
      params.push(filter.factory_id);
      sql += ` AND factory_id = $${params.length}`;
    }
    if (filter.timestamp) {
      if (filter.timestamp.$gte) {
        params.push(filter.timestamp.$gte);
        sql += ` AND timestamp >= $${params.length}`;
      }
      if (filter.timestamp.$lte) {
        params.push(filter.timestamp.$lte);
        sql += ` AND timestamp <= $${params.length}`;
      }
    }

    return new HumidityLogQueryBuilder(sql, params);
  },

  async create(data) {
    const {
      factory_id, timestamp = new Date(), humidity, temperature, sensor_id = null, location = null
    } = data;

    const res = await db.query(
      `INSERT INTO humidity_logs (factory_id, timestamp, humidity, temperature, sensor_id, location)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [factory_id, timestamp, humidity, temperature, sensor_id, location]
    );
    return { ...res.rows[0], _id: res.rows[0].id };
  }
};

module.exports = HumidityLog;