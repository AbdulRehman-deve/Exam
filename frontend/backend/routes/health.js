// ============================================================================
// Nigraan — Health, SMTP & Email Log Routes
// ============================================================================
const express = require('express');
const router = express.Router();
const { getStatus } = require('../config/db');
const ActiveSession = require('../models/ActiveSession');
const Submission = require('../models/Submission');
const Quiz = require('../models/Quiz');
const SentEmail = require('../models/SentEmail');

// GET /api/health
router.get('/', async (req, res) => {
  try {
    const dbStatus = getStatus();
    const activeSessions = await ActiveSession.countDocuments();
    const submissionsCount = await Submission.countDocuments();
    const quizzesCount = await Quiz.countDocuments();
    return res.json({
      status: 'online',
      system: 'Nigraan Server (MERN)',
      database_name: 'nigraan',
      database_engine: 'MongoDB (Mongoose)',
      mongodb_connected: dbStatus.connected,
      timestamp: new Date().toISOString(),
      active_sessions_count: activeSessions,
      submissions_count: submissionsCount,
      quizzes_count: quizzesCount,
    });
  } catch (err) { return res.status(500).json({ success: false, message: err.message }); }
});

// GET /api/email/log
router.get('/email/log', async (req, res) => {
  try {
    const emails = await SentEmail.find({}).sort({ sent_at: -1 }).limit(60);
    return res.json({ success: true, emails });
  } catch (err) { return res.status(500).json({ success: false, message: err.message }); }
});

// GET /api/database/status
router.get('/database/status', async (req, res) => {
  try {
    const dbStatus = getStatus();
    return res.json({
      success: true,
      database: 'nigraan',
      engine: 'MongoDB',
      connected: dbStatus.connected,
      readyState: dbStatus.readyState,
      host: dbStatus.host,
      port: dbStatus.port,
    });
  } catch (err) { return res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
