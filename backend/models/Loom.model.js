const mongoose = require('mongoose');

const loomSchema = new mongoose.Schema({
  loom_number: {
    type: String,
    required: true
  },
  factory_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Factory',
    required: true
  },
  loom_group: {
    type: String,
    default: null
  },
  article_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Article'
  },
  order_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Order'
  },
  beam_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Beam'
  },
  assigned_weaver_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee'
  },
  status: {
    type: String,
    enum: ['running', 'stopped', 'waiting', 'offline', 'maintenance'],
    default: 'offline'
  },
  rpm: {
    type: Number,
    default: 0
  },
  efficiency: {
    type: Number,
    default: 0
  },
  current_picks: {
    type: Number,
    default: 0
  },
  target_picks: Number,
  is_active: {
    type: Boolean,
    default: true
  },
  last_online: Date,
  created_at: {
    type: Date,
    default: Date.now
  }
}, { collection: 'looms' });

loomSchema.index({ factory_id: 1, loom_number: 1 }, { unique: true });
loomSchema.index({ status: 1 });
loomSchema.index({ assigned_weaver_id: 1 });
loomSchema.index({ factory_id: 1, loom_group: 1 });

module.exports = mongoose.model('Loom', loomSchema);