// ============================================================================
// Nigraan — Institutional Question Bank Model (Normalized & Scaled)
// ============================================================================
const mongoose = require('mongoose');
const crypto = require('crypto');

const questionBankSchema = new mongoose.Schema({
  id:             { type: String, unique: true, index: true },
  course_code:    { type: String, required: true, uppercase: true, trim: true, index: true },
  class_section:  { type: String, required: true, uppercase: true, trim: true, index: true },
  subject_id:     { type: String, trim: true },
  subject_name:   { type: String, default: '', trim: true },
  topic:          { type: String, required: true, trim: true, index: true },
  topic_ref:      { type: String, trim: true }, // Normalized slug reference
  title:          { type: String, required: true, trim: true },
  type:           { type: String, enum: ['coding', 'mcq', 'theory'], default: 'coding', index: true },
  statement:      { type: String, required: true, trim: true },
  marks:          { type: Number, default: 10, min: 0, max: 100 },
  starter_code:   { type: String, default: '' },
  options:        [{ type: String, trim: true }],
  correct_index:  { type: Number, default: 0, min: 0, max: 10 },
  hints:          { type: String, default: '', trim: true },
  teacher_id:     { type: String, trim: true, index: true },
  teacher_name:   { type: String, default: 'Faculty Instructor', trim: true },
  source:         { type: String, enum: ['manual', 'lab_auto', 'quiz_auto', 'imported'], default: 'manual', index: true },
  source_id:      { type: String, trim: true },
  content_hash:   { type: String, index: true }, // Fingerprint for deduplication and memory savings
}, {
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// ── Compound Indexes for High-Scale & Low-Memory Querying ────────────────────
// 1. Primary class question bank query (Subject + Section + Topic)
questionBankSchema.index({ course_code: 1, class_section: 1, topic: 1 });

// 2. Querying by Subject + Topic + Question Type (for specific lab task types)
questionBankSchema.index({ course_code: 1, topic: 1, type: 1 });

// 3. Topic grouping and reverse chronological order
questionBankSchema.index({ topic: 1, created_at: -1 });

// 4. Source deduplication index (to quickly match source lab / quiz items)
questionBankSchema.index({ source: 1, source_id: 1 });

// 5. Full-Text Search index for memory-efficient text matching (avoids heavy regex collection scans)
questionBankSchema.index(
  { title: 'text', statement: 'text', hints: 'text', topic: 'text' },
  { weights: { title: 5, topic: 3, statement: 2, hints: 1 }, name: 'qb_fulltext_idx' }
);

// ── Content Hash Helper for Memory Deduplication ────────────────────────────
questionBankSchema.statics.generateContentHash = function (courseCode, classSection, statement) {
  const normStr = `${(courseCode || '').trim().toUpperCase()}::${(classSection || '').trim().toUpperCase()}::${(statement || '').trim().toLowerCase().replace(/\s+/g, ' ')}`;
  return crypto.createHash('md5').update(normStr).digest('hex');
};

// ── Helper to format question bank object for client responses ───────────────
questionBankSchema.methods.toClient = function () {
  const obj = this.toObject();
  obj.id = obj.id || obj._id.toString();
  return obj;
};

module.exports = mongoose.model('QuestionBank', questionBankSchema);
