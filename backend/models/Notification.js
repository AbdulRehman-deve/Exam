const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  id:         { type: String, unique: true },
  student_id: { type: String, default: 'ALL' },
  title:      { type: String, required: true },
  message:    { type: String, required: true },
  type:       { type: String, default: 'INFO' },
  read:       { type: Boolean, default: false },
  created_at: { type: Date, default: Date.now },
}, { timestamps: true });

module.exports = mongoose.model('Notification', notificationSchema);
