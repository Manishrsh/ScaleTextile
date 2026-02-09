const mongoose = require('mongoose');

const loomLogSchema = new mongoose.Schema({
  loom_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Loom',
    required: true
  },
  factory_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Factory',
    required: true
  },
  timestamp: {
    type: Date,
    required: true,
    default: Date.now
  },
  status: {
    type: String,
    enum: ['running', 'stopped', 'waiting', 'offline'],
    required: true
  },
  rpm: Number,
  picks: Number,
  stop_reason: {
    type: String,
    enum: ['warp_break', 'filling_break', 'power_failure', 'maintenance', 'other', null]
  },
  efficiency: Number,
  shift: {
    type: String,
    enum: ['A', 'B', 'C']
  }
}, { collection: 'loom_logs' });

loomLogSchema.index({ loom_id: 1, timestamp: -1 });
loomLogSchema.index({ factory_id: 1, timestamp: -1 });
loomLogSchema.index({ timestamp: -1 });

module.exports = mongoose.model('LoomLog', loomLogSchema);