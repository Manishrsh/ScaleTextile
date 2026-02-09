const mongoose = require('mongoose');

const alertSchema = new mongoose.Schema({
  factory_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Factory',
    required: true
  },
  type: {
    type: String,
    enum: ['power_imbalance', 'machine_offline', 'humidity_threshold', 'compressor_maintenance', 'long_stop', 'abnormal_consumption'],
    required: true
  },
  severity: {
    type: String,
    enum: ['low', 'medium', 'high', 'critical'],
    default: 'medium'
  },
  message: {
    type: String,
    required: true
  },
  loom_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Loom'
  },
  compressor_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Compressor'
  },
  is_resolved: {
    type: Boolean,
    default: false
  },
  resolved_at: Date,
  created_at: {
    type: Date,
    default: Date.now
  }
}, { collection: 'alerts' });

alertSchema.index({ factory_id: 1, created_at: -1 });
alertSchema.index({ is_resolved: 1 });

module.exports = mongoose.model('Alert', alertSchema);