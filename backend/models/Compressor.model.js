const mongoose = require('mongoose');

const compressorSchema = new mongoose.Schema({
  compressor_number: {
    type: String,
    required: true
  },
  factory_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Factory',
    required: true
  },
  status: {
    type: String,
    enum: ['running', 'stopped', 'maintenance'],
    default: 'stopped'
  },
  current_pressure: Number,
  target_pressure: Number,
  runtime_hours: {
    type: Number,
    default: 0
  },
  last_maintenance: Date,
  next_maintenance: Date,
  is_active: {
    type: Boolean,
    default: true
  },
  created_at: {
    type: Date,
    default: Date.now
  }
}, { collection: 'compressors' });

compressorSchema.index({ factory_id: 1, compressor_number: 1 }, { unique: true });

module.exports = mongoose.model('Compressor', compressorSchema);