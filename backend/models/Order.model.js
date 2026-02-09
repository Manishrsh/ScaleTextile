const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema({
  order_number: {
    type: String,
    required: true,
    unique: true
  },
  factory_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Factory',
    required: true
  },
  article_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Article',
    required: true
  },
  customer_name: String,
  total_length: {
    type: Number,
    required: true
  },
  produced_length: {
    type: Number,
    default: 0
  },
  remaining_length: Number,
  start_date: Date,
  target_date: Date,
  completion_date: Date,
  status: {
    type: String,
    enum: ['pending', 'in_progress', 'completed', 'cancelled'],
    default: 'pending'
  },
  created_at: {
    type: Date,
    default: Date.now
  }
}, { collection: 'orders' });

orderSchema.index({ order_number: 1 });
orderSchema.index({ factory_id: 1, status: 1 });

module.exports = mongoose.model('Order', orderSchema);