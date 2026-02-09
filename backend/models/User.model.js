const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  user_id: {
    type: String,
    required: true,
    unique: true
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true
  },
  password: {
    type: String,
    required: function() { return !this.google_id; }
  },
  name: {
    type: String,
    required: true
  },
  picture: String,
  google_id: String,
  role_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Role',
    required: true
  },
  factory_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Factory'
  },
  phone: String,
  is_active: {
    type: Boolean,
    default: true
  },
  created_at: {
    type: Date,
    default: Date.now
  },
  updated_at: {
    type: Date,
    default: Date.now
  }
}, { collection: 'users' });

userSchema.index({ email: 1 });
userSchema.index({ user_id: 1 });
userSchema.index({ factory_id: 1 });

module.exports = mongoose.model('User', userSchema);