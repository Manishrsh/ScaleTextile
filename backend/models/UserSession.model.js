const db = require('../db');

const UserSession = {
  async findOne(filter) {
    if (filter.session_token) {
      const res = await db.query('SELECT * FROM user_sessions WHERE session_token = $1 LIMIT 1', [filter.session_token]);
      if (res.rows[0]) return { ...res.rows[0], _id: res.rows[0].id };
    }
    return null;
  },

  async create(data) {
    const { user_id, session_token, expires_at } = data;
    const res = await db.query(
      `INSERT INTO user_sessions (user_id, session_token, expires_at)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [user_id, session_token, expires_at]
    );
    return { ...res.rows[0], _id: res.rows[0].id };
  },

  async deleteOne(filter) {
    if (filter.session_token) {
      await db.query('DELETE FROM user_sessions WHERE session_token = $1', [filter.session_token]);
    } else if (filter._id || filter.id) {
      await db.query('DELETE FROM user_sessions WHERE id = $1', [filter._id || filter.id]);
    }
  },

  async deleteMany(filter) {
    if (filter.expires_at && filter.expires_at.$lt) {
      await db.query('DELETE FROM user_sessions WHERE expires_at < $1', [filter.expires_at.$lt]);
    }
  }
};

module.exports = UserSession;