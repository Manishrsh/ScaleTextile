const db = require('../db');

const Role = {
  async find(filter = {}) {
    const res = await db.query('SELECT * FROM roles ORDER BY id ASC');
    return res.rows.map(r => ({ ...r, _id: r.id }));
  },

  async findOne(filter) {
    if (filter.name) {
      const res = await db.query('SELECT * FROM roles WHERE name = $1 LIMIT 1', [filter.name]);
      if (res.rows[0]) return { ...res.rows[0], _id: res.rows[0].id };
    }
    if (filter._id || filter.id) {
      return this.findById(filter._id || filter.id);
    }
    return null;
  },

  async findById(id) {
    const res = await db.query('SELECT * FROM roles WHERE id = $1', [id]);
    if (res.rows[0]) return { ...res.rows[0], _id: res.rows[0].id };
    return null;
  },

  async create(data) {
    const { name, permissions = { menus: [], apis: [] }, description = '' } = data;
    const res = await db.query(
      `INSERT INTO roles (name, permissions, description)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [name, JSON.stringify(permissions), description]
    );
    return { ...res.rows[0], _id: res.rows[0].id };
  },

  async updateOne(filter, update) {
    if (filter.name) {
      const { permissions, description } = update;
      const res = await db.query(
        `UPDATE roles SET permissions = COALESCE($1, permissions), description = COALESCE($2, description)
         WHERE name = $3 RETURNING *`,
        [permissions ? JSON.stringify(permissions) : null, description, filter.name]
      );
      if (res.rows[0]) return { ...res.rows[0], _id: res.rows[0].id };
    }
    return null;
  },

  async findByIdAndUpdate(id, update, options = {}) {
    const role = await this.findById(id);
    if (!role) return null;

    const name = update.name || role.name;
    const permissions = update.permissions ? JSON.stringify(update.permissions) : JSON.stringify(role.permissions);
    const description = update.description !== undefined ? update.description : role.description;

    const res = await db.query(
      `UPDATE roles SET name = $1, permissions = $2, description = $3 WHERE id = $4 RETURNING *`,
      [name, permissions, description, id]
    );
    return { ...res.rows[0], _id: res.rows[0].id };
  },

  async findByIdAndDelete(id) {
    const res = await db.query('DELETE FROM roles WHERE id = $1 RETURNING *', [id]);
    if (res.rows[0]) return { ...res.rows[0], _id: res.rows[0].id };
    return null;
  }
};

module.exports = Role;
