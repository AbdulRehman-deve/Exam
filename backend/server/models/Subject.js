const mongoose = require('mongoose');

const classSchema = new mongoose.Schema({
  id:       { type: String },
  name:     { type: String },
  session:  { type: String },
  semester: { type: String },
  degree:   { type: String },
  join_code:{ type: String },
}, { _id: false });

const subjectSchema = new mongoose.Schema({
  id:          { type: String },
  subject_id:  { type: String },
  code:        { type: String, required: true, unique: true },
  name:        { type: String, required: true },
  department:  { type: String },
  icon:        { type: String, default: '📚' },
  description: { type: String },
  classes:     [classSchema],
}, { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } });

module.exports = mongoose.model('Subject', subjectSchema);
