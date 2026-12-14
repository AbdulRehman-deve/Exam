const mongoose = require('mongoose');

const teacherSchema = new mongoose.Schema({
  teacher_id:      { type: String, unique: true },
  username:        { type: String, required: true, unique: true, lowercase: true, trim: true },
  full_name:       { type: String, required: true, trim: true },
  email:           { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone:           { type: String, default: '' },
  phone_number:    { type: String, default: '' },
  mac_address:     { type: String, uppercase: true, trim: true, default: '' },
  ip_address:      { type: String, trim: true, default: '' },
  department:      { type: String, default: 'Computer Science' },
  role:            { type: String, default: 'teacher' },
  passwordHash:    { type: String, select: false },
  password:        { type: String, select: false },
  profile_picture: { type: String, default: '' },
  avatar_url:      { type: String, default: '' },
  otp_hash:        { type: String },
  otp_expires:     { type: Date },
  otp_attempts:         { type: Number, default: 0 },
  otp_resend_at:        { type: Date },
  failedLoginAttempts:  { type: Number, default: 0 },
  lockUntil:            { type: Date, default: null },
  lastFailedLoginAt:    { type: Date, default: null },
  twoFactorEnabled:     { type: Boolean, default: false },
  twoFactorSecret:      { type: String, select: false, default: null },
  twoFactorBackupCodes: { type: [String], select: false, default: [] },
  knownDevices:         { type: [String], default: [] },
}, { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } });

module.exports = mongoose.model('Teacher', teacherSchema);
