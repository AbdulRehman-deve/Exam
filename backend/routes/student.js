// ============================================================================
// Nigraan — Student Routes (Profile, History, Notifications, Classes, Sessions)
// ============================================================================
const express = require('express');
const router = express.Router();
const Student = require('../models/Student');
const ActiveSession = require('../models/ActiveSession');
const Submission = require('../models/Submission');
const Subject = require('../models/Subject');
const Enrollment = require('../models/Enrollment');
const Notification = require('../models/Notification');
const storageService = require('../services/storageService');
const { isValidEmail } = require('../services/emailService');

function ensureClassJoinCode(subjCode, className, existingCode) {
  if (existingCode && typeof existingCode === 'string' && existingCode.trim().length >= 4) {
    return existingCode.trim().toUpperCase();
  }
  const cleanSubj = (subjCode || 'CS').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const cleanClass = (className || '1A').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return `${cleanSubj}-${cleanClass}`;
}

// GET /api/student/history
router.get('/history', async (req, res) => {
  try {
    const studentId = (req.query.student_id || req.query.id || '').trim().toUpperCase();
    if (!studentId) return res.status(400).json({ success: false, message: 'student_id required.' });

    const submissions = await Submission.find({
      student_id: { $regex: new RegExp(`^${studentId}$`, 'i') },
    }).sort({ submitted_at: -1 });

    const history = submissions.map(s => ({
      id: s.id || s.submission_id,
      submission_id: s.submission_id || s.id,
      quiz_id: s.quiz_id,
      quiz_title: s.quiz_title || s.quiz_id,
      course_code: s.course_code || 'CS-201',
      quiz_type: s.quiz_type || 'Midterm Exam',
      class_section: s.class_section || 'BSCS-4A',
      teacher_name: s.teacher_name || 'Course Instructor',
      student_id: s.student_id,
      student_name: s.student_name,
      submitted_at: s.submitted_at,
      submission_status: s.submission_status || 'ON_TIME',
      late_label: s.late_label || 'On Time',
      violations_count: s.violations_count || 0,
      violation_logs: s.violation_logs || [],
      score: s.score,
      total_marks: s.total_marks,
      obtained_marks: s.obtained_marks,
      grade: s.grade,
      teacher_feedback: s.teacher_feedback,
    }));

    return res.json({ success: true, count: history.length, history });
  } catch (err) { return res.status(500).json({ success: false, message: err.message }); }
});

// GET /api/student/profile
router.get('/profile', async (req, res) => {
  try {
    const studentId = (req.query.student_id || req.query.id || '').trim().toUpperCase();
    const email = (req.query.email || '').trim().toLowerCase();

    let student = null;
    if (studentId) student = await Student.findOne({ student_id: studentId });
    if (!student && email) student = await Student.findOne({ email });
    if (!student) return res.status(404).json({ success: false, message: 'Student record not found.' });

    const profilePic = student.avatar || student.profile_picture || storageService.getProfilePictureUrl({ userType: 'student', userId: student.student_id }) || '';

    return res.json({
      success: true,
      student: {
        student_id: student.student_id,
        full_name: student.full_name,
        email: student.email,
        department: student.department || 'Computer Science',
        section: student.section || 'BSCS-4A',
        academic_batch: student.academic_batch || 'BS CS',
        phone: student.phone || '',
        class_id: student.class_id || '',
        avatar: profilePic,
        profile_picture: profilePic,
        created_at: student.created_at,
      },
    });
  } catch (err) { return res.status(500).json({ success: false, message: err.message }); }
});

// POST /api/student/profile/update
router.post('/profile/update', async (req, res) => {
  try {
    const { student_id, full_name, department, academic_batch, section, phone, email, avatar, profile_picture } = req.body;
    const normId = (student_id || '').trim().toUpperCase();
    if (!normId) return res.status(400).json({ success: false, message: 'student_id required.' });

    let student = await Student.findOne({ student_id: normId });
    if (!student) {
      student = new Student({ student_id: normId, full_name: full_name || 'Student', email: email || `${normId.toLowerCase()}@university.edu.pk` });
    }

    if (full_name) student.full_name = full_name.trim();
    if (department) student.department = department.trim();
    if (academic_batch) student.academic_batch = academic_batch.trim();
    if (section) student.section = section.trim();
    if (phone) student.phone = phone.trim();
    if (email) student.email = email.trim().toLowerCase();

    // Handle structured backend avatar storage
    const imgPayload = avatar !== undefined ? avatar : profile_picture;
    if (imgPayload !== undefined) {
      if (typeof imgPayload === 'string' && imgPayload.startsWith('data:image/')) {
        const saved = await storageService.saveProfilePicture({
          userType: 'student',
          userId: normId,
          dataOrBuffer: imgPayload
        });
        student.avatar = saved.relativeUrl;
        student.profile_picture = saved.relativeUrl;
      } else if (imgPayload === '') {
        await storageService.removeProfilePicture({ userType: 'student', userId: normId });
        student.avatar = '';
        student.profile_picture = '';
      } else if (typeof imgPayload === 'string' && imgPayload.startsWith('/uploads/')) {
        student.avatar = imgPayload;
        student.profile_picture = imgPayload;
      }
    }

    await student.save();

    // Also sync JSON database dual-layer
    try {
      const { syncJsonDatabase } = require('./upload');
      syncJsonDatabase('student', normId, student.avatar || '');
    } catch (e) { }

    return res.json({
      success: true,
      message: 'Profile updated successfully.',
      student: {
        student_id: student.student_id,
        full_name: student.full_name,
        email: student.email,
        department: student.department,
        section: student.section,
        academic_batch: student.academic_batch,
        phone: student.phone,
        avatar: student.avatar || '',
        profile_picture: student.profile_picture || '',
      },
    });
  } catch (err) { return res.status(500).json({ success: false, message: err.message }); }
});

// GET /api/student/notifications
router.get('/notifications', async (req, res) => {
  try {
    const studentId = (req.query.student_id || '').trim().toUpperCase();
    const query = studentId ? { $or: [{ student_id: studentId }, { student_id: 'ALL' }] } : {};
    let notifs = await Notification.find(query).sort({ created_at: -1 });

    const unreadCount = notifs.filter(n => !n.read).length;
    return res.json({
      success: true,
      count: notifs.length,
      unread_count: unreadCount,
      notifications: notifs,
    });
  } catch (err) { return res.status(500).json({ success: false, message: err.message }); }
});

// POST /api/student/notifications/read
router.post('/notifications/read', async (req, res) => {
  try {
    const { id, student_id } = req.body;
    const normId = (student_id || '').trim().toUpperCase();

    if (id === 'ALL') {
      const q = normId ? { $or: [{ student_id: normId }, { student_id: 'ALL' }] } : {};
      await Notification.updateMany(q, { $set: { read: true } });
    } else if (id) {
      await Notification.updateOne({ $or: [{ id }, { _id: id }] }, { $set: { read: true } });
    }

    return res.json({ success: true, message: 'Notification(s) marked as read.' });
  } catch (err) { return res.status(500).json({ success: false, message: err.message }); }
});

// POST /api/students/join-class or /api/labs/join-class
async function handleJoinClass(req, res) {
  try {
    const data = req.body;
    const studentId = (data.student_id || 'FA22-BCS-005').trim().toUpperCase();
    const studentName = (data.student_name || 'Student').trim();
    const rawCode = (data.join_code || data.code || '').trim();
    const cleanCode = rawCode.replace(/[\s\-_]/g, '').toUpperCase();
    const clientSection = (data.section || data.assigned_section || '').trim().toUpperCase();

    if (!cleanCode) {
      return res.status(400).json({ success: false, message: 'Class Join Code is required.' });
    }

    const allSubjects = await Subject.find({});
    let matchedSubject = null;
    let matchedClass = null;

    for (const subj of allSubjects) {
      if (!Array.isArray(subj.classes)) continue;
      for (const cls of subj.classes) {
        if (!cls.join_code) {
          cls.join_code = ensureClassJoinCode(subj.code, cls.name, cls.join_code);
        }
        const clsJoinCode = (cls.join_code || '').replace(/[\s\-_]/g, '').toUpperCase();
        const cleanSubjCode = (subj.code || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
        const cleanClsName = (cls.name || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
        const altCode = `${cleanSubjCode}${cleanClsName}`;

        if (
          clsJoinCode === cleanCode ||
          altCode === cleanCode ||
          (cls.name && cls.name.replace(/[\s\-_]/g, '').toUpperCase() === cleanCode) ||
          (cls.id && cls.id.replace(/[\s\-_]/g, '').toUpperCase() === cleanCode)
        ) {
          matchedSubject = subj;
          matchedClass = cls;
          break;
        }
      }
      if (matchedClass) break;
    }

    if (!matchedClass || !matchedSubject) {
      return res.status(404).json({
        success: false,
        message: `Invalid Class Code "${rawCode}". Please verify the code provided by your course instructor.`,
      });
    }

    // Section check
    const matchedClassName = (matchedClass.name || '').trim().toUpperCase();
    if (clientSection && matchedClassName && clientSection !== matchedClassName) {
      return res.status(403).json({
        success: false,
        error_code: 'SECTION_MISMATCH',
        message: `⛔ Access Denied: You belong to section ${clientSection}. You are only permitted to enter or join labs for your assigned section (${clientSection}).`,
      });
    }

    // Check existing enrollment
    const existingEnrollment = await Enrollment.findOne({
      student_id: studentId,
      $or: [
        { class_id: matchedClass.id },
        { class_name: matchedClass.name, subject_id: matchedSubject.subject_id || matchedSubject.id },
      ],
    });

    const isAlreadyEnrolled = !!existingEnrollment;

    let enrollment = existingEnrollment;
    if (!enrollment) {
      enrollment = await Enrollment.create({
        id: `ENR-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`,
        student_id: studentId,
        student_name: studentName,
        email: data.email || `${studentId.toLowerCase()}@university.edu.pk`,
        department: data.department || 'Computer Science',
        subject_id: matchedSubject.subject_id || matchedSubject.id,
        subject_code: matchedSubject.code,
        subject_name: matchedSubject.name,
        class_id: matchedClass.id,
        class_name: matchedClass.name,
        section: matchedClass.name,
        join_code: matchedClass.join_code,
        enrolled_via: 'TEAM_CODE',
      });

      // Update student's section
      await Student.findOneAndUpdate(
        { student_id: studentId },
        { section: matchedClass.name, class_id: matchedClass.id, full_name: studentName },
        { upsert: true }
      );
    }

    return res.status(200).json({
      success: true,
      already_enrolled: isAlreadyEnrolled,
      message: isAlreadyEnrolled
        ? `You are already enrolled in ${matchedSubject.code} - ${matchedClass.name}!`
        : `🎉 Successfully joined class ${matchedSubject.code} - ${matchedClass.name}!`,
      subject: matchedSubject,
      class: matchedClass,
      enrollment,
    });
  } catch (err) { return res.status(500).json({ success: false, message: err.message }); }
}

router.post('/join-class', handleJoinClass);

// GET /api/students/enrolled-classes
router.get('/enrolled-classes', async (req, res) => {
  try {
    const studentId = (req.query.student_id || '').trim().toUpperCase();
    const allSubjects = await Subject.find({});
    const userEnrollments = studentId ? await Enrollment.find({ student_id: studentId }) : [];
    const studentRecord = studentId ? await Student.findOne({ student_id: studentId }) : null;
    const studentSection = studentRecord ? (studentRecord.section || '').toUpperCase() : '';

    const enrolledSubjects = [];

    allSubjects.forEach(subj => {
      const enrolledClasses = (subj.classes || []).filter(cls => {
        const isExplicit = userEnrollments.some(e =>
          e.class_id === cls.id ||
          (e.subject_id === (subj.subject_id || subj.id) && e.class_name && e.class_name.toUpperCase() === cls.name.toUpperCase()) ||
          (e.class_name && e.class_name.toUpperCase() === cls.name.toUpperCase())
        );
        if (isExplicit) return true;
        if (studentSection && cls.name && cls.name.toUpperCase() === studentSection) return true;
        return false;
      });

      if (enrolledClasses.length > 0) {
        const obj = subj.toObject ? subj.toObject() : { ...subj };
        obj.id = obj.subject_id || obj.id || String(obj._id);
        obj.subject_id = obj.id;
        obj.classes = enrolledClasses.map(cls => {
          const cObj = cls.toObject ? cls.toObject() : { ...cls };
          if (!cObj.id) cObj.id = `CLS-${(cObj.name || 'A').replace(/[^a-zA-Z0-9]/g, '')}`;
          return cObj;
        });
        enrolledSubjects.push(obj);
      }
    });

    return res.json({
      success: true,
      count: enrolledSubjects.length,
      subjects: enrolledSubjects,
    });
  } catch (err) { return res.status(500).json({ success: false, message: err.message }); }
});

// GET /api/student/active-sessions
router.get('/active-sessions', async (req, res) => {
  try {
    const cutoff = new Date(Date.now() - 120 * 1000);
    await ActiveSession.deleteMany({ last_heartbeat: { $lt: cutoff } });
    const sessions = await ActiveSession.find({});
    return res.json({ success: true, sessions });
  } catch (err) { return res.status(500).json({ success: false, message: err.message }); }
});

// GET /api/students (roster)
router.get('/', async (req, res) => {
  try {
    const students = await Student.find({}).select('-otp_hash -otp_expires -otp_attempts -otp_resend_at -password');
    return res.json({ success: true, students });
  } catch (err) { return res.status(500).json({ success: false, message: err.message }); }
});

// POST /api/student/register or /api/students/register
router.post('/register', async (req, res) => {
  try {
    const { student_id, registration_number, full_name, email, phone, phone_number, department, section, academic_batch } = req.body;
    const normId = (student_id || registration_number || '').trim().toUpperCase();
    const normFullName = (full_name || '').trim();
    const normEmail = (email || '').trim().toLowerCase();
    const userPhone = (phone || phone_number || '').trim();

    if (!normId || !normFullName || !normEmail) {
      return res.status(400).json({
        success: false,
        message: 'Registration ID, Full Name, and Personal Email are required.'
      });
    }

    const exists = await Student.findOne({
      $or: [{ student_id: normId }, { email: normEmail }]
    });

    if (exists) {
      return res.status(409).json({
        success: false,
        already_registered: true,
        message: `Student with ID [${exists.student_id}] or email [${exists.email}] is already registered.`
      });
    }

    const { getClientNetworkInfo } = require('../services/macService');
    const netInfo = getClientNetworkInfo(req);

    const student = await Student.create({
      student_id: normId,
      registration_number: normId,
      full_name: normFullName,
      email: normEmail,
      phone: userPhone,
      phone_number: userPhone,
      mac_address: netInfo.mac || '',
      ip_address: netInfo.ip || '',
      department: (department || 'Computer Science').trim(),
      section: (section || 'BSCS-4A').trim(),
      academic_batch: (academic_batch || 'BS CS').trim()
    });

    return res.json({
      success: true,
      message: 'Student account registered successfully in MongoDB!',
      student: {
        student_id: student.student_id,
        registration_number: student.registration_number,
        full_name: student.full_name,
        email: student.email,
        phone: student.phone,
        department: student.department,
        section: student.section,
        mac_address: student.mac_address,
        ip_address: student.ip_address
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/students (add student)
router.post('/', async (req, res) => {
  try {
    const { student_id, registration_number, full_name, email, department, section, phone, phone_number } = req.body;
    if (!student_id || !full_name || !email) return res.status(400).json({ success: false, message: 'student_id, full_name, email required.' });
    const normId    = (student_id || registration_number).trim().toUpperCase();
    const normEmail = email.trim().toLowerCase();
    const userPhone = (phone || phone_number || '').trim();
    const exists = await Student.findOne({ $or: [{ student_id: normId }, { email: normEmail }] });
    if (exists) return res.status(400).json({ success: false, message: 'Student already registered.' });

    const { getClientNetworkInfo } = require('../services/macService');
    const netInfo = getClientNetworkInfo(req);

    const student = await Student.create({
      student_id: normId,
      registration_number: normId,
      full_name: full_name.trim(),
      email: normEmail,
      phone: userPhone,
      phone_number: userPhone,
      mac_address: netInfo.mac || '',
      ip_address: netInfo.ip || '',
      department: department || 'Computer Science',
      section: section || 'BSCS-4A'
    });
    return res.json({ success: true, student });
  } catch (err) { return res.status(500).json({ success: false, message: err.message }); }
});

// PUT /api/students/:student_id
router.put('/:student_id', async (req, res) => {
  try {
    const { pickAllowedFields, validateString, validateEmail, hasDangerousKeys } = require('../utils/security');
    if (hasDangerousKeys(req.body)) {
      return res.status(400).json({ success: false, error_code: 'NOSQL_OPERATOR_REJECTED', message: 'Invalid update payload.' });
    }
    if (req.body && (req.body.role !== undefined || req.body.permissions !== undefined || req.body.passwordHash !== undefined || req.body.isAdmin !== undefined)) {
      return res.status(403).json({ success: false, error_code: 'PROTECTED_FIELD_MODIFICATION', message: 'Protected fields (role, permissions, passwordHash) cannot be modified here.' });
    }
    const normId = req.params.student_id.trim().toUpperCase();
    const allowed = pickAllowedFields(req.body, ['full_name', 'email', 'department', 'section']);
    const update = {};
    if (allowed.full_name !== undefined) {
      const check = validateString(allowed.full_name, 'full_name', { required: true, maxLen: 120 });
      if (!check.ok) return res.status(400).json({ success: false, error_code: check.error_code, message: check.message });
      update.full_name = check.value;
    }
    if (allowed.email !== undefined) {
      const check = validateEmail(allowed.email);
      if (!check.ok) return res.status(400).json({ success: false, error_code: check.error_code, message: check.message });
      update.email = check.value;
    }
    if (allowed.department !== undefined) {
      const check = validateString(allowed.department, 'department', { required: false, maxLen: 120 });
      if (!check.ok) return res.status(400).json({ success: false, error_code: check.error_code, message: check.message });
      update.department = check.value;
    }
    if (allowed.section !== undefined) {
      const check = validateString(allowed.section, 'section', { required: false, maxLen: 60 });
      if (!check.ok) return res.status(400).json({ success: false, error_code: check.error_code, message: check.message });
      update.section = check.value;
    }
    const student = await Student.findOneAndUpdate({ student_id: normId }, { $set: update }, { new: true }).select('-password -passwordHash');
    if (!student) return res.status(404).json({ success: false, message: 'Student not found.' });
    return res.json({ success: true, student });
  } catch (err) { return res.status(500).json({ success: false, message: err.message }); }
});

// DELETE /api/students/:student_id
router.delete('/:student_id', async (req, res) => {
  try {
    const normId = req.params.student_id.trim().toUpperCase();
    await Student.findOneAndDelete({ student_id: normId });
    return res.json({ success: true, message: 'Student removed.' });
  } catch (err) { return res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
