const mongoose = require('mongoose');

const enrollmentSchema = new mongoose.Schema({
  id:           { type: String, unique: true },
  student_id:   { type: String, required: true },
  student_name: { type: String },
  email:        { type: String },
  department:   { type: String },
  subject_id:   { type: String },
  subject_code: { type: String },
  subject_name: { type: String },
  class_id:     { type: String },
  class_name:   { type: String },
  section:      { type: String },
  join_code:    { type: String },
  enrolled_via: { type: String, default: 'TEAM_CODE' },
  joined_at:    { type: Date, default: Date.now },
}, { timestamps: true });

module.exports = mongoose.model('Enrollment', enrollmentSchema);
