const mongoose = require('mongoose');

const userSessionSchema = new mongoose.Schema({
  user_id: {
    type: String,
    required: true
  },
  session_token: {
    type: String,
    required: true,
    unique: true
  },
  expires_at: {
    type: Date,
    required: true
  },
  created_at: {
    type: Date,
    default: Date.now
  }
}, { collection: 'user_sessions' });

userSessionSchema.index({ session_token: 1 });
userSessionSchema.index({ user_id: 1 });
userSessionSchema.index({ expires_at: 1 });

module.exports = mongoose.model('UserSession', userSessionSchema);