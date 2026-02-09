const mongoose = require('mongoose');

const compressorLogSchema = new mongoose.Schema({
  compressor_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Compressor',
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
  pressure: Number,
  runtime_minutes: Number,
  energy_kwh: Number,
  status: {
    type: String,
    enum: ['running', 'stopped']
  }
}, { collection: 'compressor_logs' });

compressorLogSchema.index({ compressor_id: 1, timestamp: -1 });
compressorLogSchema.index({ factory_id: 1, timestamp: -1 });

module.exports = mongoose.model('CompressorLog', compressorLogSchema);