const db = require('../db');
const Loom = require('./Loom.model');

class LoomGroupQueryBuilder {
  constructor(promise) {
    this.promise = promise;
    this._populates = [];
  }

  populate(field, select) {
    this._populates.push({ field, select });
    return this;
  }

  sort(sortObj) {
    return this;
  }

  select(fields) {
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
    for (let pop of this._populates) {
      const field = typeof pop === 'string' ? pop : pop.field;
      if (field === 'looms' && item.looms) {
        if (Array.isArray(item.looms) && item.looms.length > 0) {
          item.looms = await Loom.find({ _id: item.looms });
        } else {
          item.looms = [];
        }
      }
      if (field === 'assigned_employee_id' && item.assigned_employee_id && typeof item.assigned_employee_id !== 'object') {
        const Employee = require('./Employee.model');
        item.assigned_employee_id = await Employee.findById(item.assigned_employee_id);
      }
    }
  }
}

const LoomGroup = {
  find(filter = {}) {
    const promise = (async () => {
      let sql = 'SELECT * FROM loom_groups WHERE 1=1';
      const params = [];
      if (filter.factory_id) {
        params.push(filter.factory_id);
        sql += ` AND factory_id = $${params.length}`;
      }
      if (filter.name) {
        params.push(filter.name);
        sql += ` AND name = $${params.length}`;
      }
      sql += ' ORDER BY created_at DESC';
      const res = await db.query(sql, params);
      return res.rows.map(r => ({ ...r, _id: r.id }));
    })();
    return new LoomGroupQueryBuilder(promise);
  },

  findOne(filter = {}) {
    const promise = (async () => {
      let sql = 'SELECT * FROM loom_groups WHERE 1=1';
      const params = [];
      if (filter.factory_id) {
        params.push(filter.factory_id);
        sql += ` AND factory_id = $${params.length}`;
      }
      if (filter.name) {
        params.push(filter.name);
        sql += ` AND name = $${params.length}`;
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
    return new LoomGroupQueryBuilder(promise);
  },

  findById(id) {
    return this.findOne({ id });
  },

  async create(data) {
    const {
      name, factory_id, description = '', assigned_employee_id = null, assigned_employee_name = '', looms = []
    } = data;

    const res = await db.query(
      `INSERT INTO loom_groups (name, factory_id, description, assigned_employee_id, assigned_employee_name, looms)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [name, factory_id, description, assigned_employee_id, assigned_employee_name, looms]
    );
    return { ...res.rows[0], _id: res.rows[0].id };
  },

  async findByIdAndUpdate(id, update, options = {}) {
    const group = await this.findById(id);
    if (!group) return null;

    const name = update.name || group.name;
    const description = update.description !== undefined ? update.description : group.description;
    const assigned_employee_id = update.assigned_employee_id !== undefined ? update.assigned_employee_id : group.assigned_employee_id;
    const assigned_employee_name = update.assigned_employee_name !== undefined ? update.assigned_employee_name : group.assigned_employee_name;
    const looms = update.looms !== undefined ? update.looms : group.looms;

    const res = await db.query(
      `UPDATE loom_groups SET name = $1, description = $2, assigned_employee_id = $3, assigned_employee_name = $4, looms = $5, updated_at = CURRENT_TIMESTAMP
       WHERE id = $6 RETURNING *`,
      [name, description, assigned_employee_id, assigned_employee_name, looms, id]
    );
    return { ...res.rows[0], _id: res.rows[0].id };
  },

  async findByIdAndDelete(id) {
    const res = await db.query('DELETE FROM loom_groups WHERE id = $1 RETURNING *', [id]);
    if (res.rows[0]) return { ...res.rows[0], _id: res.rows[0].id };
    return null;
  }
};

module.exports = LoomGroup;
