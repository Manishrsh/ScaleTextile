const mongoose = require('mongoose');

const factorySchema = new mongoose.Schema({
  name: {
    type: String,
    required: true
  },
  code: {
    type: String,
    required: true,
    unique: true
  },
  location: String,
  owner_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  total_looms: {
    type: Number,
    default: 0
  },
  total_employees: {
    type: Number,
    default: 0
  },
  is_active: {
    type: Boolean,
    default: true
  },
  created_at: {
    type: Date,
    default: Date.now
  }
}, { collection: 'factories' });

factorySchema.index({ code: 1 });
factorySchema.index({ owner_id: 1 });

module.exports = mongoose.model('Factory', factorySchema);