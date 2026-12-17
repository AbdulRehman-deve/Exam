// ============================================================================
// Nigraan — Automated Exam & Lab Grading Agent Service
// Evaluates Coding, MCQ, and Theory submissions deterministically per question
// ============================================================================

const STOP_WORDS = new Set([
  'the', 'is', 'are', 'was', 'were', 'a', 'an', 'and', 'or', 'of', 'to', 'in',
  'for', 'on', 'with', 'that', 'this', 'write', 'program', 'cpp', 'c++', 'what',
  'explain', 'define', 'create', 'using', 'from', 'into', 'your', 'code', 'task',
]);

function extractKeywords(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9_+]+/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 3 && !STOP_WORDS.has(w));
}

function isPlaceholderAnswer(raw) {
  const s = String(raw || '').trim();
  if (!s) return true;
  if (s === '// Dev-C++ code will be inserted here...') return true;
  if (/^\/\/\s*dev-c\+\+.*here\.{0,3}$/i.test(s)) return true;
  return false;
}

function gradeSingleQuestion(q, rawAnswer) {
  const maxMarks = Math.max(0, parseFloat(q && q.marks) || 5);
  if (maxMarks === 0) {
    return { marks: 0, feedback: '0 max marks configured.' };
  }

  let ansStr = '';
  if (rawAnswer !== null && rawAnswer !== undefined) {
    if (typeof rawAnswer === 'object') {
      ansStr = String(rawAnswer.code || rawAnswer.answer || rawAnswer.text || '').trim();
    } else {
      ansStr = String(rawAnswer).trim();
    }
  }

  if (isPlaceholderAnswer(ansStr)) {
    return { marks: 0, feedback: 'Not attempted (0 marks).' };
  }

  // 1. MCQ Evaluation
  if (Array.isArray(q.options) && q.options.length > 0 && q.correct_index !== undefined && q.correct_index !== null) {
    const correctIdx = parseInt(q.correct_index, 10);
    const correctOpt = String(q.options[correctIdx] || '').trim().toLowerCase();
    const normAns = ansStr.toLowerCase();
    const isMatch =
      normAns === String(correctIdx) ||
      (correctOpt && normAns === correctOpt);
    return isMatch
      ? { marks: maxMarks, feedback: 'Correct option selected.' }
      : { marks: 0, feedback: 'Incorrect option selected.' };
  }

  const qType = String(q.type || 'coding').toLowerCase();
  const promptKeywords = [...new Set(extractKeywords(`${q.title || ''} ${q.statement || q.question || ''} ${q.hints || ''}`))];
  const ansLower = ansStr.toLowerCase();

  // 2. Coding / Practical Evaluation
  if (qType === 'coding' || /#include|int\s+main|cout|cin|printf|scanf|\{\s*[\s\S]*\}/.test(ansStr)) {
    const hasStructure = /#include|int\s+main\s*\(|void\s+main\s*\(|class\s+\w+|struct\s+\w+|def\s+\w+|function\s+\w+/.test(ansLower);
    const hasIoOrVars = /\b(int|float|double|char|bool|string|var|let|const|cin|cout|printf|scanf|return)\b/.test(ansLower);
    const hasLogic = /[=+\-*/<>]|(\b(if|else|for|while|do|switch|case)\b)/.test(ansLower);

    // Reject obvious random gibberish with no code syntax
    if (!hasStructure && !hasIoOrVars && !hasLogic && ansStr.length < 30) {
      return { marks: 0, feedback: 'Answer does not contain valid code or solution logic.' };
    }

    let ratio = 0;
    if (hasStructure) ratio += 0.35;
    if (hasIoOrVars) ratio += 0.25;
    if (hasLogic) ratio += 0.20;

    if (promptKeywords.length > 0) {
      const matchedKw = promptKeywords.filter(k => ansLower.includes(k)).length;
      const kwRatio = Math.min(1, matchedKw / Math.min(2, promptKeywords.length));
      ratio += 0.20 * kwRatio;
    } else if (ansStr.length >= 40) {
      ratio += 0.20;
    }

    // Clamp and round to nearest 0.5 or integer
    const earned = Math.min(maxMarks, Math.max(0, Math.round(maxMarks * ratio * 2) / 2));
    return {
      marks: earned,
      feedback: earned >= maxMarks * 0.8
        ? 'Auto-checked: Strong code structure and logic.'
        : earned > 0
          ? 'Auto-checked: Partial code structure/logic detected.'
          : 'Auto-checked: Insufficient valid code.',
    };
  }

  // 3. Theory / Descriptive Evaluation
  const words = ansLower.split(/\s+/).filter(Boolean);
  if (words.length < 2 && ansStr.length < 6) {
    return { marks: 0, feedback: 'Auto-checked: Response too brief / incomplete.' };
  }

  let ratio = 0.25; // baseline for non-empty meaningful attempt
  if (words.length >= 6) ratio += 0.25;
  if (words.length >= 15) ratio += 0.20;

  if (promptKeywords.length > 0) {
    const matchedKw = promptKeywords.filter(k => ansLower.includes(k)).length;
    ratio += 0.30 * Math.min(1, matchedKw / Math.min(3, promptKeywords.length));
  } else {
    ratio += 0.20;
  }

  const earned = Math.min(maxMarks, Math.max(0, Math.round(maxMarks * ratio * 2) / 2));
  return {
    marks: earned,
    feedback: earned >= maxMarks * 0.8
      ? 'Auto-checked: Complete and relevant answer.'
      : 'Auto-checked: Partial credit awarded based on concept coverage.',
  };
}

/**
 * Auto-grades a single submission against an assessment's questions list.
 */
function autoGradeSubmission(submission, assessment) {
  const questions = Array.isArray(assessment && assessment.questions) ? assessment.questions : [];
  const answersObj = (submission && submission.answers && typeof submission.answers === 'object') ? submission.answers : {};
  const questionScores = {};
  const questionFeedback = {};
  let totalEarned = 0;
  let totalPossible = 0;

  if (questions.length === 0) {
    // Fallback if assessment has no structured questions array: grade dev_cpp_code / overall answer
    const fallbackMax = parseFloat(assessment?.total_marks || submission?.total_marks || 10) || 10;
    const rawCode = submission?.dev_cpp_code || Object.values(answersObj)[0] || '';
    const res = gradeSingleQuestion({ type: 'coding', marks: fallbackMax, title: assessment?.title || '' }, rawCode);
    return {
      score: res.marks,
      total_marks: fallbackMax,
      question_scores: {},
      question_feedback: {},
      teacher_feedback: `Auto-Checked & Published: ${res.marks}/${fallbackMax}. ${res.feedback}`,
    };
  }

  questions.forEach((q, idx) => {
    const qId = String(q.id || `q_${idx + 1}`);
    const maxMarks = Math.max(0, parseFloat(q.marks) || 5);
    totalPossible += maxMarks;

    let rawAns = answersObj[qId];
    if (rawAns === undefined && answersObj[String(idx)] !== undefined) rawAns = answersObj[String(idx)];
    if (rawAns === undefined && answersObj[`q_${idx + 1}`] !== undefined) rawAns = answersObj[`q_${idx + 1}`];
    if (rawAns === undefined && Array.isArray(submission.tasks) && submission.tasks[idx]) {
      rawAns = submission.tasks[idx].code || submission.tasks[idx].answer || '';
    }
    if ((rawAns === undefined || isPlaceholderAnswer(rawAns)) && questions.length === 1 && submission.dev_cpp_code) {
      rawAns = submission.dev_cpp_code;
    }

    const res = gradeSingleQuestion(q, rawAns);
    questionScores[qId] = res.marks;
    questionFeedback[qId] = res.feedback;
    totalEarned += res.marks;
  });

  const finalScore = Math.min(totalPossible, Math.round(totalEarned * 2) / 2);
  const pct = totalPossible > 0 ? Math.round((finalScore / totalPossible) * 100) : 0;
  return {
    score: finalScore,
    total_marks: totalPossible,
    question_scores: questionScores,
    question_feedback: questionFeedback,
    teacher_feedback: `Auto-Checked & Published (${finalScore}/${totalPossible} • ${pct}%).`,
  };
}

module.exports = {
  gradeSingleQuestion,
  autoGradeSubmission,
};
