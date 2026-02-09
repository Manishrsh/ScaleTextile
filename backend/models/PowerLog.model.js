const mongoose = require('mongoose');

const powerLogSchema = new mongoose.Schema({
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
  phase_r: {
    voltage: Number,
    current: Number,
    power_factor: Number
  },
  phase_y: {
    voltage: Number,
    current: Number,
    power_factor: Number
  },
  phase_b: {
    voltage: Number,
    current: Number,
    power_factor: Number
  },
  frequency: Number,
  total_kwh: Number,
  loom_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Loom'
  },
  compressor_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Compressor'
  },
  section: String,
  shift: {
    type: String,
    enum: ['A', 'B', 'C']
  }
}, { collection: 'power_logs' });

powerLogSchema.index({ factory_id: 1, timestamp: -1 });
powerLogSchema.index({ loom_id: 1, timestamp: -1 });
powerLogSchema.index({ timestamp: -1 });

module.exports = mongoose.model('PowerLog', powerLogSchema);