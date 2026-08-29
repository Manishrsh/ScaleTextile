const db = require('../db');

const Article = {
  async find(filter = {}) {
    let sql = 'SELECT * FROM articles WHERE 1=1';
    const params = [];
    if (filter.factory_id) {
      params.push(filter.factory_id);
      sql += ` AND factory_id = $${params.length}`;
    }
    if (filter.article_code) {
      params.push(filter.article_code);
      sql += ` AND article_code = $${params.length}`;
    }
    sql += ' ORDER BY created_at DESC';
    const res = await db.query(sql, params);
    return res.rows.map(r => ({ ...r, _id: r.id }));
  },

  async findOne(filter) {
    if (filter.article_code) {
      const res = await db.query('SELECT * FROM articles WHERE article_code = $1 LIMIT 1', [filter.article_code]);
      if (res.rows[0]) return { ...res.rows[0], _id: res.rows[0].id };
    }
    if (filter._id || filter.id) {
      return this.findById(filter._id || filter.id);
    }
    return null;
  },

  async findById(id) {
    const res = await db.query('SELECT * FROM articles WHERE id = $1', [id]);
    if (res.rows[0]) return { ...res.rows[0], _id: res.rows[0].id };
    return null;
  },

  async create(data) {
    const { article_code, name = '', factory_id, warp_count = 0, weft_count = 0, width = 0, picks_per_inch = 0 } = data;
    const res = await db.query(
      `INSERT INTO articles (article_code, name, factory_id, warp_count, weft_count, width, picks_per_inch)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [article_code, name, factory_id, warp_count, weft_count, width, picks_per_inch]
    );
    return { ...res.rows[0], _id: res.rows[0].id };
  },

  async findByIdAndUpdate(id, update, options = {}) {
    const article = await this.findById(id);
    if (!article) return null;

    const name = update.name !== undefined ? update.name : article.name;
    const warp_count = update.warp_count !== undefined ? update.warp_count : article.warp_count;
    const weft_count = update.weft_count !== undefined ? update.weft_count : article.weft_count;
    const width = update.width !== undefined ? update.width : article.width;
    const picks_per_inch = update.picks_per_inch !== undefined ? update.picks_per_inch : article.picks_per_inch;

    const res = await db.query(
      `UPDATE articles SET name = $1, warp_count = $2, weft_count = $3, width = $4, picks_per_inch = $5 WHERE id = $6 RETURNING *`,
      [name, warp_count, weft_count, width, picks_per_inch, id]
    );
    return { ...res.rows[0], _id: res.rows[0].id };
  },

  async findByIdAndDelete(id) {
    const res = await db.query('DELETE FROM articles WHERE id = $1 RETURNING *', [id]);
    if (res.rows[0]) return { ...res.rows[0], _id: res.rows[0].id };
    return null;
  }
};

module.exports = Article;