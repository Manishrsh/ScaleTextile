const mongoose = require('mongoose');

const loomGroupSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true
  },
  factory_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Factory',
    required: true
  },
  description: {
    type: String,
    default: ''
  },
  assigned_employee_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee'
  },
  assigned_employee_name: {
    type: String,
    default: ''
  },
  looms: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Loom'
  }],
  created_at: {
    type: Date,
    default: Date.now
  },
  updated_at: {
    type: Date,
    default: Date.now
  }
}, { collection: 'loom_groups' });

loomGroupSchema.index({ factory_id: 1, name: 1 }, { unique: true });
loomGroupSchema.index({ factory_id: 1 });

module.exports = mongoose.model('LoomGroup', loomGroupSchema);
