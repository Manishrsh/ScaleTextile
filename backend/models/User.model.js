const db = require('../db');
const Role = require('./Role.model');
const Factory = require('./Factory.model');

class UserQueryBuilder {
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
    if (this._populates.includes('role_id') && item.role_id && typeof item.role_id !== 'object') {
      item.role_id = await Role.findById(item.role_id);
    }
    if (this._populates.includes('factory_id') && item.factory_id && typeof item.factory_id !== 'object') {
      item.factory_id = await Factory.findById(item.factory_id);
    }
  }
}

const User = {
  find(filter = {}, projection = null) {
    const promise = (async () => {
      let sql = 'SELECT * FROM users WHERE 1=1';
      const params = [];
      if (filter.is_active !== undefined) {
        params.push(filter.is_active);
        sql += ` AND is_active = $${params.length}`;
      }
      if (filter.factory_id) {
        params.push(filter.factory_id);
        sql += ` AND factory_id = $${params.length}`;
      }
      sql += ' ORDER BY created_at DESC';
      const res = await db.query(sql, params);
      return res.rows.map(r => {
        const u = { ...r, _id: r.id };
        if (projection && projection.password === 0) delete u.password;
        if (projection && projection._id === 0) delete u._id;
        return u;
      });
    })();
    return new UserQueryBuilder(promise);
  },

  findOne(filter = {}, projection = null) {
    const promise = (async () => {
      let sql = 'SELECT * FROM users WHERE 1=1';
      const params = [];

      if (filter.email) {
        params.push(filter.email.trim().toLowerCase());
        sql += ` AND LOWER(email) = $${params.length}`;
      }
      if (filter.user_id) {
        params.push(filter.user_id);
        sql += ` AND user_id = $${params.length}`;
      }
      if (filter.google_id) {
        params.push(filter.google_id);
        sql += ` AND google_id = $${params.length}`;
      }
      if (filter.id || filter._id) {
        params.push(filter.id || filter._id);
        sql += ` AND id = $${params.length}`;
      }

      sql += ' LIMIT 1';
      const res = await db.query(sql, params);
      if (!res.rows[0]) return null;

      const u = { ...res.rows[0], _id: res.rows[0].id };
      if (projection && projection.password === 0) delete u.password;
      if (projection && projection._id === 0) delete u._id;
      return u;
    })();
    return new UserQueryBuilder(promise);
  },

  findById(id, projection = null) {
    return this.findOne({ id }, projection);
  },

  async create(data) {
    const { user_id, email, password = null, name, picture = null, google_id = null, role_id, factory_id = null, phone = null, is_active = true } = data;
    const cleanEmail = email.trim().toLowerCase();
    const res = await db.query(
      `INSERT INTO users (user_id, email, password, name, picture, google_id, role_id, factory_id, phone, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [user_id, cleanEmail, password, name, picture, google_id, role_id, factory_id, phone, is_active]
    );
    return { ...res.rows[0], _id: res.rows[0].id };
  },

  async findOneAndUpdate(filter, update, options = {}) {
    const user = await this.findOne(filter);
    if (!user) return null;

    const google_id = update.google_id !== undefined ? update.google_id : user.google_id;
    const picture = update.picture !== undefined ? update.picture : user.picture;
    const name = update.name || user.name;
    const role_id = update.role_id || user.role_id;
    const factory_id = update.factory_id !== undefined ? update.factory_id : user.factory_id;
    const phone = update.phone !== undefined ? update.phone : user.phone;
    const is_active = update.is_active !== undefined ? update.is_active : user.is_active;

    const res = await db.query(
      `UPDATE users 
       SET google_id = $1, picture = $2, name = $3, role_id = $4, factory_id = $5, phone = $6, is_active = $7, updated_at = CURRENT_TIMESTAMP
       WHERE id = $8 RETURNING *`,
      [google_id, picture, name, role_id, factory_id, phone, is_active, user.id]
    );
    const updated = { ...res.rows[0], _id: res.rows[0].id };

    return new UserQueryBuilder(Promise.resolve(updated));
  },

  async countDocuments(filter = {}) {
    let sql = 'SELECT COUNT(*) FROM users WHERE 1=1';
    const params = [];
    if (filter.is_active !== undefined) {
      params.push(filter.is_active);
      sql += ` AND is_active = $${params.length}`;
    }
    const res = await db.query(sql, params);
    return parseInt(res.rows[0].count, 10);
  }
};

module.exports = User;