const mongoose = require('mongoose');

const articleSchema = new mongoose.Schema({
  article_code: {
    type: String,
    required: true,
    unique: true
  },
  name: String,
  factory_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Factory',
    required: true
  },
  warp_count: Number,
  weft_count: Number,
  width: Number,
  picks_per_inch: Number,
  created_at: {
    type: Date,
    default: Date.now
  }
}, { collection: 'articles' });

articleSchema.index({ article_code: 1 });
articleSchema.index({ factory_id: 1 });

module.exports = mongoose.model('Article', articleSchema);