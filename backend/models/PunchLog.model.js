const mongoose = require('mongoose');

const punchLogSchema = new mongoose.Schema({
  employee_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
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
  punch_type: {
    type: String,
    enum: ['IN', 'OUT'],
    required: true
  },
  device_id: String
}, { collection: 'punch_logs' });

punchLogSchema.index({ employee_id: 1, timestamp: -1 });
punchLogSchema.index({ factory_id: 1, timestamp: -1 });

module.exports = mongoose.model('PunchLog', punchLogSchema);