const mongoose = require('mongoose');

const employeeSchema = new mongoose.Schema({
  employee_id: {
    type: String,
    required: true,
    unique: true
  },
  name: {
    type: String,
    required: true
  },
  factory_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Factory',
    required: true
  },
  type: {
    type: String,
    enum: ['weaver', 'supervisor', 'technician', 'other'],
    required: true
  },
  phone: String,
  email: String,
  shift: {
    type: String,
    enum: ['A', 'B', 'C', 'flexible']
  },
  is_active: {
    type: Boolean,
    default: true
  },
  hired_date: Date,
  created_at: {
    type: Date,
    default: Date.now
  }
}, { collection: 'employees' });

employeeSchema.index({ employee_id: 1 });
employeeSchema.index({ factory_id: 1 });

module.exports = mongoose.model('Employee', employeeSchema);