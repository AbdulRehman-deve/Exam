const mongoose = require('mongoose');

const studentSchema = new mongoose.Schema({
  student_id:          { type: String, required: true, unique: true, trim: true },
  registration_number: { type: String, trim: true },
  full_name:           { type: String, required: true, trim: true },
  email:               { type: String, required: true, unique: true, lowercase: true, trim: true },
  department:          { type: String, default: 'Computer Science' },
  section:             { type: String, default: 'BSCS-4A' },
  academic_batch:      { type: String },
  avatar:              { type: String, default: '' },
  profile_picture:     { type: String, default: '' },
  phone:               { type: String, default: '' },
  phone_number:        { type: String, default: '' },
  mac_address:         { type: String, uppercase: true, trim: true, default: '' },
  ip_address:          { type: String, trim: true, default: '' },
  class_id:            { type: String },
  password:            { type: String },
  otp_hash:            { type: String },
  otp_expires:         { type: Date },
  otp_attempts:        { type: Number, default: 0 },
  otp_resend_at:       { type: Date },
  last_login:          { type: Date },
}, { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } });

module.exports = mongoose.model('Student', studentSchema);
