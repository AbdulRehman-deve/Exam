const mongoose = require('mongoose');

const activeSessionSchema = new mongoose.Schema({
  session_token:  { type: String },
  student_id:     { type: String, required: true, unique: true },
  student_name:   { type: String },
  student_email:  { type: String },
  email:          { type: String },
  section:        { type: String, default: 'BSCS-4A' },
  department:     { type: String, default: 'Computer Science' },
  quiz_id:        { type: String },
  teacher_name:   { type: String },
  started_at:     { type: Date, default: Date.now },
  last_heartbeat: { type: Date, default: Date.now },
  client_info:    { type: String, default: 'Exam Workstation' },
  violations_count:{ type: Number, default: 0 },
  violation_logs: [{
    id:          { type: String },
    type:        { type: String },
    description: { type: String },
    screenshot:  { type: String },
    timestamp:   { type: String },
  }],
  tab_switches:   { type: Number, default: 0 },
  status:         { type: String, enum: ['ACTIVE', 'ENDED', 'EXPIRED', 'FROZEN'], default: 'ACTIVE' },
  is_frozen:      { type: Boolean, default: false },
  freeze_reason:  { type: String, default: null }, // 'inactivity' | 'teacher_manual' | 'violation_limit'
  frozen_at:      { type: Date, default: null },
  unfrozen_at:    { type: Date, default: null },
  deduct_seconds: { type: Number, default: 0 },
  elapsed_seconds:{ type: Number, default: 0 },
  is_submitted:   { type: Boolean, default: false },
}, { timestamps: true });

module.exports = mongoose.model('ActiveSession', activeSessionSchema);
