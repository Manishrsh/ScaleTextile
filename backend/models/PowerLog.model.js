const db = require('../db');

class PowerLogQueryBuilder {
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

const PowerLog = {
  find(filter = {}) {
    let sql = 'SELECT * FROM power_logs WHERE 1=1';
    const params = [];

    if (filter.factory_id) {
      params.push(filter.factory_id);
      sql += ` AND factory_id = $${params.length}`;
    }
    if (filter.loom_id) {
      params.push(filter.loom_id);
      sql += ` AND loom_id = $${params.length}`;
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

    return new PowerLogQueryBuilder(sql, params);
  },

  async create(data) {
    const {
      factory_id, timestamp = new Date(), phase_r = null, phase_y = null, phase_b = null,
      frequency = null, total_kwh = null, loom_id = null, compressor_id = null, section = null, shift = null
    } = data;

    const res = await db.query(
      `INSERT INTO power_logs (factory_id, timestamp, phase_r, phase_y, phase_b, frequency, total_kwh, loom_id, compressor_id, section, shift)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [factory_id, timestamp, JSON.stringify(phase_r), JSON.stringify(phase_y), JSON.stringify(phase_b), frequency, total_kwh, loom_id, compressor_id, section, shift]
    );
    return { ...res.rows[0], _id: res.rows[0].id };
  },

  async aggregate(pipeline) {
    let sql = 'SELECT * FROM power_logs WHERE 1=1';
    const params = [];

    const matchStage = pipeline.find(p => p.$match);
    if (matchStage && matchStage.$match) {
      const filter = matchStage.$match;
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
    }

    const groupStage = pipeline.find(p => p.$group);
    if (groupStage && groupStage.$group) {
      const g = groupStage.$group;
      if (typeof g._id === 'object' && g._id && g._id.hour !== undefined) {
        const groupSql = `
          SELECT EXTRACT(HOUR FROM timestamp) as _id,
                 SUM(total_kwh) as total_kwh
          FROM (${sql}) sub
          GROUP BY EXTRACT(HOUR FROM timestamp)
          ORDER BY _id ASC
        `;
        const res = await db.query(groupSql, params);
        return res.rows.map(r => ({
          _id: parseInt(r._id, 10),
          total_kwh: parseFloat(r.total_kwh || 0)
        }));
      }
    }

    const res = await db.query(sql, params);
    return res.rows.map(r => ({ ...r, _id: r.id }));
  }
};

module.exports = PowerLog;