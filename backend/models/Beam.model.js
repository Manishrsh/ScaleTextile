const mongoose = require('mongoose');

const beamSchema = new mongoose.Schema({
  beam_number: {
    type: String,
    required: true
  },
  factory_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Factory',
    required: true
  },
  order_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Order'
  },
  total_length: {
    type: Number,
    required: true
  },
  used_length: {
    type: Number,
    default: 0
  },
  remaining_length: Number,
  warp_count: Number,
  status: {
    type: String,
    enum: ['available', 'in_use', 'exhausted'],
    default: 'available'
  },
  assigned_loom_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Loom'
  },
  created_at: {
    type: Date,
    default: Date.now
  }
}, { collection: 'beams' });

beamSchema.index({ factory_id: 1, beam_number: 1 }, { unique: true });
beamSchema.index({ status: 1 });

module.exports = mongoose.model('Beam', beamSchema);