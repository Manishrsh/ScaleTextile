const mongoose = require('mongoose');

const roleSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    unique: true,
    enum: ['SaaS Owner', 'Factory Admin', 'Supervisor', 'Weaver']
  },
  permissions: {
    menus: [String],
    apis: [String]
  },
  description: String,
  created_at: {
    type: Date,
    default: Date.now
  }
}, { collection: 'roles' });

module.exports = mongoose.model('Role', roleSchema);