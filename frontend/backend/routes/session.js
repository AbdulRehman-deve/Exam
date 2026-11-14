// ============================================================================
// Nigraan — Session Heartbeat & Anti-Cheat Violation Reporting Routes
// ============================================================================
const express = require('express');
const router = express.Router();
const ActiveSession = require('../models/ActiveSession');

// POST /api/session/heartbeat
router.post('/heartbeat', async (req, res) => {
  try {
    const {
      student_id,
      session_token,
      violation_type,
      violation_description,
      screenshot,
      draft_answers,
      draft_dev_cpp,
      action,
      elapsed_seconds,
    } = req.body;

    const normStudentId = (student_id || '').trim().toUpperCase();
    if (!normStudentId) {
      return res.status(400).json({ success: false, message: 'student_id required.' });
    }

    let session = await ActiveSession.findOne({ student_id: normStudentId });
    if (!session) {
      // Create session on the fly if needed for testing or recovery
      session = new ActiveSession({
        session_token: session_token || `MOCK-${Date.now()}`,
        student_id: normStudentId,
        started_at: new Date(),
        last_heartbeat: new Date(),
        status: 'ACTIVE',
      });
    }

    if (session_token && session.session_token && session.session_token !== session_token) {
      return res.status(401).json({ success: false, message: 'Invalid or expired session. Terminating exam access.' });
    }

    session.last_heartbeat = new Date();
    if (draft_answers) session.draft_answers = draft_answers;
    if (draft_dev_cpp !== undefined) session.draft_dev_cpp = draft_dev_cpp;
    if (elapsed_seconds !== undefined && !session.is_frozen) {
      session.elapsed_seconds = Number(elapsed_seconds);
    }

    // Handle student auto-freeze triggers (inactivity or violation limit)
    if (action === 'inactivity_freeze' || action === 'violation_freeze') {
      if (!session.is_frozen) {
        session.status = 'FROZEN';
        session.is_frozen = true;
        session.freeze_reason = (action === 'inactivity_freeze') ? 'inactivity' : 'violation_limit';
        session.frozen_at = new Date();
        session.unfrozen_at = null;
        session.deduct_seconds = 0;
      }
    }

    // Handle client acknowledgement of unfreeze (resets one-time deduction flag)
    if (action === 'ack_unfreeze') {
      session.deduct_seconds = 0;
    }

    if (violation_type) {
      session.violations_count = (session.violations_count || 0) + 1;
      if (!session.violation_logs) session.violation_logs = [];

      session.violation_logs.push({
        id: `VIOL-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        type: violation_type,
        description: violation_description || 'Exam security violation detected',
        screenshot: screenshot || null,
        timestamp: new Date().toISOString(),
      });

      // Strict Enforcement: Auto-freeze session when violations reach 5 or more!
      if (session.violations_count >= 5 && action !== 'inactivity_freeze') {
        if (!session.is_frozen) {
          session.status = 'FROZEN';
          session.is_frozen = true;
          session.freeze_reason = 'violation_limit';
          session.frozen_at = new Date();
          session.unfrozen_at = null;
          session.deduct_seconds = 0;
        } else if (session.is_frozen && session.freeze_reason !== 'violation_limit' && session.freeze_reason !== 'inactivity') {
          session.freeze_reason = 'violation_limit';
        }
      }
    }

    await session.save();

    return res.status(200).json({
      success: true,
      violations_count: session.violations_count,
      status: session.status,
      is_frozen: !!session.is_frozen || (session.status === 'FROZEN'),
      freeze_reason: session.freeze_reason || null,
      frozen_at: session.frozen_at,
      unfrozen_at: session.unfrozen_at,
      deduct_seconds: session.deduct_seconds || 0,
      elapsed_seconds: session.elapsed_seconds || 0,
      saved_at: session.last_heartbeat.toISOString(),
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/session/freeze — Freeze / pause candidate exam session
router.post('/freeze', async (req, res) => {
  try {
    const studentId = (req.body.student_id || '').trim().toUpperCase();
    const reason = req.body.reason || 'teacher_manual'; // 'teacher_manual' | 'inactivity'
    if (!studentId) return res.status(400).json({ success: false, message: 'student_id required.' });

    let session = await ActiveSession.findOne({ student_id: studentId });
    if (!session) return res.status(404).json({ success: false, message: 'Active session not found.' });

    session.status = 'FROZEN';
    session.is_frozen = true;
    session.freeze_reason = reason;
    session.frozen_at = new Date();
    session.unfrozen_at = null;
    session.deduct_seconds = 0;

    await session.save();
    return res.json({
      success: true,
      status: 'FROZEN',
      is_frozen: true,
      freeze_reason: reason,
      message: `Session frozen (${reason})`,
      session
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/session/unfreeze — Unfreeze candidate exam session (Teacher only)
router.post('/unfreeze', async (req, res) => {
  try {
    const studentId = (req.body.student_id || '').trim().toUpperCase();
    if (!studentId) return res.status(400).json({ success: false, message: 'student_id required.' });

    let session = await ActiveSession.findOne({ student_id: studentId });
    if (!session) return res.status(404).json({ success: false, message: 'Active session not found.' });

    const oldReason = session.freeze_reason || 'teacher_manual';
    let deductSeconds = 0;

    if ((oldReason === 'violation_limit' || oldReason === 'inactivity') && session.frozen_at) {
      // Penalty policy: Student committed 5 violations or was inactive.
      // Entire time spent frozen waiting for teacher unfreeze is counted and deducted from exam duration!
      const frozenMs = Date.now() - session.frozen_at.getTime();
      deductSeconds = Math.max(1, Math.round(frozenMs / 1000));
    } else {
      // Teacher manual freeze policy: Student remaining time is preserved with zero loss!
      deductSeconds = 0;
    }

    session.status = 'ACTIVE';
    session.is_frozen = false;
    session.unfrozen_at = new Date();
    session.deduct_seconds = deductSeconds;
    session.elapsed_seconds = (session.elapsed_seconds || 0) + deductSeconds;

    await session.save();
    return res.json({
      success: true,
      status: 'ACTIVE',
      is_frozen: false,
      message: `Session unfrozen (${oldReason})`,
      freeze_reason: oldReason,
      deduct_seconds: deductSeconds,
      session
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
