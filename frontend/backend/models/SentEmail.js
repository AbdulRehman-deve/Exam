const mongoose = require('mongoose');

const sentEmailSchema = new mongoose.Schema({
  email_id:        { type: String, unique: true },
  from:            { type: String },
  reply_to:        { type: String },
  to:              { type: String, required: true },
  subject:         { type: String },
  text:            { type: String },
  html:            { type: String },
  smtp_delivered:  { type: Boolean, default: false },
  delivery_method: { type: String, enum: ['smtp', 'simulated'], default: 'simulated' },
  message_id:      { type: String },
  sent_at:         { type: Date, default: Date.now },
}, { timestamps: false });

module.exports = mongoose.model('SentEmail', sentEmailSchema);
