// ============================================================================
// Nigraan / EduGuard Pro — Strict Backend Validator for AI Evaluations
// Never trusts AI-generated marks, IDs, or statuses without validation
// ============================================================================

const ALLOWED_EVALUATION_STATUSES = new Set([
  'correct',
  'partially_correct',
  'incorrect',
  'unanswered',
  'requires_review',
]);

const ALLOWED_RELEVANCE_STATUSES = new Set([
  'fully_relevant',
  'partially_relevant',
  'unrelated',
  'ambiguous',
  'requires_review',
]);

/**
 * Validates an AI evaluation payload against trusted backend database context.
 */
function validateAiEvaluationPayload(rawPayload, trustedContext) {
  const { expectedQuestionId, maxMarks, rubricVersion = 1 } = trustedContext || {};

  let payload = rawPayload;
  if (typeof payload === 'string') {
    try {
      payload = JSON.parse(payload);
    } catch (_) {
      return { valid: false, reason: 'INVALID_JSON', message: 'AI response is not valid JSON.' };
    }
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { valid: false, reason: 'MALFORMED_PAYLOAD', message: 'AI evaluation must be a JSON object.' };
  }

  // Mandatory fields check
  const requiredFields = [
    'question_id',
    'question_answer_match',
    'maximum_marks',
    'awarded_marks',
    'evaluation_status',
    'marking_breakdown',
    'feedback',
    'confidence',
  ];
  for (const field of requiredFields) {
    if (payload[field] === undefined || payload[field] === null) {
      return { valid: false, reason: 'MISSING_FIELD', message: `Missing mandatory field: ${field}` };
    }
  }

  // Strict question_id check
  if (String(payload.question_id).trim() !== String(expectedQuestionId).trim()) {
    return {
      valid: false,
      reason: 'QUESTION_ID_MISMATCH',
      message: `AI returned question_id "${payload.question_id}" instead of "${expectedQuestionId}".`,
    };
  }

  // Trusted maximum_marks check (AI must never alter maximum marks)
  const trustedMax = Number(maxMarks);
  const aiMax = Number(payload.maximum_marks);
  if (!Number.isFinite(trustedMax) || trustedMax < 0 || !Number.isFinite(aiMax) || Math.abs(aiMax - trustedMax) > 0.01) {
    return {
      valid: false,
      reason: 'MAXIMUM_MARKS_MISMATCH',
      message: `AI maximum_marks (${aiMax}) does not match database maximum_marks (${trustedMax}).`,
    };
  }

  // Numeric & range validation for awarded_marks
  const awarded = Number(payload.awarded_marks);
  if (!Number.isFinite(awarded) || awarded < 0) {
    return { valid: false, reason: 'NEGATIVE_OR_NAN_MARKS', message: 'awarded_marks must be a non-negative number.' };
  }
  if (awarded > trustedMax + 0.001) {
    return { valid: false, reason: 'EXCEEDS_MAXIMUM_MARKS', message: `awarded_marks (${awarded}) exceeds maximum_marks (${trustedMax}).` };
  }

  // Validate statuses
  if (!ALLOWED_EVALUATION_STATUSES.has(payload.evaluation_status)) {
    return { valid: false, reason: 'INVALID_EVALUATION_STATUS', message: `Invalid evaluation_status: ${payload.evaluation_status}` };
  }
  const relStatus = payload.question_answer_match && payload.question_answer_match.relevance_status;
  if (!ALLOWED_RELEVANCE_STATUSES.has(relStatus)) {
    return { valid: false, reason: 'INVALID_RELEVANCE_STATUS', message: `Invalid relevance_status: ${relStatus}` };
  }

  // Validate marking_breakdown sum & per-criterion bounds
  if (!Array.isArray(payload.marking_breakdown)) {
    return { valid: false, reason: 'INVALID_BREAKDOWN', message: 'marking_breakdown must be an array.' };
  }

  let breakdownSum = 0;
  for (const item of payload.marking_breakdown) {
    if (!item || typeof item !== 'object') {
      return { valid: false, reason: 'INVALID_BREAKDOWN_ITEM', message: 'Each breakdown item must be an object.' };
    }
    const cMax = Number(item.maximum_marks);
    const cAward = Number(item.awarded_marks);
    if (!Number.isFinite(cMax) || cMax < 0 || !Number.isFinite(cAward) || cAward < 0 || cAward > cMax + 0.001) {
      return { valid: false, reason: 'CRITERION_MARKS_OUT_OF_RANGE', message: `Criterion "${item.criterion}" marks out of range.` };
    }
    breakdownSum += cAward;
  }

  if (payload.marking_breakdown.length > 0 && Math.abs(breakdownSum - awarded) > 0.05) {
    return {
      valid: false,
      reason: 'BREAKDOWN_SUM_MISMATCH',
      message: `Sum of breakdown marks (${breakdownSum}) does not match awarded_marks (${awarded}).`,
    };
  }

  const confidence = Number(payload.confidence);
  if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
    return { valid: false, reason: 'INVALID_CONFIDENCE', message: 'confidence must be between 0 and 1.' };
  }

  return {
    valid: true,
    validated: {
      ...payload,
      question_id: String(expectedQuestionId),
      maximum_marks: trustedMax,
      awarded_marks: Math.round(awarded * 100) / 100,
      rubric_version: rubricVersion,
      confidence,
    },
  };
}

module.exports = {
  ALLOWED_EVALUATION_STATUSES,
  ALLOWED_RELEVANCE_STATUSES,
  validateAiEvaluationPayload,
};
