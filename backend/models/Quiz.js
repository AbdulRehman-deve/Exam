const mongoose = require('mongoose');

const rubricCriterionSchema = new mongoose.Schema({
  criterion:     { type: String, required: true },
  maximum_marks: { type: Number, required: true },
  description:   { type: String, default: '' },
}, { _id: false });

const questionSchema = new mongoose.Schema({
  id:              { type: Number },
  question_id:     { type: String },
  type:            { type: String, enum: ['mcq', 'true_false', 'fill_blank', 'short', 'long', 'descriptive', 'theory', 'coding', 'math', 'lab'], default: 'mcq' },
  question:        { type: String, required: true },
  options:         [String],
  correct_index:   { type: Number },
  expected_answer: { type: String, default: '' },
  marks:           { type: Number, default: 5 },
  starter_text:    { type: String },
  starter_code:    { type: String },
  rubric: {
    criteria:                [rubricCriterionSchema],
    required_concepts:       [String],
    acceptable_alternatives: [String],
    critical_errors:         [String],
    require_working:         { type: Boolean, default: false },
    rubric_version:          { type: Number, default: 1 },
    approved:                { type: Boolean, default: true },
  },
}, { _id: false });

const quizSchema = new mongoose.Schema({
  id:                 { type: String },
  quiz_id:            { type: String, unique: true },
  title:              { type: String, required: true },
  course_code:        { type: String, default: 'CS-201' },
  quiz_type:          { type: String, default: 'Midterm Exam' },
  class_section:      { type: String, default: 'BSCS-4A' },
  teacher_name:       { type: String },
  access_code:        { type: String, required: true },
  duration_minutes:   { type: Number, default: 30, min: 20, max: 120 },
  exam_date:          { type: String },
  start_time:         { type: String },
  end_time:           { type: String },
  utc_offset_minutes: { type: Number },
  integrity_sig:      { type: String },
  grace_period_minutes:{ type: Number, default: 0 },
  instructions:       { type: String },
  questions:          [questionSchema],
  is_active:          { type: Boolean, default: true },
}, { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } });

module.exports = mongoose.model('Quiz', quizSchema);
