const mongoose = require('mongoose');

const labQuestionSchema = new mongoose.Schema({
  id:              { type: Number },
  type:            { type: String, default: 'coding' },
  title:           { type: String },
  statement:       { type: String },
  description:     { type: String },
  starter_code:    { type: String },
  expected_output: { type: String },
  hints:           { type: String },
  marks:           { type: Number, default: 10 },
  options:         [String],
}, { _id: false });

const labSchema = new mongoose.Schema({
  id:              { type: String },
  lab_id:          { type: String, unique: true },
  title:           { type: String, required: true },
  subject_id:      { type: String },
  subject_name:    { type: String },
  class_id:        { type: String },
  class_name:      { type: String },
  course_code:     { type: String },
  class_section:   { type: String },
  teacher_name:    { type: String },
  lab_number:      { type: mongoose.Schema.Types.Mixed },
  description:     { type: String },
  duration_minutes:{ type: Number, default: 60 },
  total_marks:     { type: Number, default: 20 },
  questions:       [labQuestionSchema],
  is_active:       { type: Boolean, default: true },
  due_date:        { type: Date },
  assigned_students: [String],
  assigned_at:       { type: Date },
  assigned_by:       { type: String },
}, { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } });

module.exports = mongoose.model('Lab', labSchema);
