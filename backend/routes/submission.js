// ============================================================================
// Nigraan — Exam Submission Routes
// ============================================================================
const express = require('express');
const router = express.Router();
const Submission = require('../models/Submission');
const Quiz = require('../models/Quiz');
const Student = require('../models/Student');
const ActiveSession = require('../models/ActiveSession');
const { escapeRegExp } = require('../utils/security');

// POST /api/exam/submit or /api/submission/submit
router.post('/submit', async (req, res) => {
  try {
    const payload = req.body;
    const {
      student_id,
      session_token,
      quiz_id,
      answers,
      dev_cpp_code,
      elapsed_seconds = 0,
      duration_seconds = 1800,
      is_auto_submit = false,
      violation_logs = [],
    } = payload;

    const normStudentId = (student_id || '').trim().toUpperCase();
    if (!normStudentId) {
      return res.status(400).json({ success: false, message: 'student_id is required.' });
    }

    const session = await ActiveSession.findOne({ student_id: normStudentId });
    if (session_token && session && session.session_token && session.session_token !== session_token) {
      return res.status(401).json({ success: false, message: 'Unauthorized submission or invalid session.' });
    }

    const submittedAt = new Date();
    let submissionStatus = 'ON_TIME';
    let lateLabel = 'On Time';

    // Timing check:
    if (is_auto_submit || elapsed_seconds >= duration_seconds) {
      if (is_auto_submit || elapsed_seconds <= duration_seconds + 45) {
        submissionStatus = 'AUTO_SUBMITTED';
        lateLabel = 'Auto-Submitted (Timer Concluded)';
      } else {
        return res.status(400).json({
          success: false,
          error_code: 'EXAM_TIME_EXPIRED',
          message: '⛔ Submission Rejected: The official exam time has ended and submissions are closed. The paper was already auto-finalized.',
          submitted_at: submittedAt.toISOString(),
          elapsed_seconds,
        });
      }
    } else {
      submissionStatus = 'ON_TIME';
      lateLabel = 'On Time';
    }

    // Combine violations
    const clientViolations = Array.isArray(violation_logs) ? violation_logs : [];
    const sessionViolations = (session && Array.isArray(session.violation_logs)) ? session.violation_logs : [];
    const combinedViolationLogs = [...clientViolations];
    sessionViolations.forEach(sv => {
      if (!combinedViolationLogs.some(cv => (cv.id && sv.id && cv.id === sv.id) || (cv.timestamp && cv.timestamp === sv.timestamp))) {
        combinedViolationLogs.push(sv);
      }
    });

    const quiz = await Quiz.findOne({
      $or: [{ quiz_id: quiz_id || 'QUIZ-CS201' }, { id: quiz_id || 'QUIZ-CS201' }],
    });
    const student = await Student.findOne({ student_id: normStudentId });

    const resolvedQuizId = quiz_id || (quiz && quiz.quiz_id) || 'QUIZ-CS201';
    const resolvedAccessCode = (quiz && quiz.access_code) || '';
    const resolvedEmail = ((student && student.email) || (session && session.email) || payload.student_email || '').trim().toLowerCase();

    // Prevent duplicate submission for the same student & quiz/access_code
    const dupStudentOr = [{ student_id: { $regex: new RegExp(`^${escapeRegExp(normStudentId)}$`, 'i') } }];
    if (resolvedEmail) {
      dupStudentOr.push({ student_email: { $regex: new RegExp(`^${escapeRegExp(resolvedEmail)}$`, 'i') } });
    }
    const dupQuizOr = [{ quiz_id: resolvedQuizId }];
    if (resolvedAccessCode) {
      dupQuizOr.push({ access_code: { $regex: new RegExp(`^${escapeRegExp(resolvedAccessCode)}$`, 'i') } });
    }
    const existingSubmission = await Submission.findOne({ $and: [{ $or: dupStudentOr }, { $or: dupQuizOr }] }).lean();
    if (existingSubmission) {
      await ActiveSession.deleteOne({ student_id: normStudentId });
      return res.status(409).json({
        success: false,
        already_submitted: true,
        error_code: 'ALREADY_SUBMITTED',
        message: `⛔ You have already submitted this paper${resolvedAccessCode ? ` (Access Code: ${resolvedAccessCode})` : ''}. You cannot submit the same exam or quiz again.`,
        existing_submission_id: existingSubmission.submission_id || existingSubmission.id,
      });
    }

    const assignedTeacherName = (quiz && quiz.teacher_name) || (session && session.teacher_name) || 'Course Instructor';
    const subId = `SUB-${Date.now()}`;

    const submissionDoc = {
      id: subId,
      submission_id: subId,
      quiz_id: quiz_id || (quiz && quiz.quiz_id) || 'QUIZ-CS201',
      access_code: (quiz && quiz.access_code) || '',
      quiz_title: (quiz && quiz.title) || quiz_id,
      course_code: (quiz && quiz.course_code) || 'CS-201',
      quiz_type: (quiz && quiz.quiz_type) || 'Midterm Exam',
      class_section: (quiz && quiz.class_section) || (student && student.section) || 'BSCS-4A',
      teacher_name: assignedTeacherName,
      student_id: normStudentId,
      student_name: (student && student.full_name) || (session && session.student_name) || normStudentId,
      student_email: (student && student.email) || (session && session.email) || '',
      answers: answers || {},
      dev_cpp_code: dev_cpp_code || '',
      submitted_at: submittedAt,
      elapsed_seconds,
      duration_seconds,
      submission_status: submissionStatus,
      late_seconds: Math.max(0, elapsed_seconds - duration_seconds),
      late_label: lateLabel,
      violations_count: combinedViolationLogs.length,
      violation_logs: combinedViolationLogs,
      score: null,
      teacher_feedback: '',
    };

    const submission = await Submission.create(submissionDoc);

    // Release session lock
    await ActiveSession.deleteOne({ student_id: normStudentId });

    return res.status(200).json({
      success: true,
      message: submissionStatus === 'AUTO_SUBMITTED'
        ? '⏰ Exam duration concluded. Paper auto-saved and submitted successfully!'
        : '✅ Quiz submitted successfully on time!',
      submission: {
        ...submission.toObject(),
        id: subId,
        submission_id: subId,
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/submissions
router.get('/', async (req, res) => {
  try {
    const query = {};
    if (req.query.student_id !== undefined) {
      if (typeof req.query.student_id !== 'string') {
        return res.status(400).json({ success: false, error_code: 'INVALID_INPUT_TYPE', message: 'student_id must be a string.' });
      }
      const escapedId = req.query.student_id.trim().replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
      if (escapedId) query.student_id = { $regex: new RegExp(`^${escapedId}$`, 'i') };
    }
    if (req.query.quiz_id !== undefined) {
      if (typeof req.query.quiz_id !== 'string') {
        return res.status(400).json({ success: false, error_code: 'INVALID_INPUT_TYPE', message: 'quiz_id must be a string.' });
      }
      if (req.query.quiz_id.trim()) query.quiz_id = req.query.quiz_id.trim();
    }

    const submissions = await Submission.find(query).sort({ submitted_at: -1 });
    return res.json({ success: true, count: submissions.length, submissions });
  } catch (err) { return res.status(500).json({ success: false, message: err.message }); }
});

// GET /api/submissions/:id
router.get('/:id', async (req, res) => {
  try {
    const submission = await Submission.findOne({ $or: [{ submission_id: req.params.id }, { id: req.params.id }] });
    if (!submission) return res.status(404).json({ success: false, message: 'Submission not found.' });
    return res.json({ success: true, submission });
  } catch (err) { return res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
