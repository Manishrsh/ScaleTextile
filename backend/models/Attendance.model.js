const mongoose = require('mongoose');

const attendanceSchema = new mongoose.Schema({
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
  date: {
    type: Date,
    required: true
  },
  punch_in: Date,
  punch_out: Date,
  total_hours: Number,
  assigned_loom_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Loom'
  },
  shift: {
    type: String,
    enum: ['A', 'B', 'C']
  },
  status: {
    type: String,
    enum: ['present', 'absent', 'half_day'],
    default: 'present'
  }
}, { collection: 'attendance' });

attendanceSchema.index({ employee_id: 1, date: -1 });
attendanceSchema.index({ factory_id: 1, date: -1 });

module.exports = mongoose.model('Attendance', attendanceSchema);