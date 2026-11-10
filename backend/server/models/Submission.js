const mongoose = require('mongoose');

const violationSchema = new mongoose.Schema({
  id:          { type: String },
  type:        { type: String },
  description: { type: String },
  screenshot:  { type: String },
  timestamp:   { type: String },
}, { _id: false });

const submissionSchema = new mongoose.Schema({
  id:                 { type: String },
  submission_id:      { type: String, unique: true },
  quiz_id:            { type: String },
  access_code:        { type: String },
  quiz_title:         { type: String },
  course_code:        { type: String, default: 'CS-201' },
  quiz_type:          { type: String, default: 'Midterm Exam' },
  class_section:      { type: String, default: 'BSCS-4A' },
  teacher_name:       { type: String },
  student_id:         { type: String, required: true },
  student_name:       { type: String },
  student_email:      { type: String },
  answers:            mongoose.Schema.Types.Mixed,
  dev_cpp_code:       { type: String, default: '' },
  submitted_at:       { type: Date, default: Date.now },
  elapsed_seconds:    { type: Number, default: 0 },
  duration_seconds:   { type: Number, default: 1800 },
  submission_status:  { type: String, enum: ['ON_TIME', 'AUTO_SUBMITTED', 'LATE'], default: 'ON_TIME' },
  late_seconds:       { type: Number, default: 0 },
  late_label:         { type: String, default: 'On Time' },
  violations_count:   { type: Number, default: 0 },
  violation_logs:     [violationSchema],
  score:              { type: Number, default: null },
  total_marks:        { type: Number, default: 0 },
  obtained_marks:     { type: Number, default: 0 },
  percentage:         { type: Number, default: 0 },
  grade:              { type: String },
  teacher_feedback:   { type: String, default: '' },
  is_late:            { type: Boolean, default: false },
  tab_switches:       { type: Number, default: 0 },
  flagged:            { type: Boolean, default: false },
}, { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } });

module.exports = mongoose.model('Submission', submissionSchema);
