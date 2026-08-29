const db = require('../db');

class RawDataQueryBuilder {
  constructor(sql, params, isSingle = false) {
    this.sql = sql;
    this.params = params;
    this.isSingle = isSingle;
    this._sort = ' ORDER BY id DESC';
    this._limit = isSingle ? ' LIMIT 1' : '';
  }

  sort(order) {
    this._sort = ' ORDER BY id DESC';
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
      if (this.isSingle) {
        resolve(rows[0] || null);
      } else {
        resolve(rows);
      }
    } catch (err) {
      reject(err);
    }
  }
}

const RawData = {
  find(filter = {}) {
    let sql = 'SELECT * FROM raw_data WHERE 1=1';
    const params = [];

    if (filter.date) {
      params.push(String(filter.date));
      const strDate = String(filter.date).replace(/-/g, '');
      params.push(strDate);
      sql += ` AND (date = $1 OR date = $2 OR shifts::text LIKE '%' || $1 || '%' OR shifts::text LIKE '%' || $2 || '%')`;
    } else if (filter.has_long_stops) {
      sql += ` AND long_stops IS NOT NULL AND long_stops::text != '[]' AND long_stops::text != '' AND long_stops::text != 'null'`;
    }

    return new RawDataQueryBuilder(sql, params, false);
  },

  findOne(filter = {}) {
    let sql = 'SELECT * FROM raw_data WHERE 1=1';
    const params = [];
    if (filter.date) {
      params.push(String(filter.date));
      sql += ` AND (date = $1 OR shifts::text LIKE '%' || $1 || '%')`;
    }
    return new RawDataQueryBuilder(sql, params, true);
  },

  async create(data) {
    const { aircon = {}, shifts = {}, long_stops = {}, wop = {}, order = {}, date = '', time = '' } = data;
    const res = await db.query(
      `INSERT INTO raw_data (aircon, shifts, long_stops, wop, order_data, date, time)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [JSON.stringify(aircon), JSON.stringify(shifts), JSON.stringify(long_stops), JSON.stringify(wop), JSON.stringify(order), date, time]
    );
    return { ...res.rows[0], _id: res.rows[0].id };
  }
};

module.exports = RawData;
