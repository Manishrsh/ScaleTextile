const mongoose = require('mongoose');

const humidityLogSchema = new mongoose.Schema({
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
  humidity: {
    type: Number,
    required: true
  },
  temperature: {
    type: Number,
    required: true
  },
  sensor_id: String,
  location: String
}, { collection: 'humidity_logs' });

humidityLogSchema.index({ factory_id: 1, timestamp: -1 });
humidityLogSchema.index({ timestamp: -1 });

module.exports = mongoose.model('HumidityLog', humidityLogSchema);