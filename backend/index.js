// ============================================================================
// Nigraan — MERN Backend Entry Point (Express + MongoDB)
// ============================================================================
require('dotenv').config();

const express = require('express');
const cors    = require('cors');
const path    = require('path');
const { connectDB } = require('./server/config/db');
const { initSmtp }  = require('./server/services/emailService');

// ── Route Imports ─────────────────────────────────────────────────────────────
const healthRoutes     = require('./server/routes/health');
const authRoutes       = require('./server/routes/auth');
const teacherRoutes    = require('./server/routes/teacher');
const studentRoutes    = require('./server/routes/student');
const quizRoutes       = require('./server/routes/quiz');
const submissionRoutes = require('./server/routes/submission');
const sessionRoutes    = require('./server/routes/session');
const systemRoutes     = require('./server/routes/system');
const labRoutes        = require('./server/routes/lab');
const subjectRoutes    = require('./server/routes/subject');
const questionBankRoutes = require('./server/routes/questionBank');
const uploadRoutes       = require('./server/routes/upload');

const app  = express();
const PORT = process.env.PORT || 3000;

// ── Middleware ─────────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ── API Routes (Strictly mounted before static files and catch-alls) ───────────
app.use('/api/health',       healthRoutes);
app.use('/api/database',     healthRoutes);   // /api/database/status handled inside health router
app.use('/api/email',        healthRoutes);   // /api/email/log handled inside health router
app.use('/api/auth',         authRoutes);
app.use('/api/otp',          authRoutes);     // alias for /api/otp/request
app.use('/api/test',         systemRoutes);   // /api/test/mock-smtp
app.use('/api/system',       systemRoutes);   // /api/system/last-email, /api/system/smtp-config
app.use('/api/session',      sessionRoutes);  // /api/session/heartbeat
app.use('/api/exam',         submissionRoutes);// /api/exam/submit
app.use('/api/submissions',  submissionRoutes);
app.use('/api/submission',   submissionRoutes);// /api/submission/submit
app.use('/api/teacher',      teacherRoutes);
app.use('/api/student',      studentRoutes);  // /api/student/... endpoints
app.use('/api/students',     studentRoutes);  // /api/students/... (list & join class)
app.use('/api/quizzes',      quizRoutes);
app.use('/api/quiz',         quizRoutes);
app.use('/api/labs',         labRoutes);
app.use('/api/lab',          labRoutes);
app.use('/api/subjects',     subjectRoutes);
app.use('/api/lab-subjects', subjectRoutes);  // legacy alias
app.use('/api/lab-classes',  subjectRoutes);  // /api/lab-classes/save, delete
app.use('/api/question-bank', questionBankRoutes);
app.use('/api/questions-bank', questionBankRoutes);
app.use('/api/upload',        uploadRoutes);

// ── Persistent Uploads Static Route ───────────────────────────────────────────
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ── Dedicated Portal Routes (Clean URL Separation: Student & Teacher) ─────────
app.get('/student', (req, res) => {
  res.sendFile(path.join(__dirname, 'student_portal.html'));
});
app.get('/student-portal', (req, res) => {
  res.sendFile(path.join(__dirname, 'student_portal.html'));
});
app.get('/teacher', (req, res) => {
  res.sendFile(path.join(__dirname, 'teacher_portal.html'));
});
app.get('/teacher-portal', (req, res) => {
  res.sendFile(path.join(__dirname, 'teacher_portal.html'));
});

// ── Serve Static Files (portals & assets) ─────────────────────────────────────
app.use(express.static(__dirname));

// ── Catch-all: Serve index.html (SPA fallback for non-API GET routes) ────────
app.use((req, res, next) => {
  if (req.method !== 'GET') return next();
  const indexPath = path.join(__dirname, 'index.html');
  const fs = require('fs');
  if (fs.existsSync(indexPath)) {
    res.sendFile(indexPath);
  } else {
    res.status(404).json({ message: 'Not found' });
  }
});

// ── Error Handler ─────────────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err.message);
  res.status(500).json({ success: false, message: err.message });
});

// ── Boot ──────────────────────────────────────────────────────────────────────
async function start() {
  await connectDB();
  initSmtp();
  return new Promise((resolve) => {
    const server = app.listen(PORT, () => {
      console.log(`\n🚀 Nigraan MERN Server running on http://localhost:${PORT}`);
      console.log(`📚 Teacher Portal  → http://localhost:${PORT}/teacher_portal.html`);
      console.log(`🎓 Student Portal  → http://localhost:${PORT}/student_portal.html`);
      console.log(`💉 Health Check    → http://localhost:${PORT}/api/health\n`);
      resolve(server);
    });
  });
}

if (require.main === module) {
  start().catch(err => {
    console.error('❌ Server startup failed:', err.message);
    process.exit(1);
  });
}

module.exports = app;
