// ============================================================================
// Nigraan — Quiz Routes
// ============================================================================
const express = require('express');
const router = express.Router();
const Quiz = require('../models/Quiz');
const ActiveSession = require('../models/ActiveSession');
const Submission = require('../models/Submission');
const Student = require('../models/Student');
const { escapeRegExp, validateString } = require('../utils/security');

// GET /api/quizzes
router.get('/', async (req, res) => {
  try {
    const query = {};
    if (req.query.access_code !== undefined) {
      const check = validateString(req.query.access_code, 'access_code', { required: false, maxLen: 40 });
      if (!check.ok) return res.status(400).json({ success: false, error_code: check.error_code, message: check.message });
      if (check.value) {
        query.access_code = { $regex: new RegExp(`^${escapeRegExp(check.value)}$`, 'i') };
      }
    }
    const quizzes = await Quiz.find(query);
    return res.json({ success: true, quizzes });
  } catch (err) { return res.status(500).json({ success: false, message: err.message }); }
});

// GET /api/quizzes/:id
router.get('/:id', async (req, res) => {
  try {
    const quiz = await Quiz.findOne({ quiz_id: req.params.id });
    if (!quiz) return res.status(404).json({ success: false, message: 'Quiz not found.' });
    return res.json({ success: true, quiz });
  } catch (err) { return res.status(500).json({ success: false, message: err.message }); }
});

// POST /api/quiz/verify-access-code
router.post('/verify-access-code', async (req, res) => {
  try {
    const { access_code, student_id, student_email, client_tz_offset_minutes } = req.body;
    const codeCheck = validateString(access_code, 'access_code', { required: true, maxLen: 40 });
    if (!codeCheck.ok) return res.status(400).json({ success: false, error_code: codeCheck.error_code, message: codeCheck.message });
    const code = codeCheck.value.toUpperCase();

    const quiz = await Quiz.findOne({ access_code: { $regex: new RegExp(`^${escapeRegExp(code)}$`, 'i') } });
    if (!quiz) return res.status(404).json({ success: false, message: `Access key "${code}" not found.` });

    // Prevent re-entry / duplicate attempt if this student already submitted this quiz/access_code
    const normId = student_id ? String(student_id).trim().toUpperCase() : '';
    let normEmail = student_email ? String(student_email).trim().toLowerCase() : '';
    if (!normEmail && normId) {
      const stu = await Student.findOne({ student_id: { $regex: new RegExp(`^${escapeRegExp(normId)}$`, 'i') } }).lean();
      if (stu && stu.email) normEmail = String(stu.email).trim().toLowerCase();
    }
    if (normId || normEmail) {
      const studentOr = [];
      if (normId) studentOr.push({ student_id: { $regex: new RegExp(`^${escapeRegExp(normId)}$`, 'i') } });
      if (normEmail) studentOr.push({ student_email: { $regex: new RegExp(`^${escapeRegExp(normEmail)}$`, 'i') } });
      const quizOr = [{ quiz_id: quiz.quiz_id }];
      if (code) quizOr.push({ access_code: { $regex: new RegExp(`^${escapeRegExp(code)}$`, 'i') } });
      const alreadySub = await Submission.findOne({ $and: [{ $or: studentOr }, { $or: quizOr }] }).lean();
      if (alreadySub) {
        return res.status(403).json({
          success: false,
          already_submitted: true,
          error_code: 'ALREADY_SUBMITTED',
          message: `⛔ You have already submitted "${quiz.title}" using access code "${code}". Multiple submissions for the same exam/quiz are not allowed.`
        });
      }
    }

    const totalMarks = (quiz.questions || []).reduce((s, q) => s + (q.marks || 0), 0);

    // Check scheduled testing window if configured
    if (quiz.start_time && quiz.end_time) {
      const nowMs = Date.now();
      const serverOffset = -new Date().getTimezoneOffset();
      const utcOffsetMinutes = (typeof quiz.utc_offset_minutes === 'number' && !isNaN(quiz.utc_offset_minutes))
        ? quiz.utc_offset_minutes
        : ((typeof client_tz_offset_minutes === 'number' && !isNaN(client_tz_offset_minutes))
          ? client_tz_offset_minutes
          : ((process.env.VERCEL && serverOffset === 0) ? 300 : serverOffset));

      const localNow = new Date(nowMs + utcOffsetMinutes * 60000);
      const defaultDateStr = `${localNow.getUTCFullYear()}-${String(localNow.getUTCMonth() + 1).padStart(2, '0')}-${String(localNow.getUTCDate()).padStart(2, '0')}`;
      const examDateStr = (quiz.exam_date && String(quiz.exam_date).trim()) || defaultDateStr;

      const [sy, sm, sd] = examDateStr.split('-').map(Number);
      const [sh, smin] = quiz.start_time.split(':').map(Number);
      const [eh, emin] = quiz.end_time.split(':').map(Number);

      const startMs = Date.UTC(sy, sm - 1, sd, sh, smin, 0, 0) - (utcOffsetMinutes * 60000);
      const endMs = Date.UTC(sy, sm - 1, sd, eh, emin, 0, 0) - (utcOffsetMinutes * 60000);

      const formatTime12 = (tStr) => {
        if (!tStr) return '';
        const [h, m] = tStr.split(':').map(Number);
        const p = h >= 12 ? 'PM' : 'AM';
        const h12 = h % 12 || 12;
        return `${h12}:${String(m).padStart(2, '0')} ${p}`;
      };

      const formatDatePretty = (dStr) => {
        if (!dStr) return '';
        const [y, m, d] = dStr.split('-').map(Number);
        return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
      };

      const sFormatted = formatTime12(quiz.start_time);
      const eFormatted = formatTime12(quiz.end_time);
      const dFormatted = formatDatePretty(examDateStr);

      if (nowMs < startMs) {
        const diffMs = startMs - nowMs;
        const minsUntil = Math.ceil(diffMs / 60000);
        return res.status(403).json({
          success: false,
          schedule_status: 'EARLY',
          message: `⚠️ Examination Window Not Started: "${quiz.title}" is scheduled for ${dFormatted} from ${sFormatted} to ${eFormatted}. The exam opens in ${minsUntil} minute(s). Access is strictly locked until ${sFormatted}.`,
          scheduled_date: examDateStr,
          start_time: quiz.start_time,
          end_time: quiz.end_time
        });
      }

      if (nowMs > endMs) {
        return res.status(403).json({
          success: false,
          schedule_status: 'EXPIRED',
          message: `⛔ Examination Window Concluded: The testing window for "${quiz.title}" closed at ${eFormatted} on ${dFormatted}. Submissions and new attempts are strictly closed.`,
          scheduled_date: examDateStr,
          start_time: quiz.start_time,
          end_time: quiz.end_time
        });
      }

      const remainingSecondsInWindow = Math.floor((endMs - nowMs) / 1000);
      const allocatedSeconds = (quiz.duration_minutes || 30) * 60;
      const effectiveSeconds = Math.min(allocatedSeconds, remainingSecondsInWindow);
      const effectiveDurationMinutes = Math.max(1, Math.ceil(effectiveSeconds / 60));

      if (student_id) {
        const normId = String(student_id).trim().toUpperCase();
        await ActiveSession.findOneAndUpdate({ student_id: normId }, { quiz_id: quiz.quiz_id, teacher_name: quiz.teacher_name });
      }

      return res.json({
        success: true,
        message: `Exam "${quiz.title}" verified! Active window: ${sFormatted} – ${eFormatted}.`,
        quiz: {
          ...quiz.toObject(),
          effective_duration_seconds: effectiveSeconds,
          effective_duration_minutes: effectiveDurationMinutes,
          scheduled_window: {
            exam_date: examDateStr,
            start_time: quiz.start_time,
            end_time: quiz.end_time,
            start_formatted: sFormatted,
            end_formatted: eFormatted,
            date_formatted: dFormatted,
            start_timestamp_ms: startMs,
            end_timestamp_ms: endMs,
            utc_offset_minutes: utcOffsetMinutes,
            remaining_seconds: remainingSecondsInWindow
          },
          total_marks: totalMarks,
          total_questions: quiz.questions.length
        }
      });
    }

    if (student_id) {
      const normId = String(student_id).trim().toUpperCase();
      await ActiveSession.findOneAndUpdate({ student_id: normId }, { quiz_id: quiz.quiz_id, teacher_name: quiz.teacher_name });
    }

    return res.json({ success: true, message: `Exam "${quiz.title}" verified!`, quiz: { ...quiz.toObject(), total_marks: totalMarks, total_questions: quiz.questions.length } });
  } catch (err) { return res.status(500).json({ success: false, message: err.message }); }
});

// POST /api/quiz/save
router.post('/save', async (req, res) => {
  try {
    const data = req.body;
    if (!data.title) return res.status(400).json({ success: false, message: 'Exam title is required.' });
    const duration = parseInt(data.duration_minutes, 10);
    if (isNaN(duration) || duration < 20 || duration > 120) {
      return res.status(400).json({ success: false, message: 'Duration must be between 20 and 120 minutes.' });
    }

    const examDate = (data.exam_date || '').trim();
    const startTime = (data.start_time || '').trim();
    const endTime = (data.end_time || '').trim();

    if (startTime && endTime) {
      const [sh, sm] = startTime.split(':').map(Number);
      const [eh, em] = endTime.split(':').map(Number);
      if (eh * 60 + em <= sh * 60 + sm) {
        return res.status(400).json({ success: false, message: 'End time must be later than start time for scheduled window.' });
      }
    }

    const quizId = data.id || data.quiz_id || `QUIZ-${Date.now().toString().slice(-6)}`;
    const serverOffset = -new Date().getTimezoneOffset();
    const utcOffsetMinutes = (typeof data.utc_offset_minutes === 'number' && !isNaN(data.utc_offset_minutes))
      ? data.utc_offset_minutes
      : ((process.env.VERCEL && serverOffset === 0) ? 300 : serverOffset);

    const quizData = {
      id: quizId,
      quiz_id: quizId,
      title: data.title,
      course_code: data.course_code || 'CS-201',
      quiz_type: data.quiz_type || 'Midterm Exam',
      class_section: data.class_section || 'BSCS-4A',
      teacher_name: data.teacher_name || 'Course Instructor',
      access_code: (data.access_code && String(data.access_code).trim()) || Math.floor(100000 + Math.random() * 900000).toString(),
      duration_minutes: duration,
      exam_date: examDate,
      start_time: startTime,
      end_time: endTime,
      utc_offset_minutes: utcOffsetMinutes,
      grace_period_minutes: 0,
      instructions: data.instructions || 'Strict exam lock active.',
      questions: data.questions || [],
      is_active: true,
    };

    const quiz = await Quiz.findOneAndUpdate({ quiz_id: quizId }, quizData, { upsert: true, new: true, setDefaultsOnInsert: true });

    return res.json({ success: true, message: 'Exam saved successfully.', quiz: { ...quiz.toObject(), id: quiz.quiz_id } });
  } catch (err) { return res.status(500).json({ success: false, message: err.message }); }
});

// POST /api/quiz/questions/update
router.post('/questions/update', async (req, res) => {
  try {
    const { quiz_id, questions } = req.body;
    let quiz = await Quiz.findOne({
      $or: [{ quiz_id: quiz_id || 'QUIZ-CS201' }, { id: quiz_id || 'QUIZ-CS201' }]
    });
    if (!quiz && (!quiz_id || quiz_id === 'QUIZ-CS201')) {
      quiz = await Quiz.create({
        id: 'QUIZ-CS201',
        quiz_id: 'QUIZ-CS201',
        title: 'CS201 Object Oriented Programming Exam',
        course_code: 'CS-201',
        class_section: 'BSCS-4A',
        teacher_name: 'Abdul Rehman',
        access_code: '929391',
        duration_minutes: 30,
        instructions: 'Strict proctoring active.',
        questions: questions || []
      });
    }
    if (!quiz) return res.status(404).json({ success: false, message: 'Quiz not found.' });
    quiz.questions = questions || [];
    await quiz.save();
    const totalMarks = (quiz.questions || []).reduce((s, q) => s + (q.marks || 0), 0);

    const clientQuiz = quiz.toClient ? quiz.toClient() : quiz;
    return res.json({ success: true, message: 'Questions updated.', total_questions: quiz.questions.length, total_marks: totalMarks, quiz: clientQuiz });
  } catch (err) { return res.status(500).json({ success: false, message: err.message }); }
});

// DELETE /api/quiz/:id
router.delete('/:id', async (req, res) => {
  try {
    await Quiz.findOneAndDelete({ $or: [{ quiz_id: req.params.id }, { id: req.params.id }] });
    return res.json({ success: true, message: 'Quiz deleted.' });
  } catch (err) { return res.status(500).json({ success: false, message: err.message }); }
});

// POST /api/quiz/delete
router.post('/delete', async (req, res) => {
  try {
    const quizId = req.body.id || req.body.quiz_id;
    await Quiz.findOneAndDelete({ $or: [{ quiz_id: quizId }, { id: quizId }] });
    return res.json({ success: true, message: 'Quiz deleted.' });
  } catch (err) { return res.status(500).json({ success: false, message: err.message }); }
});

// PATCH /api/quiz/:id/toggle
router.patch('/:id/toggle', async (req, res) => {
  try {
    const quiz = await Quiz.findOne({ quiz_id: req.params.id });
    if (!quiz) return res.status(404).json({ success: false, message: 'Quiz not found.' });
    quiz.is_active = !quiz.is_active;
    await quiz.save();
    return res.json({ success: true, is_active: quiz.is_active, message: `Quiz ${quiz.is_active ? 'activated' : 'deactivated'}.` });
  } catch (err) { return res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
