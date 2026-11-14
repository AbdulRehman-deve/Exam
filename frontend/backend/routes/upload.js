// ============================================================================
// Nigraan — Upload Routes (Dedicated Backend Storage for Profiles & Documents)
// ============================================================================
const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const storageService = require('../services/storageService');
const Student = require('../models/Student');
const Teacher = require('../models/Teacher');

// Helper to sync JSON database dual-layer if file exists
function syncJsonDatabase(userType, userId, avatarUrl) {
  try {
    const dbPath = fs.existsSync(path.join(__dirname, '..', 'nigraan_database.json'))
      ? path.join(__dirname, '..', 'nigraan_database.json')
      : path.join(__dirname, '..', '..', 'nigraan_database.json');
    if (!fs.existsSync(dbPath)) return;
    const raw = fs.readFileSync(dbPath, 'utf8');
    const data = JSON.parse(raw);

    if (userType === 'student' && Array.isArray(data.students)) {
      const idx = data.students.findIndex(s =>
        (s.student_id && s.student_id.toUpperCase() === userId.toUpperCase()) ||
        (s.id && String(s.id).toUpperCase() === userId.toUpperCase())
      );
      if (idx !== -1) {
        data.students[idx].avatar = avatarUrl;
        data.students[idx].profile_picture = avatarUrl;
        fs.writeFileSync(dbPath, JSON.stringify(data, null, 2), 'utf8');
      }
    } else if (userType === 'teacher' && Array.isArray(data.teachers)) {
      const idx = data.teachers.findIndex(t =>
        (t.username && t.username.toLowerCase() === userId.toLowerCase()) ||
        (t.teacher_id && t.teacher_id === userId)
      );
      if (idx !== -1) {
        data.teachers[idx].profile_picture = avatarUrl;
        data.teachers[idx].avatar_url = avatarUrl;
        fs.writeFileSync(dbPath, JSON.stringify(data, null, 2), 'utf8');
      }
    }
  } catch (e) {
    console.warn('JSON DB avatar sync warning:', e.message);
  }
}

// ── POST /api/upload/profile-picture ──────────────────────────────────────────
router.post('/profile-picture', async (req, res) => {
  try {
    const { user_type, user_id, image, roll_number, username } = req.body || {};
    const rawUserType = (user_type || (roll_number ? 'student' : (username ? 'teacher' : 'student'))).toLowerCase();
    const isStudent = rawUserType === 'student';
    const targetUserId = (user_id || (isStudent ? roll_number : username) || '').trim();

    if (!targetUserId) {
      return res.status(400).json({
        success: false,
        message: isStudent ? 'Student Roll Number / ID is required.' : 'Teacher Username / ID is required.'
      });
    }

    if (!image || typeof image !== 'string' || !image.startsWith('data:image/')) {
      return res.status(400).json({
        success: false,
        message: 'Valid image base64 data URL is required (e.g. data:image/jpeg;base64,...).'
      });
    }

    // 1. Save directly to organized backend storage folder
    const result = await storageService.saveProfilePicture({
      userType: isStudent ? 'student' : 'teacher',
      userId: targetUserId,
      dataOrBuffer: image
    });

    const savedUrl = result.relativeUrl;

    // 2. Persist cleanly in MongoDB
    if (isStudent) {
      const normStudentId = targetUserId.toUpperCase();
      await Student.updateOne(
        { student_id: normStudentId },
        {
          $set: { avatar: savedUrl, profile_picture: savedUrl },
          $setOnInsert: {
            full_name: 'Student',
            email: `${normStudentId.toLowerCase()}@university.edu.pk`,
            department: 'Computer Science',
            section: 'BSCS-4A'
          }
        },
        { upsert: true }
      );
      syncJsonDatabase('student', normStudentId, savedUrl);
    } else {
      const normUsername = targetUserId.toLowerCase();
      await Teacher.updateOne(
        { $or: [{ username: normUsername }, { teacher_id: targetUserId }] },
        {
          $set: { profile_picture: savedUrl, avatar_url: savedUrl },
          $setOnInsert: {
            username: normUsername,
            full_name: 'Faculty Instructor',
            email: `${normUsername}@university.edu.pk`,
            password: 'pass',
            department: 'Computer Science'
          }
        },
        { upsert: true }
      );
      syncJsonDatabase('teacher', normUsername, savedUrl);
    }

    return res.json({
      success: true,
      message: `${isStudent ? 'Student' : 'Faculty'} profile photo uploaded and saved successfully to backend storage.`,
      url: savedUrl,
      filename: result.filename,
      user_type: isStudent ? 'student' : 'teacher',
      user_id: targetUserId
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── DELETE /api/upload/profile-picture ────────────────────────────────────────
router.delete('/profile-picture', async (req, res) => {
  try {
    const { user_type, user_id } = req.body || req.query || {};
    const rawUserType = (user_type || 'student').toLowerCase();
    const isStudent = rawUserType === 'student';
    const targetUserId = (user_id || '').trim();

    if (!targetUserId) {
      return res.status(400).json({ success: false, message: 'User ID is required.' });
    }

    // 1. Remove file from backend storage
    await storageService.removeProfilePicture({
      userType: isStudent ? 'student' : 'teacher',
      userId: targetUserId
    });

    // 2. Clear fields in MongoDB
    if (isStudent) {
      const normStudentId = targetUserId.toUpperCase();
      await Student.updateOne(
        { student_id: normStudentId },
        { $set: { avatar: '', profile_picture: '' } }
      );
      syncJsonDatabase('student', normStudentId, '');
    } else {
      const normUsername = targetUserId.toLowerCase();
      await Teacher.updateOne(
        { $or: [{ username: normUsername }, { teacher_id: targetUserId }] },
        { $set: { profile_picture: '', avatar_url: '' } }
      );
      syncJsonDatabase('teacher', normUsername, '');
    }

    return res.json({
      success: true,
      message: 'Profile picture removed successfully from backend storage and database.'
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/upload/profile-picture ───────────────────────────────────────────
router.get('/profile-picture', async (req, res) => {
  try {
    const { user_type, user_id } = req.query || {};
    const rawUserType = (user_type || 'student').toLowerCase();
    const targetUserId = (user_id || '').trim();

    if (!targetUserId) {
      return res.status(400).json({ success: false, message: 'User ID is required.' });
    }

    const url = storageService.getProfilePictureUrl({
      userType: rawUserType,
      userId: targetUserId
    });

    return res.json({
      success: true,
      exists: !!url,
      url: url || ''
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
module.exports.syncJsonDatabase = syncJsonDatabase;
