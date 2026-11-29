const mongoose = require('mongoose');

const questionSchema = new mongoose.Schema({
  id:           { type: Number },
  type:         { type: String, enum: ['mcq', 'theory', 'coding'], default: 'mcq' },
  question:     { type: String, required: true },
  options:      [String],
  correct_index:{ type: Number },
  marks:        { type: Number, default: 5 },
  starter_text: { type: String },
  starter_code: { type: String },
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
