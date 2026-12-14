// ============================================================================
// Nigraan — Lab & Lab Submission Routes (MongoDB)
// ============================================================================
const express = require('express');
const router = express.Router();
const Lab = require('../models/Lab');
const LabSubmission = require('../models/LabSubmission');
const Student = require('../models/Student');
const Notification = require('../models/Notification');
const { escapeRegExp, validateString } = require('../utils/security');

// Helper to format lab object so both .id and .lab_id exist
function formatLab(doc) {
  if (!doc) return null;
  const obj = doc.toObject ? doc.toObject() : { ...doc };
  obj.id = obj.id || obj.lab_id;
  obj.lab_id = obj.lab_id || obj.id;
  return obj;
}

// ── GET /api/labs — List all or filtered labs ─────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const filter = {};
    for (const key of ['subject_id', 'class_id', 'teacher_name', 'course_code']) {
      if (req.query[key] !== undefined) {
        const check = validateString(req.query[key], key, { required: false, maxLen: 120 });
        if (!check.ok) return res.status(400).json({ success: false, error_code: check.error_code, message: check.message });
        if (check.value) filter[key] = check.value;
      }
    }
    if (req.query.class_section !== undefined) {
      const secCheck = validateString(req.query.class_section, 'class_section', { required: false, maxLen: 80 });
      if (!secCheck.ok) return res.status(400).json({ success: false, error_code: secCheck.error_code, message: secCheck.message });
      if (secCheck.value) filter.class_section = new RegExp('^' + escapeRegExp(secCheck.value) + '$', 'i');
    }

    const labs = await Lab.find(filter).sort({ created_at: -1, lab_number: 1 });
    return res.json({
      success: true,
      labs: labs.map(formatLab)
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── Save Lab (Create or Update) ───────────────────────────────────────────────
async function handleSaveLab(req, res) {
  try {
    const data = req.body || {};
    let labId = data.id || data.lab_id;
    const isNew = !labId;
    if (isNew) {
      labId = `LAB-${Date.now().toString().slice(-6)}`;
    }

    let existingLab = await Lab.findOne({
      $or: [{ id: labId }, { lab_id: labId }]
    });

    const rawQuestions = data.questions !== undefined ? data.questions : (existingLab ? (existingLab.questions || []) : []);
    const questions = (Array.isArray(rawQuestions) ? rawQuestions : []).map((q, idx) => {
      const qObj = (q && typeof q.toObject === 'function') ? q.toObject() : { ...q };
      const parsed = (qObj.marks !== undefined && qObj.marks !== null && qObj.marks !== '')
        ? parseInt(qObj.marks, 10)
        : 5;
      qObj.marks = isNaN(parsed) ? 5 : Math.max(0, parsed);
      return qObj;
    });

    let total_marks = parseInt(data.total_marks, 10);
    if (isNaN(total_marks)) {
      if (questions && questions.length > 0) {
        total_marks = questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
      } else {
        total_marks = 20;
      }
    }

    const labData = {
      id: labId,
      lab_id: labId,
      subject_id: (data.subject_id !== undefined ? data.subject_id : (existingLab ? existingLab.subject_id : '')),
      subject_name: data.subject_name || (existingLab ? existingLab.subject_name : ''),
      class_id: (data.class_id !== undefined ? data.class_id : (existingLab ? existingLab.class_id : '')),
      class_name: data.class_name || (existingLab ? existingLab.class_name : ''),
      course_code: (data.course_code || (existingLab ? existingLab.course_code : '')).trim(),
      class_section: (data.class_section || (existingLab ? existingLab.class_section : '')).trim(),
      teacher_name: (data.teacher_name || (existingLab ? existingLab.teacher_name : 'Course Instructor')).trim(),
      lab_number: data.lab_number || (existingLab ? existingLab.lab_number : 'Lab 1'),
      title: (data.title || (existingLab ? existingLab.title : 'New Practical Lab')).trim(),
      description: (data.description !== undefined ? data.description : (existingLab ? existingLab.description : '')).trim(),
      duration_minutes: parseInt(data.duration_minutes, 10) || (existingLab ? existingLab.duration_minutes : 90),
      total_marks: total_marks,
      questions: questions,
      is_active: data.is_active !== undefined ? Boolean(data.is_active) : (existingLab ? existingLab.is_active : true),
      due_date: data.due_date || (existingLab ? existingLab.due_date : null)
    };

    const lab = await Lab.findOneAndUpdate(
      { $or: [{ id: labId }, { lab_id: labId }] },
      { $set: labData },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    return res.json({
      success: true,
      message: isNew ? 'Lab created successfully!' : 'Lab updated successfully!',
      lab: formatLab(lab)
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
}

router.post('/save', handleSaveLab);
router.post('/', handleSaveLab);

// ── Delete Lab ───────────────────────────────────────────────────────────────
async function handleDeleteLab(req, res) {
  try {
    const labId = req.body?.id || req.params?.id || req.query?.id;
    if (!labId) {
      return res.status(400).json({ success: false, message: 'Lab id is required.' });
    }
    const deleted = await Lab.findOneAndDelete({
      $or: [{ id: labId }, { lab_id: labId }]
    });
    return res.json({
      success: true,
      message: 'Lab deleted successfully!',
      deleted: !!deleted
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
}

router.post('/delete', handleDeleteLab);
router.delete('/:id', handleDeleteLab);

// ── Lab Questions Management ──────────────────────────────────────────────────
router.post('/questions/save', async (req, res) => {
  try {
    const { lab_id, question } = req.body || {};
    if (!lab_id || !question) {
      return res.status(400).json({ success: false, message: 'lab_id and question are required.' });
    }
    const lab = await Lab.findOne({ $or: [{ id: lab_id }, { lab_id: lab_id }] });
    if (!lab) {
      return res.status(404).json({ success: false, message: 'Target Lab not found.' });
    }
    if (!lab.questions) lab.questions = [];

    const qId = question.id ? Number(question.id) : Date.now();
    const existingIdx = lab.questions.findIndex(q => Number(q.id) === qId);

    const parsedMarks = (question.marks !== undefined && question.marks !== null && question.marks !== '')
      ? parseInt(question.marks, 10)
      : 5;
    const finalMarks = isNaN(parsedMarks) ? 5 : Math.max(0, parsedMarks);

    const updatedQuestion = {
      id: qId,
      title: (question.title || `Task ${lab.questions.length + 1}`).trim(),
      type: question.type || 'coding',
      statement: (question.statement || '').trim(),
      starter_code: question.starter_code || '',
      marks: finalMarks,
      hints: (question.hints || '').trim(),
      options: question.options || []
    };

    if (existingIdx >= 0) {
      lab.questions[existingIdx] = updatedQuestion;
    } else {
      lab.questions.push(updatedQuestion);
    }
    lab.total_marks = lab.questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
    await lab.save();

    // Auto-sync question into Question Bank
    try {
      const { syncQuestionToBankDirect } = require('./questionBank');
      syncQuestionToBankDirect({
        question: updatedQuestion,
        course_code: lab.course_code,
        class_section: lab.class_section,
        subject_name: lab.subject_name,
        teacher_name: lab.teacher_name,
        source: 'lab_auto',
        source_id: lab.id || lab.lab_id
      }).catch(() => { });
    } catch (e) { }

    return res.json({
      success: true,
      message: existingIdx >= 0 ? 'Question updated successfully!' : 'Question added to Lab successfully!',
      lab: formatLab(lab),
      question: updatedQuestion
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/questions/delete', async (req, res) => {
  try {
    const { lab_id, question_id } = req.body || {};
    if (!lab_id || !question_id) {
      return res.status(400).json({ success: false, message: 'lab_id and question_id are required.' });
    }
    const lab = await Lab.findOne({ $or: [{ id: lab_id }, { lab_id: lab_id }] });
    if (!lab) {
      return res.status(404).json({ success: false, message: 'Target Lab not found.' });
    }

    lab.questions = (lab.questions || []).filter(q => Number(q.id) !== Number(question_id));
    lab.total_marks = lab.questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
    await lab.save();

    return res.json({
      success: true,
      message: 'Question removed from Lab successfully!',
      lab: formatLab(lab)
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/questions/reorder', async (req, res) => {
  try {
    const { lab_id, questions } = req.body || {};
    if (!lab_id || !Array.isArray(questions)) {
      return res.status(400).json({ success: false, message: 'lab_id and questions array are required.' });
    }
    const lab = await Lab.findOne({ $or: [{ id: lab_id }, { lab_id: lab_id }] });
    if (!lab) {
      return res.status(404).json({ success: false, message: 'Target Lab not found.' });
    }

    lab.questions = questions;
    lab.total_marks = questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
    await lab.save();

    return res.json({
      success: true,
      message: 'Questions reordered successfully!',
      lab: formatLab(lab)
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── Assign Lab to Students ────────────────────────────────────────────────────
router.post('/assign', async (req, res) => {
  try {
    const { lab_id, student_ids, teacher_name } = req.body || {};
    const labId = (lab_id || '').trim();
    if (!labId) {
      return res.status(400).json({ success: false, message: 'lab_id is required.' });
    }
    const lab = await Lab.findOne({ $or: [{ id: labId }, { lab_id: labId }] });
    if (!lab) {
      return res.status(404).json({ success: false, message: 'Target Lab not found.' });
    }

    let recipients = [];
    if (student_ids === 'ALL' || !Array.isArray(student_ids) || student_ids.length === 0) {
      const filter = {};
      if (lab.class_section) filter.section = new RegExp('^' + lab.class_section + '$', 'i');
      const students = await Student.find(filter);
      if (students && students.length > 0) {
        recipients = students.map(s => s.student_id);
      } else {
        recipients = ['FA22-BCS-001', 'FA22-BCS-042', 'FA22-BCS-099'];
      }
    } else {
      recipients = student_ids.map(id => String(id).trim().toUpperCase());
    }

    lab.assigned_students = recipients;
    lab.assigned_at = new Date();
    lab.assigned_by = (teacher_name || 'Course Instructor').trim();
    lab.is_active = true;
    await lab.save();

    // Create notifications for students
    const notifPromises = recipients.map(sId => {
      return Notification.create({
        id: `NOTIF-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`,
        student_id: sId,
        type: 'LAB_ASSIGNMENT',
        title: `New Lab Assigned: ${lab.lab_number || 'Lab'} — ${lab.title}`,
        message: `${lab.assigned_by} has assigned ${lab.lab_number || 'Lab'} for ${lab.course_code || 'CS'} (${lab.class_section || 'Practical'}). Solve and submit tasks in the Dev-C++ workspace.`,
        read: false
      }).catch(e => console.warn('Notification create warning:', e.message));
    });
    await Promise.all(notifPromises);

    return res.json({
      success: true,
      message: `Lab "${lab.title}" successfully dispatched to ${recipients.length} student(s)!`,
      assigned_count: recipients.length,
      assigned_students: recipients,
      assigned_at: lab.assigned_at
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── Lab Submissions & Progress ────────────────────────────────────────────────
router.get('/submissions', async (req, res) => {
  try {
    const { lab_id, class_section } = req.query || {};
    const filter = {};
    if (lab_id) filter.lab_id = lab_id;
    if (class_section) filter.class_section = new RegExp('^' + class_section + '$', 'i');

    const subs = await LabSubmission.find(filter).sort({ submitted_at: -1, updatedAt: -1 });
    return res.json({
      success: true,
      count: subs.length,
      submissions: subs.map(s => {
        const obj = s.toObject ? s.toObject() : { ...s };
        obj.id = obj.id || obj.submission_id;
        return obj;
      })
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/student-progress', async (req, res) => {
  try {
    const labId = (req.query.lab_id || '').trim();
    const studentId = (req.query.student_id || '').trim().toUpperCase();
    const sub = await LabSubmission.findOne({
      lab_id: labId,
      student_id: studentId
    });
    return res.json({ success: true, submission: sub || null });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// Save question progress handler
async function handleSaveQuestionProgress(req, res) {
  try {
    const data = req.body || {};
    const labId = (data.lab_id || req.params.lab_id || '').trim();
    const questionId = String(data.question_id || '').trim();
    const studentId = (data.student_id || 'FA22-BCS-001').trim().toUpperCase();
    const studentName = (data.student_name || 'Student').trim();
    const code = data.code || (Array.isArray(data.answers) ? data.answers[0]?.code : '') || '';
    const savedAt = (data.saved_at || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ', ' + new Date().toLocaleDateString()).trim();

    if (!labId || !questionId) {
      return res.status(400).json({ success: false, message: 'lab_id and question_id are required.' });
    }

    let sub = await LabSubmission.findOne({ lab_id: labId, student_id: studentId });
    if (!sub) {
      const targetLab = await Lab.findOne({ $or: [{ id: labId }, { lab_id: labId }] }) || {};
      sub = new LabSubmission({
        id: `LSUB-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`,
        submission_id: `LSUB-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`,
        lab_id: labId,
        lab_number: targetLab.lab_number || 'Lab',
        lab_title: targetLab.title || 'Practical Lab',
        course_code: targetLab.course_code || 'CS-201',
        class_section: targetLab.class_section || 'BSCS-3B',
        student_id: studentId,
        student_name: studentName,
        status: 'IN_PROGRESS',
        questions_progress: {}
      });
    }

    if (!sub.questions_progress) sub.questions_progress = {};
    const progressCopy = { ...(sub.questions_progress || {}) };
    progressCopy[questionId] = {
      question_id: questionId,
      question_title: data.question_title || `Task ${questionId}`,
      code: code,
      saved_at: savedAt,
      timestamp_ms: Date.now(),
      updated_at: new Date().toISOString()
    };
    sub.questions_progress = progressCopy;
    sub.markModified('questions_progress');
    if (sub.status !== 'SUBMITTED') sub.status = 'IN_PROGRESS';
    await sub.save();

    return res.json({
      success: true,
      message: `Task progress saved at ${savedAt}.`,
      saved_at: savedAt,
      question_id: questionId
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
}

router.post('/submissions/save-question', handleSaveQuestionProgress);
router.post('/save-question-progress', handleSaveQuestionProgress);
router.post('/save-question', handleSaveQuestionProgress);
router.post('/:lab_id/save', handleSaveQuestionProgress);

// Final submit handler
async function handleSubmitLab(req, res) {
  try {
    const data = req.body || {};
    const labId = (data.lab_id || req.params.lab_id || '').trim();
    const studentId = (data.student_id || 'FA22-BCS-001').trim().toUpperCase();
    const studentName = (data.student_name || 'Student').trim();
    const submittedAt = (data.submitted_at || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ', ' + new Date().toLocaleDateString()).trim();

    if (!labId) {
      return res.status(400).json({ success: false, message: 'lab_id is required.' });
    }

    let sub = await LabSubmission.findOne({ lab_id: labId, student_id: studentId });
    if (!sub) {
      const targetLab = await Lab.findOne({ $or: [{ id: labId }, { lab_id: labId }] }) || {};
      sub = new LabSubmission({
        id: `LSUB-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`,
        submission_id: `LSUB-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`,
        lab_id: labId,
        lab_number: targetLab.lab_number || 'Lab',
        lab_title: targetLab.title || 'Practical Lab',
        course_code: targetLab.course_code || 'CS-201',
        class_section: targetLab.class_section || 'BSCS-3B',
        student_id: studentId,
        student_name: studentName,
        questions_progress: {}
      });
    }

    if (data.questions_progress && typeof data.questions_progress === 'object') {
      sub.questions_progress = { ...(sub.questions_progress || {}), ...data.questions_progress };
      sub.markModified('questions_progress');
    }

    sub.status = 'SUBMITTED';
    sub.submitted_at = new Date();
    sub.submitted_at_iso = new Date().toISOString();
    await sub.save();

    return res.json({
      success: true,
      message: `Lab submitted successfully at ${submittedAt}!`,
      submission: sub
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
}

router.post('/submissions/submit-lab', handleSubmitLab);
router.post('/submit', handleSubmitLab);
router.post('/:lab_id/submit', handleSubmitLab);

// ── Single Lab Retrieval & Submissions Dossier ────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const lab = await Lab.findOne({
      $or: [{ id: req.params.id }, { lab_id: req.params.id }]
    });
    if (!lab) return res.status(404).json({ success: false, message: 'Lab not found.' });
    return res.json({ success: true, lab: formatLab(lab) });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/:lab_id/submissions', async (req, res) => {
  try {
    const filter = { lab_id: req.params.lab_id };
    if (req.query.student_id) filter.student_id = req.query.student_id.toUpperCase();
    const subs = await LabSubmission.find(filter).sort({ submitted_at: -1 });
    return res.json({ success: true, submissions: subs });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/:lab_id/submissions/:student_id', async (req, res) => {
  try {
    const normId = req.params.student_id.trim().toUpperCase();
    const sub = await LabSubmission.findOne({ lab_id: req.params.lab_id, student_id: normId });
    if (!sub) return res.status(404).json({ success: false, message: 'No submission found for this student.' });
    return res.json({ success: true, submission: sub });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
