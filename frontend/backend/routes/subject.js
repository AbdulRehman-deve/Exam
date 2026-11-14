const express = require('express');
const router = express.Router();
const Subject = require('../models/Subject');

const DEFAULT_SUBJECTS = [
  {
    subject_id: 'SUBJ-CS201',
    code: 'CS-201',
    icon: '💻',
    name: 'Object Oriented Programming',
    department: 'Computer Science',
    description: 'Core OOP concepts in C++: Classes, Encapsulation, Polymorphism, Inheritance, Memory Management, and Virtual Functions.',
    classes: [
      { id: 'CLS-BSCS4A-001', name: 'BSCS-4A', session: '2024-2028', semester: 'Semester 4', degree: 'BS Computer Science', join_code: 'CS201-BSCS4A' },
      { id: 'CLS-BSCS4B-002', name: 'BSCS-4B', session: '2024-2028', semester: 'Semester 4', degree: 'BS Computer Science', join_code: 'CS201-BSCS4B' },
      { id: 'CLS-BSSE3A-003', name: 'BSSE-3A', session: '2023-2027', semester: 'Semester 3', degree: 'BS Software Engineering', join_code: 'CS201-BSSE3A' }
    ]
  },
  {
    subject_id: 'SUBJ-CS301',
    code: 'CS-301',
    icon: '⚡',
    name: 'Data Structures & Algorithms',
    department: 'Computer Science',
    description: 'Implementation and analysis of Linked Lists, Stacks, Queues, Binary Trees, BSTs, Graphs, and Sorting Algorithms.',
    classes: [
      { id: 'CLS-BSCS4A-004', name: 'BSCS-4A', session: '2024-2028', semester: 'Semester 4', degree: 'BS Computer Science', join_code: 'CS301-BSCS4A' },
      { id: 'CLS-BSCS4B-005', name: 'BSCS-4B', session: '2024-2028', semester: 'Semester 4', degree: 'BS Computer Science', join_code: 'CS301-BSCS4B' },
      { id: 'CLS-BSAI5B-006', name: 'BSAI-5B', session: '2022-2026', semester: 'Semester 5', degree: 'BS Artificial Intelligence', join_code: 'CS301-BSAI5B' }
    ]
  },
  {
    subject_id: 'SUBJ-CS204',
    code: 'CS-204',
    icon: '🌐',
    name: 'Web Technologies & Internet Systems',
    department: 'Software Engineering',
    description: 'Full-stack web engineering: Node.js, Express, MongoDB, RESTful APIs, responsive frontend architectures.',
    classes: [
      { id: 'CLS-BSSE3A-007', name: 'BSSE-3A', session: '2023-2027', semester: 'Semester 3', degree: 'BS Software Engineering', join_code: 'CS204-BSSE3A' },
      { id: 'CLS-BSCS4A-008', name: 'BSCS-4A', session: '2024-2028', semester: 'Semester 4', degree: 'BS Computer Science', join_code: 'CS204-BSCS4A' }
    ]
  },
  {
    subject_id: 'SUBJ-CS305',
    code: 'CS-305',
    icon: '🗄️',
    name: 'Database Systems & SQL Modeling',
    department: 'Computer Science',
    description: 'Relational design, normalization (1NF-BCNF), ACID transactions, indexing, stored procedures, and NoSQL document storage.',
    classes: [
      { id: 'CLS-BSCS4A-009', name: 'BSCS-4A', session: '2024-2028', semester: 'Semester 4', degree: 'BS Computer Science', join_code: 'CS305-BSCS4A' },
      { id: 'CLS-BSCS4B-010', name: 'BSCS-4B', session: '2024-2028', semester: 'Semester 4', degree: 'BS Computer Science', join_code: 'CS305-BSCS4B' },
      { id: 'CLS-BSSE3A-011', name: 'BSSE-3A', session: '2023-2027', semester: 'Semester 3', degree: 'BS Software Engineering', join_code: 'CS305-BSSE3A' }
    ]
  }
];

function normalizeAcademicSession(semester, existingSession) {
  if (existingSession && (existingSession.includes('-') || existingSession.includes('20'))) {
    return existingSession;
  }
  const semStr = String(semester || '').toLowerCase();
  if (semStr.includes('1') || semStr.includes('2')) return '2025-2029';
  if (semStr.includes('3') || semStr.includes('4')) return '2024-2028';
  if (semStr.includes('5') || semStr.includes('6')) return '2023-2027';
  if (semStr.includes('7') || semStr.includes('8')) return '2022-2026';
  return '2024-2028';
}

function ensureClassJoinCode(courseCode, className, existingCode) {
  if (existingCode && existingCode.trim()) return existingCode.trim();
  const cleanCourse = (courseCode || 'COURSE').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const cleanClass = (className || 'SEC').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return `${cleanCourse}-${cleanClass}`;
}

// GET /api/subjects
router.get('/', async (req, res) => {
  try {
    let subjects = await Subject.find({});
    // Do not auto-seed random mock subjects into database. Only return what is in DB.
    const formatted = [];
    for (const s of subjects) {
      const obj = s.toObject ? s.toObject() : s;
      if (!obj.id && obj.subject_id) obj.id = obj.subject_id;
      if (!obj.classes) obj.classes = [];
      let updatedClasses = false;
      obj.classes.forEach(cls => {
        if (!cls.id) cls.id = `CLS-${cls.name}-${Date.now().toString().slice(-4)}`;
        if (!cls.join_code) cls.join_code = ensureClassJoinCode(obj.code, cls.name, cls.join_code);
        const normSession = normalizeAcademicSession(cls.semester, cls.session);
        if (cls.session !== normSession) {
          cls.session = normSession;
          updatedClasses = true;
        }
      });
      if (updatedClasses && s.save) {
        s.classes = obj.classes;
        await s.save();
      }
      formatted.push(obj);
    }

    return res.json({ success: true, lab_subjects: formatted, subjects: formatted });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// Save Subject Handler
async function handleSaveSubject(req, res) {
  try {
    const data = req.body;
    const subjectId = data.id || data.subject_id || `SUBJ-${data.code ? data.code.replace(/[^a-zA-Z0-9]/g, '') : Date.now()}`;
    const subject = await Subject.findOneAndUpdate(
      { $or: [{ subject_id: subjectId }, { id: subjectId }] },
      { ...data, subject_id: subjectId, id: subjectId },
      { upsert: true, returnDocument: 'after' }
    );
    return res.json({ success: true, message: 'Subject saved successfully.', subject });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
}

// Delete Subject Handler
async function handleDeleteSubject(req, res) {
  try {
    const id = req.body.id || req.body.subject_id;
    if (!id) return res.status(400).json({ success: false, message: 'id required' });
    await Subject.deleteOne({ $or: [{ subject_id: id }, { id }] });
    return res.json({ success: true, message: 'Subject deleted.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
}

// Save Class Handler
async function handleSaveClass(req, res) {
  try {
    const { subject_id, class_id, name, session, semester, degree, join_code } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Class name is required.' });
    }

    const cleanName = name.trim().toUpperCase();
    const cleanSession = (session && session.trim()) ? session.trim() : '2024-2028';
    const clsId = class_id || `CLS-${cleanName.replace(/[^a-zA-Z0-9]/g, '')}-${Date.now().toString().slice(-4)}`;

    let allSubjects = await Subject.find({});
    if (allSubjects.length === 0) {
      allSubjects = await Subject.insertMany(DEFAULT_SUBJECTS);
    }

    if (subject_id && subject_id !== 'all') {
      const subj = allSubjects.find(s => s.subject_id === subject_id || s.id === subject_id || String(s._id) === subject_id || s.code === subject_id);
      if (subj) {
        const cleanJoinCode = ensureClassJoinCode(subj.code, cleanName, join_code);
        const existingIdx = (subj.classes || []).findIndex(c => c.id === clsId || (c.name && c.name.toUpperCase() === cleanName));
        const classObj = { id: clsId, name: cleanName, session: cleanSession, semester: semester || 'Semester 4', degree: degree || 'BS Computer Science', join_code: cleanJoinCode };
        if (existingIdx >= 0) subj.classes[existingIdx] = classObj;
        else subj.classes.push(classObj);
        await subj.save();
        return res.json({ success: true, message: 'Class saved.', subject: subj, class: classObj });
      }
    }

    // Top-level class creation/update: update or register across all subjects where present
    let updatedAny = false;
    for (const subj of allSubjects) {
      const cleanJoinCode = ensureClassJoinCode(subj.code, cleanName, join_code);
      const existingIdx = (subj.classes || []).findIndex(c => c.id === clsId || (c.name && c.name.toUpperCase() === cleanName));
      const classObj = { id: clsId, name: cleanName, session: cleanSession, semester: semester || 'Semester 4', degree: degree || 'BS Computer Science', join_code: cleanJoinCode };
      if (existingIdx >= 0) {
        subj.classes[existingIdx] = classObj;
        await subj.save();
        updatedAny = true;
      }
    }

    // If new class not present in any subject yet, register it in all subjects so it is available across the portal
    if (!updatedAny && allSubjects.length > 0) {
      for (const subj of allSubjects) {
        const cleanJoinCode = ensureClassJoinCode(subj.code, cleanName, join_code);
        subj.classes.push({ id: clsId, name: cleanName, session: cleanSession, semester: semester || 'Semester 4', degree: degree || 'BS Computer Science', join_code: cleanJoinCode });
        await subj.save();
      }
    }

    return res.json({ success: true, message: 'Class saved successfully.', class_id: clsId });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
}

// Delete Class Handler
async function handleDeleteClass(req, res) {
  try {
    const { subject_id, class_id, name } = req.body;
    let allSubjects = await Subject.find({});
    for (const subj of allSubjects) {
      subj.classes = (subj.classes || []).filter(c => {
        if (class_id && c.id === class_id) return false;
        if (name && c.name && c.name.toUpperCase() === name.toUpperCase()) return false;
        return true;
      });
      await subj.save();
    }
    return res.json({ success: true, message: 'Class deleted successfully.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
}

// Routing dispatch
router.post('/classes/save', handleSaveClass);
router.post('/classes/delete', handleDeleteClass);

router.post('/save', (req, res, next) => {
  if (req.baseUrl && req.baseUrl.includes('class')) {
    return handleSaveClass(req, res, next);
  }
  return handleSaveSubject(req, res, next);
});

router.post('/delete', (req, res, next) => {
  if (req.baseUrl && req.baseUrl.includes('class')) {
    return handleDeleteClass(req, res, next);
  }
  return handleDeleteSubject(req, res, next);
});

router.post('/', (req, res, next) => {
  if (req.baseUrl && req.baseUrl.includes('class')) {
    return handleSaveClass(req, res, next);
  }
  return handleSaveSubject(req, res, next);
});

// GET /api/subjects/:id
router.get('/:id', async (req, res) => {
  try {
    const subject = await Subject.findOne({ $or: [{ subject_id: req.params.id }, { id: req.params.id }] });
    if (!subject) return res.status(404).json({ success: false, message: 'Subject not found.' });
    return res.json({ success: true, subject });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
