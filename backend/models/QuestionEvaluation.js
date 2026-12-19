// ============================================================================
// Nigraan / EduGuard Pro — Question-Level Evaluation Record & Audit Schema
// ============================================================================
const mongoose = require('mongoose');

const questionEvaluationSchema = new mongoose.Schema(
  {
    student_id:                   { type: String, required: true, index: true },
    examination_id:               { type: String, required: true, index: true },
    attempt_id:                   { type: String, default: '' },
    submission_id:                { type: String, required: true, index: true },
    question_id:                  { type: String, required: true, index: true },
    submitted_answer:             { type: mongoose.Schema.Types.Mixed, default: '' },
    maximum_marks:                { type: Number, required: true },
    ai_awarded_marks:             { type: Number, default: null },
    teacher_adjusted_marks:       { type: Number, default: null },
    final_marks:                  { type: Number, default: null },
    question_answer_match:        { type: mongoose.Schema.Types.Mixed, default: {} },
    evaluation_status:            { type: String, enum: ['correct', 'partially_correct', 'incorrect', 'unanswered', 'requires_review'], default: 'requires_review' },
    relevance_status:             { type: String, enum: ['fully_relevant', 'partially_relevant', 'unrelated', 'ambiguous', 'requires_review'], default: 'requires_review' },
    correct_components:           { type: [String], default: [] },
    partially_correct_components: { type: [String], default: [] },
    missing_components:           { type: [String], default: [] },
    incorrect_components:         { type: [String], default: [] },
    marking_breakdown:            { type: [mongoose.Schema.Types.Mixed], default: [] },
    feedback:                     { type: String, default: '' },
    confidence:                   { type: Number, default: 0 },
    ai_model:                     { type: String, default: 'deterministic-examiner' },
    rubric_version:               { type: Number, default: 1 },
    review_status:                { type: String, enum: ['PENDING', 'PROCESSING', 'AI_CHECKED', 'REQUIRES_REVIEW', 'TEACHER_APPROVED', 'FINALIZED', 'FAILED'], default: 'PENDING' },
    reviewed_by:                  { type: String, default: '' },
    modification_reason:          { type: String, default: '' },
    evaluated_at:                 { type: Date, default: Date.now },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

// Prevent duplicate evaluation records for the same submission + question
questionEvaluationSchema.index({ submission_id: 1, question_id: 1 }, { unique: true });

module.exports = mongoose.models.QuestionEvaluation || mongoose.model('QuestionEvaluation', questionEvaluationSchema);
