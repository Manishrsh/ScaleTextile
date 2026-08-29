const db = require('../db');
const Article = require('./Article.model');
const Order = require('./Order.model');
const Beam = require('./Beam.model');
const Employee = require('./Employee.model');

class LoomQueryBuilder {
  constructor(promise) {
    this.promise = promise;
    this._populates = [];
    this._selectFields = null;
  }

  populate(field, select) {
    this._populates.push({ field, select });
    return this;
  }

  select(fields) {
    this._selectFields = fields;
    return this;
  }

  async then(resolve, reject) {
    try {
      let res = await this.promise;
      if (!res) return resolve(null);

      if (Array.isArray(res)) {
        for (let item of res) {
          await this._applyPopulate(item);
          this._applySelect(item);
        }
      } else {
        await this._applyPopulate(res);
        this._applySelect(res);
      }
      resolve(res);
    } catch (err) {
      reject(err);
    }
  }

  async _applyPopulate(item) {
    if (!item) return;
    for (let pop of this._populates) {
      if (pop.field === 'article_id' && item.article_id && typeof item.article_id !== 'object') {
        item.article_id = await Article.findById(item.article_id);
      }
      if (pop.field === 'order_id' && item.order_id && typeof item.order_id !== 'object') {
        item.order_id = await Order.findById(item.order_id);
      }
      if (pop.field === 'beam_id' && item.beam_id && typeof item.beam_id !== 'object') {
        item.beam_id = await Beam.findById(item.beam_id);
      }
      if (pop.field === 'assigned_weaver_id' && item.assigned_weaver_id && typeof item.assigned_weaver_id !== 'object') {
        item.assigned_weaver_id = await Employee.findById(item.assigned_weaver_id);
      }
    }
  }

  _applySelect(item) {
    if (!item || !this._selectFields) return;
    if (this._selectFields === '_id') {
      for (let k of Object.keys(item)) {
        if (k !== '_id' && k !== 'id') delete item[k];
      }
    }
  }
}

const Loom = {
  find(filter = {}) {
    const promise = (async () => {
      let sql = 'SELECT * FROM looms WHERE 1=1';
      const params = [];

      if (filter.factory_id) {
        params.push(filter.factory_id);
        sql += ` AND factory_id = $${params.length}`;
      }
      if (filter.status) {
        params.push(filter.status);
        sql += ` AND status = $${params.length}`;
      }
      if (filter.assigned_weaver_id) {
        params.push(filter.assigned_weaver_id);
        sql += ` AND assigned_weaver_id = $${params.length}`;
      }
      if (filter.loom_group) {
        params.push(filter.loom_group);
        sql += ` AND loom_group = $${params.length}`;
      }
      if (filter.is_active !== undefined) {
        params.push(filter.is_active);
        sql += ` AND is_active = $${params.length}`;
      }
      if (filter.loom_number) {
        params.push(filter.loom_number);
        sql += ` AND loom_number = $${params.length}`;
      }
      if (filter._id || filter.id) {
        if (Array.isArray(filter._id || filter.id)) {
          const ids = filter._id || filter.id;
          params.push(ids);
          sql += ` AND id = ANY($${params.length})`;
        } else {
          params.push(filter._id || filter.id);
          sql += ` AND id = $${params.length}`;
        }
      }

      sql += ' ORDER BY id ASC';
      const res = await db.query(sql, params);
      return res.rows.map(r => ({ ...r, _id: r.id }));
    })();
    return new LoomQueryBuilder(promise);
  },

  findOne(filter = {}) {
    const promise = (async () => {
      let sql = 'SELECT * FROM looms WHERE 1=1';
      const params = [];

      if (filter.factory_id) {
        params.push(filter.factory_id);
        sql += ` AND factory_id = $${params.length}`;
      }
      if (filter.loom_number) {
        params.push(filter.loom_number);
        sql += ` AND loom_number = $${params.length}`;
      }
      if (filter.id || filter._id) {
        params.push(filter.id || filter._id);
        sql += ` AND id = $${params.length}`;
      }

      sql += ' LIMIT 1';
      const res = await db.query(sql, params);
      if (!res.rows[0]) return null;
      return { ...res.rows[0], _id: res.rows[0].id };
    })();
    return new LoomQueryBuilder(promise);
  },

  findById(id) {
    return this.findOne({ id });
  },

  async create(data) {
    const {
      loom_number, factory_id, loom_group = null, article_id = null, order_id = null,
      beam_id = null, assigned_weaver_id = null, status = 'offline', rpm = 0, efficiency = 0,
      current_picks = 0, target_picks = null, is_active = true, last_online = null
    } = data;

    const res = await db.query(
      `INSERT INTO looms (loom_number, factory_id, loom_group, article_id, order_id, beam_id, assigned_weaver_id, status, rpm, efficiency, current_picks, target_picks, is_active, last_online)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING *`,
      [loom_number, factory_id, loom_group, article_id, order_id, beam_id, assigned_weaver_id, status, rpm, efficiency, current_picks, target_picks, is_active, last_online]
    );
    return { ...res.rows[0], _id: res.rows[0].id };
  },

  async findByIdAndUpdate(id, update, options = {}) {
    const loom = await this.findById(id);
    if (!loom) return null;

    const loom_number = update.loom_number !== undefined ? update.loom_number : loom.loom_number;
    const loom_group = update.loom_group !== undefined ? update.loom_group : loom.loom_group;
    const article_id = update.article_id !== undefined ? update.article_id : loom.article_id;
    const order_id = update.order_id !== undefined ? update.order_id : loom.order_id;
    const beam_id = update.beam_id !== undefined ? update.beam_id : loom.beam_id;
    const assigned_weaver_id = update.assigned_weaver_id !== undefined ? update.assigned_weaver_id : loom.assigned_weaver_id;
    const status = update.status !== undefined ? update.status : loom.status;
    const rpm = update.rpm !== undefined ? update.rpm : loom.rpm;
    const efficiency = update.efficiency !== undefined ? update.efficiency : loom.efficiency;
    const current_picks = update.current_picks !== undefined ? update.current_picks : loom.current_picks;
    const target_picks = update.target_picks !== undefined ? update.target_picks : loom.target_picks;
    const is_active = update.is_active !== undefined ? update.is_active : loom.is_active;
    const last_online = update.last_online !== undefined ? update.last_online : loom.last_online;

    const res = await db.query(
      `UPDATE looms 
       SET loom_number = $1, loom_group = $2, article_id = $3, order_id = $4, beam_id = $5, assigned_weaver_id = $6, status = $7, rpm = $8, efficiency = $9, current_picks = $10, target_picks = $11, is_active = $12, last_online = $13
       WHERE id = $14 RETURNING *`,
      [loom_number, loom_group, article_id, order_id, beam_id, assigned_weaver_id, status, rpm, efficiency, current_picks, target_picks, is_active, last_online, id]
    );
    const updated = { ...res.rows[0], _id: res.rows[0].id };

    return new LoomQueryBuilder(Promise.resolve(updated));
  },

  async findByIdAndDelete(id) {
    const res = await db.query('DELETE FROM looms WHERE id = $1 RETURNING *', [id]);
    if (res.rows[0]) return { ...res.rows[0], _id: res.rows[0].id };
    return null;
  },

  async countDocuments(filter = {}) {
    let sql = 'SELECT COUNT(*) FROM looms WHERE 1=1';
    const params = [];
    if (filter.factory_id) {
      params.push(filter.factory_id);
      sql += ` AND factory_id = $${params.length}`;
    }
    if (filter.status) {
      params.push(filter.status);
      sql += ` AND status = $${params.length}`;
    }
    if (filter.is_active !== undefined) {
      params.push(filter.is_active);
      sql += ` AND is_active = $${params.length}`;
    }
    const res = await db.query(sql, params);
    return parseInt(res.rows[0].count, 10);
  },

  async updateMany(filter = {}, update = {}) {
    let sql = 'UPDATE looms SET ';
    const setClauses = [];
    const params = [];

    if (update.$set) {
      if (update.$set.loom_group !== undefined) {
        params.push(update.$set.loom_group);
        setClauses.push(`loom_group = $${params.length}`);
      }
    }

    if (setClauses.length === 0) return;

    sql += setClauses.join(', ') + ' WHERE 1=1';

    if (filter.loom_group) {
      params.push(filter.loom_group);
      sql += ` AND loom_group = $${params.length}`;
    }
    if (filter._id && filter._id.$ne) {
      params.push(filter._id.$ne);
      sql += ` AND id != $${params.length}`;
    }

    return await db.query(sql, params);
  }
};

module.exports = Loom;