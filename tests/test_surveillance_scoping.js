const http = require('http');
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const PORT = 3001;
const BASE_URL = `http://localhost:${PORT}`;

// Helper for HTTP requests
function request(method, pathUrl, data = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(pathUrl, BASE_URL);
    const reqHeaders = { 'Content-Type': 'application/json', ...headers };
    const req = http.request(url, { method, headers: reqHeaders }, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          const parsed = body ? JSON.parse(body) : {};
          resolve({ status: res.statusCode, headers: res.headers, data: parsed });
        } catch (e) {
          resolve({ status: res.statusCode, headers: res.headers, text: body });
        }
      });
    });
    req.on('error', reject);
    if (data) {
      req.write(typeof data === 'string' ? data : JSON.stringify(data));
    }
    req.end();
  });
}

// Emulate teacher_portal.html isSessionOwnedByTeacher logic
function isSessionOwnedByTeacher(sess, teacher, allQuizzes = []) {
  if (!sess) return false;
  const hasExamActive = !!(
    sess.in_exam ||
    sess.exam_status === 'IN_PROGRESS' ||
    (sess.quiz_id && sess.access_code) ||
    (sess.draft_answers && Object.keys(sess.draft_answers).length > 0) ||
    sess.draft_dev_cpp
  );
  if (!hasExamActive) return false;

  const u = (teacher.username || '').toLowerCase();
  const r = (teacher.role || '').toLowerCase();
  if (u === 'admin' || r.includes('admin')) return true;

  const tUser = (teacher.username || '').trim().toLowerCase();
  const tEmail = (teacher.email || '').trim().toLowerCase();
  const tName = (teacher.name || teacher.full_name || '').trim().toLowerCase();

  const sUser = (sess.teacher_username || '').trim().toLowerCase();
  const sEmail = (sess.teacher_email || '').trim().toLowerCase();
  const sName = (sess.teacher_name || '').trim().toLowerCase();

  if (tUser && sUser && tUser === sUser) return true;
  if (tEmail && sEmail && tEmail === sEmail) return true;
  if (tName && sName && tName === sName && sName !== 'courseinstructor' && sName !== 'facultyinstructor') return true;

  // Match against teacher quizzes
  const teacherQuizzes = allQuizzes.filter(q => {
    const qu = (q.teacher_username || q.instructor_username || q.author_username || '').trim().toLowerCase();
    const qe = (q.teacher_email || '').trim().toLowerCase();
    return (tUser && qu && tUser === qu) || (tEmail && qe && tEmail === qe);
  });

  if (sess.quiz_id && teacherQuizzes.some(q => String(q.id).trim() === String(sess.quiz_id).trim())) {
    return true;
  }
  if (sess.access_code) {
    const normCode = String(sess.access_code).trim().toUpperCase();
    if (teacherQuizzes.some(q => q.access_code && String(q.access_code).trim().toUpperCase() === normCode)) {
      return true;
    }
  }

  return false;
}

function getTeacherActiveSessions(activeSessions, teacher, allQuizzes = []) {
  const filtered = {};
  Object.keys(activeSessions || {}).forEach(k => {
    const sess = activeSessions[k];
    if (isSessionOwnedByTeacher(sess, teacher, allQuizzes)) {
      filtered[k] = sess;
    }
  });
  return filtered;
}

async function runTests() {
  console.log('--- STARTING EXAM ACCESS CODE SURVEILLANCE SCOPING TESTS ---');

  // Load and start server on test port
  process.env.PORT = PORT;
  const { server } = require('../backend/server.js');
  await new Promise(r => server.listen(PORT, r));

  try {
    // 1. Setup Test Teachers and Quizzes in database
    const dbPath = path.join(__dirname, '../backend/nigraan_database.json');
    const db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));

    const teacherA = {
      id: 'TCH-TEST-A',
      username: 'teacher_alpha',
      full_name: 'Professor Alpha',
      email: 'alpha@university.edu.pk',
      role: 'teacher'
    };

    const teacherB = {
      id: 'TCH-TEST-B',
      username: 'teacher_beta',
      full_name: 'Professor Beta',
      email: 'beta@university.edu.pk',
      role: 'teacher'
    };

    const quizA = {
      id: 'QUIZ-ALPHA-101',
      title: 'Operating Systems Midterm',
      course_code: 'CS-301',
      access_code: 'ALPHA888',
      teacher_username: 'teacher_alpha',
      teacher_email: 'alpha@university.edu.pk',
      teacher_name: 'Professor Alpha',
      duration_minutes: 60,
      questions: [{ id: 1, text: 'Q1', type: 'subjective', marks: 10 }]
    };

    const quizB = {
      id: 'QUIZ-BETA-202',
      title: 'Database Systems Midterm',
      course_code: 'CS-401',
      access_code: 'BETA999',
      teacher_username: 'teacher_beta',
      teacher_email: 'beta@university.edu.pk',
      teacher_name: 'Professor Beta',
      duration_minutes: 60,
      questions: [{ id: 1, text: 'Q1', type: 'subjective', marks: 10 }]
    };

    if (!db.teachers) db.teachers = [];
    if (!db.teachers.some(t => t.username === teacherA.username)) db.teachers.push(teacherA);
    if (!db.teachers.some(t => t.username === teacherB.username)) db.teachers.push(teacherB);

    if (!db.quizzes) db.quizzes = [];
    db.quizzes = db.quizzes.filter(q => q.id !== quizA.id && q.id !== quizB.id);
    db.quizzes.push(quizA, quizB);

    if (!db.active_sessions) db.active_sessions = {};

    fs.writeFileSync(dbPath, JSON.stringify(db, null, 2), 'utf8');

    // 2. Test Student 1 enters Exam A with Access Code ALPHA888
    console.log('Testing: Student 1 unlocks Exam A with Teacher Alpha Access Code...');
    const unlockResA = await request('POST', '/api/quiz/unlock', {
      access_code: 'ALPHA888',
      student_id: 'SP22-BCS-001'
    });
    assert.strictEqual(unlockResA.status, 200, 'Exam A should unlock successfully');
    assert.strictEqual(unlockResA.data.success, true);
    assert.strictEqual(unlockResA.data.quiz.access_code, 'ALPHA888');

    // 3. Test Student 2 enters Exam B with Access Code BETA999
    console.log('Testing: Student 2 unlocks Exam B with Teacher Beta Access Code...');
    const unlockResB = await request('POST', '/api/quiz/unlock', {
      access_code: 'BETA999',
      student_id: 'SP22-BCS-002'
    });
    assert.strictEqual(unlockResB.status, 200, 'Exam B should unlock successfully');
    assert.strictEqual(unlockResB.data.success, true);

    // 4. Test Student 3 is merely logged in (not in any exam)
    console.log('Testing: Student 3 sends heartbeat while merely logged in (not in exam)...');
    const hbRes3 = await request('POST', '/api/session/heartbeat', {
      student_id: 'SP22-BCS-003',
      session_token: 'sess-std-3',
      student_name: 'Idle Student Three',
      email: 'idle@uni.edu.pk',
      exam_status: 'ONLINE',
      in_exam: false,
      quiz_id: null
    });
    assert.strictEqual(hbRes3.status, 200);

    // 5. Query Dashboard Data
    console.log('Testing: Fetching /api/teacher/dashboard-data...');
    const dashRes = await request('GET', '/api/teacher/dashboard-data');
    assert.strictEqual(dashRes.status, 200);
    const activeSessions = dashRes.data.active_sessions || {};
    const allQuizzes = dashRes.data.quizzes || [];

    // Verify session metadata is properly bound
    assert.ok(activeSessions['SP22-BCS-001'], 'Student 1 session exists');
    assert.strictEqual(activeSessions['SP22-BCS-001'].access_code, 'ALPHA888');
    assert.strictEqual(activeSessions['SP22-BCS-001'].teacher_username, 'teacher_alpha');
    assert.strictEqual(activeSessions['SP22-BCS-001'].in_exam, true);

    assert.ok(activeSessions['SP22-BCS-002'], 'Student 2 session exists');
    assert.strictEqual(activeSessions['SP22-BCS-002'].access_code, 'BETA999');
    assert.strictEqual(activeSessions['SP22-BCS-002'].teacher_username, 'teacher_beta');
    assert.strictEqual(activeSessions['SP22-BCS-002'].in_exam, true);

    assert.ok(activeSessions['SP22-BCS-003'], 'Student 3 session exists');
    assert.strictEqual(activeSessions['SP22-BCS-003'].in_exam, false);
    assert.strictEqual(activeSessions['SP22-BCS-003'].exam_status, 'ONLINE');

    // 6. Validate Scoping for Teacher Alpha
    console.log('Testing: Surveillance scoping for Teacher Alpha...');
    const teacherAActive = getTeacherActiveSessions(activeSessions, teacherA, allQuizzes);
    const keysA = Object.keys(teacherAActive);
    assert.strictEqual(keysA.length, 1, 'Teacher Alpha must see exactly 1 active student');
    assert.strictEqual(keysA[0], 'SP22-BCS-001', 'Teacher Alpha must see Student 1');
    assert.ok(!teacherAActive['SP22-BCS-002'], 'Teacher Alpha must NOT see Student 2 (Teacher Beta exam)');
    assert.ok(!teacherAActive['SP22-BCS-003'], 'Teacher Alpha must NOT see Student 3 (merely online)');

    // 7. Validate Scoping for Teacher Beta
    console.log('Testing: Surveillance scoping for Teacher Beta...');
    const teacherBActive = getTeacherActiveSessions(activeSessions, teacherB, allQuizzes);
    const keysB = Object.keys(teacherBActive);
    assert.strictEqual(keysB.length, 1, 'Teacher Beta must see exactly 1 active student');
    assert.strictEqual(keysB[0], 'SP22-BCS-002', 'Teacher Beta must see Student 2');
    assert.ok(!teacherBActive['SP22-BCS-001'], 'Teacher Beta must NOT see Student 1 (Teacher Alpha exam)');
    assert.ok(!teacherBActive['SP22-BCS-003'], 'Teacher Beta must NOT see Student 3 (merely online)');

    // 8. Test Student Logout endpoint
    console.log('Testing: Student 3 explicit logout...');
    const logoutRes = await request('POST', '/api/student/logout', { student_id: 'SP22-BCS-003' });
    assert.strictEqual(logoutRes.status, 200);
    assert.strictEqual(logoutRes.data.success, true);

    const postLogoutDash = await request('GET', '/api/teacher/dashboard-data');
    assert.ok(!postLogoutDash.data.active_sessions['SP22-BCS-003'], 'Student 3 session must be removed on logout');

    // 9. Clean up test sessions
    await request('POST', '/api/teacher/release-all-sessions', {
      student_ids: ['SP22-BCS-001', 'SP22-BCS-002']
    });

    console.log('✅ ALL SURVEILLANCE SCOPING TESTS PASSED PERFECTLY!');
    process.exit(0);
  } catch (err) {
    console.error('❌ Test failed:', err);
    process.exit(1);
  }
}

runTests();
