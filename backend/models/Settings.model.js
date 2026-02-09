const mongoose = require('mongoose');

const settingsSchema = new mongoose.Schema({
  factory_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Factory',
    required: true,
    unique: true
  },
  shift_timings: {
    shift_a: {
      start: String,
      end: String
    },
    shift_b: {
      start: String,
      end: String
    },
    shift_c: {
      start: String,
      end: String
    }
  },
  thresholds: {
    humidity: {
      min: Number,
      max: Number
    },
    temperature: {
      min: Number,
      max: Number
    },
    power_imbalance: Number,
    long_stop_minutes: Number,
    efficiency_target: Number
  },
  whatsapp: {
    enabled: {
      type: Boolean,
      default: false
    },
    phone_numbers: [String]
  },
  updated_at: {
    type: Date,
    default: Date.now
  }
}, { collection: 'settings' });

settingsSchema.index({ factory_id: 1 });

module.exports = mongoose.model('Settings', settingsSchema);