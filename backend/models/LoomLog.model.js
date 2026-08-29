const db = require('../db');

class LoomLogQueryBuilder {
  constructor(sql, params) {
    this.sql = sql;
    this.params = params;
    this._sort = '';
    this._limit = '';
  }

  sort(order) {
    if (typeof order === 'object' && order.timestamp) {
      this._sort = ` ORDER BY timestamp ${order.timestamp === -1 ? 'DESC' : 'ASC'}`;
    } else if (typeof order === 'string') {
      this._sort = ` ORDER BY ${order}`;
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
      const rows = res.rows.map(r => ({ ...r, _id: r.id }));
      resolve(rows);
    } catch (err) {
      reject(err);
    }
  }
}

const LoomLog = {
  find(filter = {}) {
    let sql = 'SELECT * FROM loom_logs WHERE 1=1';
    const params = [];

    if (filter.loom_id) {
      if (typeof filter.loom_id === 'object' && filter.loom_id.$in) {
        params.push(filter.loom_id.$in);
        sql += ` AND loom_id = ANY($${params.length})`;
      } else {
        params.push(filter.loom_id);
        sql += ` AND loom_id = $${params.length}`;
      }
    }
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
      if (filter.timestamp.$lt) {
        params.push(filter.timestamp.$lt);
        sql += ` AND timestamp < $${params.length}`;
      }
      if (filter.timestamp.$gt) {
        params.push(filter.timestamp.$gt);
        sql += ` AND timestamp > $${params.length}`;
      }
    }
    if (filter.shift) {
      params.push(filter.shift);
      sql += ` AND shift = $${params.length}`;
    }

    return new LoomLogQueryBuilder(sql, params);
  },

  async create(data) {
    const {
      loom_id, factory_id, timestamp = new Date(), status, rpm = null, picks = null,
      stop_reason = null, efficiency = null, shift = null
    } = data;

    const res = await db.query(
      `INSERT INTO loom_logs (loom_id, factory_id, timestamp, status, rpm, picks, stop_reason, efficiency, shift)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [loom_id, factory_id, timestamp, status, rpm, picks, stop_reason, efficiency, shift]
    );
    return { ...res.rows[0], _id: res.rows[0].id };
  },

  async aggregate(pipeline) {
    // Basic aggregation helper for weaver-analytics and report routes
    // Handles grouping by loom_id, status, shift, or hourly intervals
    let sql = 'SELECT * FROM loom_logs WHERE 1=1';
    const params = [];

    // Parse $match stage
    const matchStage = pipeline.find(p => p.$match);
    if (matchStage && matchStage.$match) {
      const filter = matchStage.$match;
      if (filter.loom_id) {
        if (typeof filter.loom_id === 'object' && filter.loom_id.$in) {
          params.push(filter.loom_id.$in);
          sql += ` AND loom_id = ANY($${params.length})`;
        } else {
          params.push(filter.loom_id);
          sql += ` AND loom_id = $${params.length}`;
        }
      }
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
        // Hourly aggregate
        const groupSql = `
          SELECT EXTRACT(HOUR FROM timestamp) as _id,
                 AVG(efficiency) as avg_efficiency,
                 AVG(rpm) as avg_rpm,
                 COUNT(*) as count
          FROM (${sql}) sub
          GROUP BY EXTRACT(HOUR FROM timestamp)
          ORDER BY _id ASC
        `;
        const res = await db.query(groupSql, params);
        return res.rows.map(r => ({
          _id: parseInt(r._id, 10),
          avg_efficiency: parseFloat(r.avg_efficiency || 0),
          avg_rpm: parseFloat(r.avg_rpm || 0),
          count: parseInt(r.count, 10)
        }));
      } else if (g._id === '$loom_id') {
        const groupSql = `
          SELECT loom_id as _id,
                 AVG(efficiency) as avg_efficiency,
                 AVG(rpm) as avg_rpm,
                 MAX(picks) - MIN(picks) as total_picks
          FROM (${sql}) sub
          GROUP BY loom_id
        `;
        const res = await db.query(groupSql, params);
        return res.rows.map(r => ({
          _id: r._id,
          avg_efficiency: parseFloat(r.avg_efficiency || 0),
          avg_rpm: parseFloat(r.avg_rpm || 0),
          total_picks: parseInt(r.total_picks || 0, 10)
        }));
      }
    }

    const res = await db.query(sql, params);
    return res.rows.map(r => ({ ...r, _id: r.id }));
  }
};

module.exports = LoomLog;