const db = require('../db');
const Article = require('./Article.model');

class OrderQueryBuilder {
  constructor(promise) {
    this.promise = promise;
    this._populates = [];
  }

  populate(field) {
    this._populates.push(field);
    return this;
  }

  async then(resolve, reject) {
    try {
      let res = await this.promise;
      if (!res) return resolve(null);

      if (Array.isArray(res)) {
        for (let item of res) {
          await this._applyPopulate(item);
        }
      } else {
        await this._applyPopulate(res);
      }
      resolve(res);
    } catch (err) {
      reject(err);
    }
  }

  async _applyPopulate(item) {
    if (!item) return;
    if (this._populates.includes('article_id') && item.article_id && typeof item.article_id !== 'object') {
      item.article_id = await Article.findById(item.article_id);
    }
  }
}

const Order = {
  find(filter = {}) {
    const promise = (async () => {
      let sql = 'SELECT * FROM orders WHERE 1=1';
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
    })();
    return new OrderQueryBuilder(promise);
  },

  findOne(filter = {}) {
    const promise = (async () => {
      let sql = 'SELECT * FROM orders WHERE 1=1';
      const params = [];
      if (filter.order_number) {
        params.push(filter.order_number);
        sql += ` AND order_number = $${params.length}`;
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
    return new OrderQueryBuilder(promise);
  },

  findById(id) {
    return this.findOne({ id });
  },

  async create(data) {
    const {
      order_number, factory_id, article_id, customer_name = '', total_length, produced_length = 0,
      remaining_length = null, start_date = null, target_date = null, completion_date = null, status = 'pending'
    } = data;
    const calcRemaining = remaining_length !== null ? remaining_length : (total_length - produced_length);

    const res = await db.query(
      `INSERT INTO orders (order_number, factory_id, article_id, customer_name, total_length, produced_length, remaining_length, start_date, target_date, completion_date, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [order_number, factory_id, article_id, customer_name, total_length, produced_length, calcRemaining, start_date, target_date, completion_date, status]
    );
    return { ...res.rows[0], _id: res.rows[0].id };
  },

  async findByIdAndUpdate(id, update, options = {}) {
    const order = await this.findById(id);
    if (!order) return null;

    const customer_name = update.customer_name !== undefined ? update.customer_name : order.customer_name;
    const total_length = update.total_length !== undefined ? update.total_length : order.total_length;
    const produced_length = update.produced_length !== undefined ? update.produced_length : order.produced_length;
    const remaining_length = total_length - produced_length;
    const status = update.status !== undefined ? update.status : order.status;
    const target_date = update.target_date !== undefined ? update.target_date : order.target_date;

    const res = await db.query(
      `UPDATE orders SET customer_name = $1, total_length = $2, produced_length = $3, remaining_length = $4, status = $5, target_date = $6
       WHERE id = $7 RETURNING *`,
      [customer_name, total_length, produced_length, remaining_length, status, target_date, id]
    );
    return { ...res.rows[0], _id: res.rows[0].id };
  },

  async findByIdAndDelete(id) {
    const res = await db.query('DELETE FROM orders WHERE id = $1 RETURNING *', [id]);
    if (res.rows[0]) return { ...res.rows[0], _id: res.rows[0].id };
    return null;
  }
};

module.exports = Order;