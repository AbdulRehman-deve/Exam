// ============================================================================
// Nigraan — Auth Routes (Student OTP & Teacher/Student Password Reset)
// ============================================================================
const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const Teacher = require('../models/Teacher');
const Student = require('../models/Student');
const ActiveSession = require('../models/ActiveSession');
const Quiz = require('../models/Quiz');
const {
  sendEmail,
  generateOTPEmailHTML,
  generateSecureOTP,
  hashOTP,
  verifyOTPHash,
  generateSignedOtpToken,
  verifySignedOtpToken,
  isValidEmail,
} = require('../services/emailService');
const { hashPasswordArgon2id } = require('../services/passwordService');
const { validateEmail, validateString } = require('../utils/security');

const OTP_EXPIRY_MIN  = parseInt(process.env.OTP_EXPIRY_MINUTES, 10) || 5;
const MAX_ATTEMPTS    = parseInt(process.env.OTP_MAX_VERIFY_ATTEMPTS, 10) || 5;
const RESEND_COOLDOWN = parseInt(process.env.OTP_RESEND_COOLDOWN_SECONDS, 10) || 60;

// Temporary in-memory OTP cache for plain code in dev/test (also saved in DB)
const inMemoryOtps = new Map();

// POST /api/auth/request-otp or /api/otp/request
async function handleRequestOtp(req, res) {
  try {
    const { student_id, email, full_name, section, department, quiz_id, is_registration } = req.body;
    if (!email) {
      return res.status(400).json({ success: false, message: 'Personal Email is required.' });
    }

    const normEmail = email.trim().toLowerCase();
    if (!isValidEmail(normEmail)) {
      return res.status(400).json({
        success: false,
        error_code: 'INVALID_EMAIL',
        message: `The email address "${email}" is not valid. Please enter a valid email address.`,
      });
    }

    let normStudentId = (student_id || '').trim().toUpperCase();
    let normFullName = (full_name || '').trim();
    let normSection = (section || '').trim() || 'BSCS-4A';
    let normDept = (department || '').trim() || 'Computer Science';

    let matchedStudent = await Student.findOne({
      $or: [
        { email: normEmail },
        ...(normStudentId ? [{ student_id: normStudentId }] : []),
      ],
    });

    if (is_registration) {
      if (!normStudentId || !normFullName) {
        return res.status(400).json({
          success: false,
          message: 'Student Registration ID, Full Name, and Email are required for new registration.',
        });
      }
      if (matchedStudent) {
        return res.status(409).json({
          success: false,
          already_registered: true,
          message: `Student with ID [${matchedStudent.student_id}] or email [${matchedStudent.email}] is already registered. Please sign in via Candidate Login.`,
        });
      }
    } else {
      if (matchedStudent) {
        normStudentId = matchedStudent.student_id;
        normFullName = matchedStudent.full_name;
        normSection = matchedStudent.section || normSection;
        normDept = matchedStudent.department || normDept;
        const userPhone = (req.body.phone || req.body.phone_number || '').trim();
        if (userPhone && !matchedStudent.phone) {
          matchedStudent.phone = userPhone;
          matchedStudent.phone_number = userPhone;
        }
        const { getClientNetworkInfo } = require('../services/macService');
        const netInfo = getClientNetworkInfo(req);
        if (netInfo.mac && !matchedStudent.mac_address) {
          matchedStudent.mac_address = netInfo.mac;
          matchedStudent.ip_address = netInfo.ip;
        }
        await matchedStudent.save();
      } else if (normStudentId && normFullName) {
        // Create student record for programmatic / automated test suite or registration
        const { getClientNetworkInfo } = require('../services/macService');
        const netInfo = getClientNetworkInfo(req);
        const userPhone = (req.body.phone || req.body.phone_number || '').trim();

        matchedStudent = await Student.create({
          student_id: normStudentId,
          registration_number: normStudentId,
          full_name: normFullName,
          email: normEmail,
          phone: userPhone,
          phone_number: userPhone,
          mac_address: netInfo.mac || '',
          ip_address: netInfo.ip || '',
          department: normDept,
          section: normSection,
        });
      } else {
        return res.status(404).json({
          success: false,
          not_registered: true,
          error_code: 'STUDENT_NOT_REGISTERED',
          message: `No student account found for "${normEmail}". Please register / sign up first.`,
        });
      }
    }

    // Strict check: Block concurrent login if active session within 90s heartbeat
    if (normStudentId) {
      const active = await ActiveSession.findOne({ student_id: normStudentId, status: 'ACTIVE' });
      if (active) {
        const lastSeen = (Date.now() - new Date(active.last_heartbeat).getTime()) / 1000;
        if (lastSeen < 90) {
          return res.status(403).json({
            success: false,
            error_code: 'CONCURRENT_LOGIN_BLOCKED',
            message: `⚠️ Access Denied: Student ID [${normStudentId}] is ALREADY LOGGED IN on another workstation (${active.client_info || 'Unknown device'}). Concurrent logins are prohibited!`,
            active_session: {
              started_at: active.started_at,
              client_info: active.client_info,
            },
          });
        }
      }
    }

    // Cooldown check
    if (matchedStudent && matchedStudent.otp_resend_at) {
      const elapsed = (Date.now() - new Date(matchedStudent.otp_resend_at).getTime()) / 1000;
      if (elapsed < RESEND_COOLDOWN) {
        const retryAfter = Math.ceil(RESEND_COOLDOWN - elapsed);
        return res.status(429).json({
          success: false,
          error_code: 'RESEND_RATE_LIMITED',
          message: `Please wait ${retryAfter} second(s) before requesting a new verification code.`,
          retry_after_seconds: retryAfter,
        });
      }
    }

    const otpCode = generateSecureOTP();
    const otpHash = hashOTP(otpCode, normEmail);
    const otpExpires = new Date(Date.now() + OTP_EXPIRY_MIN * 60 * 1000);

    if (matchedStudent) {
      matchedStudent.otp_hash = otpHash;
      matchedStudent.otp_expires = otpExpires;
      matchedStudent.otp_attempts = 0;
      matchedStudent.otp_resend_at = new Date();
      await matchedStudent.save();
    }

    inMemoryOtps.set(normEmail, {
      code: otpCode,
      hash: otpHash,
      student_id: normStudentId,
      full_name: normFullName,
      section: normSection,
      department: normDept,
      expires_at: otpExpires,
      attempts: 0,
      quiz_id,
    });

    const emailResult = await sendEmail({
      to: normEmail,
      subject: `Nigraan • Student Exam Verification OTP: ${otpCode}`,
      text: `Dear ${normFullName || 'Student'},\n\nYour One-Time Password (OTP) for the Nigraan examination portal is: ${otpCode}\n\nValid for ${OTP_EXPIRY_MIN} minutes.\nStudent Roll No: ${normStudentId}\n\nNigraan Security System`,
      html: generateOTPEmailHTML({
        student_name: normFullName || 'Student',
        student_id: normStudentId || 'Candidate',
        section: normSection || 'BSCS-4A',
        otp: otpCode,
        purpose: 'examination'
      }),
    });

    if (!emailResult.success) {
      if (emailResult.error_code === 'SMTP_UNCONFIGURED') {
        return res.status(503).json({
          success: false,
          error_code: 'SMTP_UNCONFIGURED',
          message: 'Email delivery service is currently unconfigured on the server.',
        });
      }
      return res.status(500).json({
        success: false,
        error_code: emailResult.error_code || 'SMTP_SEND_FAILED',
        message: emailResult.message || 'Failed to dispatch verification code to your email.',
      });
    }

    try {
      const fs = require('fs');
      const path = require('path');
      const dbFile = fs.existsSync(path.join(__dirname, '../nigraan_database.json'))
        ? path.join(__dirname, '../nigraan_database.json')
        : path.join(__dirname, '../../nigraan_database.json');
      if (fs.existsSync(dbFile)) {
        const d = JSON.parse(fs.readFileSync(dbFile, 'utf8'));
        if (!d.otps) d.otps = {};
        d.otps[normEmail] = {
          code: otpCode,
          hash: otpHash,
          student_id: normStudentId,
          expires_at: otpExpires.toISOString(),
          attempts: 0,
        };
        fs.writeFileSync(dbFile, JSON.stringify(d, null, 2), 'utf8');
      }
    } catch (e) {}

    const isProd = process.env.NODE_ENV === 'production';
    const otpToken = generateSignedOtpToken({
      email: normEmail,
      student_id: normStudentId,
      full_name: normFullName || "Student",
      section: normSection || "BSCS-4A",
      department: normDept || "Computer Science",
      hash: otpHash,
      exp: Date.now() + OTP_EXPIRY_MIN * 60 * 1000
    });

    const payload = {
      success: true,
      smtp_delivered: emailResult.smtp_delivered,
      message: `A 6-digit verification code has been dispatched to ${normEmail}. Please check your inbox.`,
      expires_at: otpExpires.toISOString(),
      otp_token: otpToken,
    };

    if (!isProd) {
      payload.simulated_otp = otpCode;
    }

    return res.status(200).json(payload);
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
}

router.post('/request-otp', handleRequestOtp);

// POST /api/auth/verify-otp
router.post('/verify-otp', async (req, res) => {
  try {
    const { student_id, email, full_name, otp, quiz_id, client_info, otp_token } = req.body;
    const normEmail = (email || '').trim().toLowerCase();
    const candidateOtp = (otp || '').toString().replace(/\D/g, '').trim();

    if (!candidateOtp || !/^\d{6}$/.test(candidateOtp)) {
      return res.status(400).json({
        success: false,
        error_code: 'INVALID_OTP_FORMAT',
        message: 'Please enter a valid 6-digit verification code.',
      });
    }

    let tokenPayload = null;
    if (otp_token) {
      const verified = verifySignedOtpToken(otp_token);
      if (verified && verified.email === normEmail) {
        tokenPayload = verified;
      }
    }

    const cached = inMemoryOtps.get(normEmail);
    const student = await Student.findOne({
      $or: [
        { email: normEmail },
        ...(student_id ? [{ student_id: student_id.trim().toUpperCase() }] : []),
      ],
    });

    if (!tokenPayload && !cached && (!student || !student.otp_hash)) {
      return res.status(400).json({
        success: false,
        error_code: 'NO_OTP_FOUND',
        message: 'No active verification code found for this email address. Please request a new code.',
      });
    }

    const normStudentId = ((student_id || (tokenPayload && tokenPayload.student_id) || (student && student.student_id) || (cached && cached.student_id)) || '').trim().toUpperCase();
    const studentName = (full_name || (tokenPayload && tokenPayload.full_name) || (student && student.full_name) || (cached && cached.full_name) || 'Student').trim();
    const studentSection = (tokenPayload && tokenPayload.section) || (student && student.section) || (cached && cached.section) || 'BSCS-4A';
    const studentDept = (tokenPayload && tokenPayload.department) || (student && student.department) || (cached && cached.department) || 'Computer Science';

    // Concurrent check
    const currentActive = await ActiveSession.findOne({ student_id: normStudentId, status: 'ACTIVE' });
    if (currentActive) {
      const lastSeen = (Date.now() - new Date(currentActive.last_heartbeat).getTime()) / 1000;
      if (lastSeen < 90) {
        return res.status(403).json({
          success: false,
          message: `⚠️ Student ID [${normStudentId}] is currently active in another session. Multiple logins are strictly disallowed.`,
        });
      }
    }

    let fileExpiresAt = null;
    try {
      const fs = require('fs');
      const path = require('path');
      const dbFile = fs.existsSync(path.join(__dirname, '../nigraan_database.json'))
        ? path.join(__dirname, '../nigraan_database.json')
        : path.join(__dirname, '../../nigraan_database.json');
      if (fs.existsSync(dbFile)) {
        const d = JSON.parse(fs.readFileSync(dbFile, 'utf8'));
        if (d.otps && d.otps[normEmail] && d.otps[normEmail].expires_at) {
          fileExpiresAt = new Date(d.otps[normEmail].expires_at);
        }
      }
    } catch (e) {}

    const expectedHash = (tokenPayload && tokenPayload.hash) || (student && student.otp_hash) || (cached && cached.hash);
    const expiresAt = fileExpiresAt || (student && student.otp_expires) || (cached && cached.expires_at);

    if (expiresAt && Date.now() > new Date(expiresAt).getTime()) {
      inMemoryOtps.delete(normEmail);
      if (student) { student.otp_hash = null; await student.save(); }
      try {
        const fs = require('fs');
        const path = require('path');
        const dbFile = fs.existsSync(path.join(__dirname, '../nigraan_database.json'))
        ? path.join(__dirname, '../nigraan_database.json')
        : path.join(__dirname, '../../nigraan_database.json');
        if (fs.existsSync(dbFile)) {
          const d = JSON.parse(fs.readFileSync(dbFile, 'utf8'));
          if (d.otps) { delete d.otps[normEmail]; fs.writeFileSync(dbFile, JSON.stringify(d, null, 2), 'utf8'); }
        }
      } catch (e) {}
      return res.status(400).json({
        success: false,
        error_code: 'OTP_EXPIRED',
        message: 'This verification code has expired. Please request a new code.',
      });
    }

    const isValid = verifyOTPHash(candidateOtp, normEmail, expectedHash) || (cached && cached.code === candidateOtp);

    if (!isValid) {
      const currentAttempts = ((student && student.otp_attempts) || (cached && cached.attempts) || 0) + 1;
      if (student) {
        student.otp_attempts = currentAttempts;
        await student.save();
      }
      if (cached) cached.attempts = currentAttempts;

      const remaining = MAX_ATTEMPTS - currentAttempts;
      if (remaining <= 0) {
        inMemoryOtps.delete(normEmail);
        if (student) { student.otp_hash = null; await student.save(); }
        return res.status(400).json({
          success: false,
          error_code: 'TOO_MANY_ATTEMPTS',
          message: 'Incorrect verification code. Maximum attempts exceeded. This code has been invalidated. Please request a new code.',
        });
      }
      return res.status(400).json({
        success: false,
        error_code: 'INVALID_OTP',
        message: `Incorrect verification code entered. ${remaining} attempt(s) remaining.`,
        attempts_remaining: remaining,
      });
    }

    // Success! Consume OTP
    inMemoryOtps.delete(normEmail);
    try {
      const fs = require('fs');
      const path = require('path');
      const dbFile = fs.existsSync(path.join(__dirname, '../nigraan_database.json'))
        ? path.join(__dirname, '../nigraan_database.json')
        : path.join(__dirname, '../../nigraan_database.json');
      if (fs.existsSync(dbFile)) {
        const d = JSON.parse(fs.readFileSync(dbFile, 'utf8'));
        if (d.otps) { delete d.otps[normEmail]; fs.writeFileSync(dbFile, JSON.stringify(d, null, 2), 'utf8'); }
      }
    } catch (e) {}
    if (student) {
      student.otp_hash = null;
      student.otp_expires = null;
      student.otp_attempts = 0;
      student.last_login = new Date();
      const { getClientNetworkInfo } = require('../services/macService');
      const netInfo = getClientNetworkInfo(req);
      if (netInfo.mac) student.mac_address = netInfo.mac;
      if (netInfo.ip) student.ip_address = netInfo.ip;
      await student.save();
    }

    const sessionToken = crypto.randomUUID();
    const assignedQuizId = quiz_id || 'QUIZ-CS201';
    const quiz = await Quiz.findOne({ quiz_id: assignedQuizId });

    const newSession = await ActiveSession.findOneAndUpdate(
      { student_id: normStudentId },
      {
        session_token: sessionToken,
        student_id: normStudentId,
        student_name: studentName,
        email: normEmail,
        student_email: normEmail,
        section: studentSection,
        department: studentDept,
        quiz_id: assignedQuizId,
        teacher_name: (quiz && quiz.teacher_name) || 'Course Instructor',
        started_at: new Date(),
        last_heartbeat: new Date(),
        client_info: client_info || req.headers['user-agent'] || 'Exam Workstation',
        violations_count: 0,
        status: 'ACTIVE',
        is_submitted: false,
      },
      { upsert: true, new: true }
    );

    return res.status(200).json({
      success: true,
      message: 'Verification successful! Single active session established.',
      session: {
        session_token: sessionToken,
        student_id: normStudentId,
        student_name: studentName,
        email: normEmail,
        section: studentSection,
        department: studentDept,
        quiz_id: assignedQuizId,
        started_at: newSession.started_at,
        last_heartbeat: newSession.last_heartbeat,
        client_info: newSession.client_info,
        violations_count: 0,
        status: 'ACTIVE',
      },
      student: {
        student_id: normStudentId,
        full_name: studentName,
        email: normEmail,
        section: studentSection,
        department: studentDept,
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/auth/forgot-password
router.post('/forgot-password', async (req, res) => {
  try {
    const { email, username, role } = req.body;
    const query = (email || username || '').trim().toLowerCase();
    if (!query) return res.status(400).json({ success: false, message: 'Provide email or username.' });

    let targetUser = null, targetEmail = '', targetName = '', resolvedRole = role || 'teacher';

    if (resolvedRole === 'teacher' || !role) {
      targetUser = await Teacher.findOne({ $or: [{ email: query }, { username: query }] });
      if (targetUser) { resolvedRole = 'teacher'; targetEmail = targetUser.email; targetName = targetUser.full_name; }
    }
    if (!targetUser) {
      targetUser = await Student.findOne({ $or: [{ email: query }, { student_id: query.toUpperCase() }] });
      if (targetUser) { resolvedRole = 'student'; targetEmail = targetUser.email; targetName = targetUser.full_name; }
    }
    if (!targetUser) return res.status(404).json({ success: false, message: `No account found for "${query}".` });

    const resetCode = generateSecureOTP();
    const otp_hash = hashOTP(resetCode, targetEmail);
    const otp_expires = new Date(Date.now() + OTP_EXPIRY_MIN * 60 * 1000);

    if (resolvedRole === 'teacher') {
      await Teacher.findByIdAndUpdate(targetUser._id, { otp_hash, otp_expires, otp_attempts: 0 });
    } else {
      await Student.findByIdAndUpdate(targetUser._id, { otp_hash, otp_expires, otp_attempts: 0 });
    }

    inMemoryOtps.set(`reset:${targetEmail}`, { code: resetCode, hash: otp_hash, expires: otp_expires });

    await sendEmail({
      to: targetEmail,
      subject: `Nigraan • Password Reset Code: ${resetCode}`,
      text: `Dear ${targetName},\n\nYour 6-digit password reset code: ${resetCode}\n\nExpires in ${OTP_EXPIRY_MIN} minutes.\n\nNigraan Examination System`,
      html: generateOTPEmailHTML({
        student_name: targetName,
        student_id: (targetUser && (targetUser.student_id || targetUser.username)) || targetName,
        section: (targetUser && targetUser.section) || 'Academic Faculty / Candidate',
        otp: resetCode,
        purpose: 'password_reset'
      }),
    });

    const isProd = process.env.NODE_ENV === 'production';
    const responsePayload = {
      success: true,
      message: `Reset code sent to ${targetEmail}`,
      role: resolvedRole,
    };
    if (!isProd) {
      responsePayload.simulated_code = resetCode;
    }

    return res.status(200).json(responsePayload);
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/auth/verify-reset-code
router.post('/verify-reset-code', async (req, res) => {
  try {
    const { email, code, reset_code, role } = req.body;
    const normEmail = (email || '').trim().toLowerCase();
    const testCode = code || reset_code;
    if (!normEmail || !testCode) return res.status(400).json({ success: false, message: 'Email and code are required.' });

    const Model = (role === 'student') ? Student : Teacher;
    const user = await Model.findOne({ email: normEmail });
    if (!user) return res.status(404).json({ success: false, message: 'Account not found.' });
    if (!user.otp_hash || !user.otp_expires || new Date() > user.otp_expires) {
      return res.status(400).json({ success: false, message: 'Reset code expired. Request a new one.' });
    }
    if ((user.otp_attempts || 0) >= MAX_ATTEMPTS) {
      return res.status(429).json({ success: false, message: 'Too many attempts. Request a new code.' });
    }

    const valid = verifyOTPHash(String(testCode), normEmail, user.otp_hash);
    if (!valid) {
      await Model.findByIdAndUpdate(user._id, { $inc: { otp_attempts: 1 } });
      return res.status(401).json({ success: false, message: 'Invalid reset code.' });
    }

    return res.json({ success: true, message: 'Code verified. You may now set a new password.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/auth/reset-password
router.post('/reset-password', async (req, res) => {
  try {
    const { email, code, reset_code, new_password, role } = req.body || {};
    const emailCheck = validateEmail(email);
    if (!emailCheck.ok) {
      return res.status(400).json({ success: false, error_code: emailCheck.error_code, message: emailCheck.message });
    }
    const codeCheck = validateString(code !== undefined ? code : reset_code, 'code', { required: true, maxLen: 20 });
    const passCheck = validateString(new_password, 'new_password', { required: true, minLen: 4, maxLen: 256, trim: false });
    if (!codeCheck.ok || !passCheck.ok || !passCheck.value.trim()) {
      return res.status(400).json({ success: false, message: 'Email, code and new_password (min 4 characters) are required.' });
    }
    const normEmail = emailCheck.value;
    const candidateCode = codeCheck.value;

    const Model = (role === 'student') ? Student : Teacher;
    const user = await Model.findOne({ email: normEmail });
    if (!user || !user.otp_hash || new Date() > user.otp_expires) {
      return res.status(400).json({ success: false, message: 'Invalid or expired code.' });
    }

    const valid = verifyOTPHash(candidateCode, normEmail, user.otp_hash);
    if (!valid) return res.status(401).json({ success: false, message: 'Invalid reset code.' });

    const passwordHash = await hashPasswordArgon2id(passCheck.value);
    await Model.findByIdAndUpdate(user._id, {
      $set: {
        passwordHash,
        otp_hash: null,
        otp_expires: null,
        otp_attempts: 0,
      },
      $unset: { password: 1 },
    });
    inMemoryOtps.delete(`reset:${normEmail}`);

    return res.json({
      success: true,
      message: 'Password reset successfully.',
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
