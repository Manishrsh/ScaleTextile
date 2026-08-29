const db = require('../db');
const Employee = require('./Employee.model');
const Loom = require('./Loom.model');

class AttendanceQueryBuilder {
  constructor(promise) {
    this.promise = promise;
    this._populates = [];
  }

  populate(field, select) {
    this._populates.push({ field, select });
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
      if (pop.field === 'employee_id' && item.employee_id && typeof item.employee_id !== 'object') {
        item.employee_id = await Employee.findById(item.employee_id);
      }
      if (pop.field === 'assigned_loom_id' && item.assigned_loom_id && typeof item.assigned_loom_id !== 'object') {
        item.assigned_loom_id = await Loom.findById(item.assigned_loom_id);
      }
    }
  }
}

const Attendance = {
  find(filter = {}) {
    const promise = (async () => {
      let sql = 'SELECT * FROM attendance WHERE 1=1';
      const params = [];

      if (filter.factory_id) {
        params.push(filter.factory_id);
        sql += ` AND factory_id = $${params.length}`;
      }
      if (filter.employee_id) {
        if (typeof filter.employee_id === 'object' && filter.employee_id.$in) {
          params.push(filter.employee_id.$in);
          sql += ` AND employee_id = ANY($${params.length})`;
        } else {
          params.push(filter.employee_id);
          sql += ` AND employee_id = $${params.length}`;
        }
      }
      if (filter.date) {
        if (typeof filter.date === 'object') {
          if (filter.date.$gte) {
            params.push(filter.date.$gte);
            sql += ` AND date >= $${params.length}`;
          }
          if (filter.date.$lte) {
            params.push(filter.date.$lte);
            sql += ` AND date <= $${params.length}`;
          }
        } else {
          params.push(filter.date);
          sql += ` AND date = $${params.length}`;
        }
      }

      sql += ' ORDER BY date DESC';
      const res = await db.query(sql, params);
      return res.rows.map(r => ({ ...r, _id: r.id }));
    })();
    return new AttendanceQueryBuilder(promise);
  },

  findOne(filter = {}) {
    const promise = (async () => {
      let sql = 'SELECT * FROM attendance WHERE 1=1';
      const params = [];

      if (filter.employee_id) {
        params.push(filter.employee_id);
        sql += ` AND employee_id = $${params.length}`;
      }
      if (filter.date) {
        params.push(filter.date);
        sql += ` AND date = $${params.length}`;
      }

      sql += ' LIMIT 1';
      const res = await db.query(sql, params);
      if (!res.rows[0]) return null;
      return { ...res.rows[0], _id: res.rows[0].id };
    })();
    return new AttendanceQueryBuilder(promise);
  },

  async create(data) {
    const {
      employee_id, factory_id, date, punch_in = null, punch_out = null, total_hours = null,
      assigned_loom_id = null, shift = null, status = 'present'
    } = data;

    const res = await db.query(
      `INSERT INTO attendance (employee_id, factory_id, date, punch_in, punch_out, total_hours, assigned_loom_id, shift, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [employee_id, factory_id, date, punch_in, punch_out, total_hours, assigned_loom_id, shift, status]
    );
    const att = { ...res.rows[0], _id: res.rows[0].id };
    att.save = async function() {
      const uRes = await db.query(
        `UPDATE attendance SET punch_in = $1, punch_out = $2, total_hours = $3, status = $4 WHERE id = $5 RETURNING *`,
        [this.punch_in, this.punch_out, this.total_hours, this.status, this.id]
      );
      return { ...uRes.rows[0], _id: uRes.rows[0].id };
    };
    return att;
  }
};

module.exports = Attendance;