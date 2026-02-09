const mongoose = require('mongoose');

const longStopSchema = new mongoose.Schema({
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
  start_time: {
    type: Date,
    required: true
  },
  end_time: Date,
  duration_minutes: Number,
  reason: {
    type: String,
    enum: ['warp_break', 'filling_break', 'power_failure', 'maintenance', 'other']
  },
  shift: {
    type: String,
    enum: ['A', 'B', 'C']
  },
  resolved: {
    type: Boolean,
    default: false
  },
  notes: String
}, { collection: 'long_stops' });

longStopSchema.index({ loom_id: 1, start_time: -1 });
longStopSchema.index({ factory_id: 1, start_time: -1 });

module.exports = mongoose.model('LongStop', longStopSchema);