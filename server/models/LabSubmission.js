const mongoose = require('mongoose');

const labSubmissionSchema = new mongoose.Schema({
  id:                 { type: String },
  submission_id:      { type: String, unique: true },
  lab_id:             { type: String, required: true },
  lab_number:         { type: String },
  lab_title:          { type: String },
  course_code:        { type: String },
  class_section:      { type: String },
  student_id:         { type: String, required: true },
  student_name:       { type: String },
  student_email:      { type: String },
  class_id:           { type: String },
  answers:            [mongoose.Schema.Types.Mixed],
  questions_progress: { type: mongoose.Schema.Types.Mixed, default: {} },
  status:             { type: String, default: 'SUBMITTED' },
  submitted_at:       { type: Date },
  submitted_at_iso:   { type: String },
  total_marks:        { type: Number, default: 0 },
  obtained_marks:     { type: Number, default: 0 },
  feedback:           { type: String },
}, { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } });

module.exports = mongoose.model('LabSubmission', labSubmissionSchema);
