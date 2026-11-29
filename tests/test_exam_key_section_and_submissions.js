const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');

console.log('================================================================');
console.log('🧪 TESTING SECTION-GATED EXAM KEY, NO AUTO-ENROLL, & SUBMISSIONS');
console.log('================================================================');

const PORT = 3099;
const DB_PATH = path.join(__dirname, '..', 'backend', 'nigraan_database.json');
const FRONTEND_DB_PATH = path.join(__dirname, '..', 'frontend', 'backend', 'nigraan_database.json');

function request(method, reqPath, body) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request({
      hostname: '127.0.0.1',
      port: PORT,
      path: reqPath,
      method,
      headers: {
        ...(payload ? {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload)
        } : {})
      }
    }, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, json: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, raw: data });
        }
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

(async () => {
  const backupMain = fs.existsSync(DB_PATH) ? fs.readFileSync(DB_PATH, 'utf8') : null;
  const backupFrontend = fs.existsSync(FRONTEND_DB_PATH) ? fs.readFileSync(FRONTEND_DB_PATH, 'utf8') : null;

  const { app } = require('../backend/server');
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
  console.log(`✓ Isolated test server listening on port ${PORT}`);

  try {
    const uid = Date.now();
    const sectionBSDA = `BSDA-1A`;
    const sectionBSCS = `BSCS-4A`;

    const teacherEmail = `prof.sec.${uid}@univ.edu`;
    const stdBSCS = `STD-CS-${String(uid).slice(-4)}`;
    const stdBSDA = `STD-DA-${String(uid).slice(-4)}`;
    const stdNoSec = `STD-NOSEC-${String(uid).slice(-4)}`;

    // 1. Register Teacher
    console.log('\n[TEST 1] Registering Teacher & creating Quiz for BSDA-1A...');
    await request('POST', '/api/teacher/register', {
      full_name: 'Dr. Section Lead',
      email: teacherEmail,
      password: 'Password123!',
      department: 'Data Science'
    });

    const quizRes = await request('POST', '/api/quiz/save', {
      title: 'Quiz 1',
      course_code: 'DAC-1001L',
      class_section: sectionBSDA,
      duration_minutes: 24,
      total_marks: 5,
      teacher_name: 'Dr. Section Lead',
      teacher_email: teacherEmail,
      questions: [
        { id: 1, type: 'mcq', prompt: 'What is Big Data?', options: ['Large volume', 'Small file', 'Single bit'], answer: 'Large volume', marks: 5 }
      ]
    });
    assert.strictEqual(quizRes.status, 200);
    const accessCode = quizRes.json.quiz.access_code;
    const quizId = quizRes.json.quiz.id;
    assert(accessCode && quizId, 'Quiz created with access_code');
    console.log(`✓ Created Quiz 1 for ${sectionBSDA} with Access Code: ${accessCode}`);

    // Register students
    await request('POST', '/api/student/register', {
      student_id: stdBSCS,
      full_name: 'Ali CS Student',
      email: `ali.cs.${uid}@univ.edu`,
      password: 'Password1!',
      section: sectionBSCS
    });

    await request('POST', '/api/student/register', {
      student_id: stdBSDA,
      full_name: 'Fatima DA Student',
      email: `fatima.da.${uid}@univ.edu`,
      password: 'Password1!',
      section: sectionBSDA
    });

    // 2. BSCS student attempts to access BSDA quiz -> Must be REJECTED (403)
    console.log('\n[TEST 2] Verifying Section Mismatch rejection...');
    const rejectRes = await request('POST', '/api/quiz/verify-access-code', {
      access_code: accessCode,
      student_id: stdBSCS,
      student_name: 'Ali CS Student',
      student_section: sectionBSCS
    });
    assert.strictEqual(rejectRes.status, 403, 'BSCS student must receive 403 HTTP status');
    assert.strictEqual(rejectRes.json.error_code, 'SECTION_MISMATCH', 'Error code must be SECTION_MISMATCH');
    assert(rejectRes.json.message.includes('BSDA-1A'), 'Error message must mention the required quiz section BSDA-1A');
    assert(rejectRes.json.message.includes('BSCS-4A'), 'Error message must mention the student registered section BSCS-4A');
    console.log(`✅ PASSED: BSCS-4A student rejected with message: "${rejectRes.json.message}"`);

    // 3. Student with missing section -> Must be REJECTED (403 SECTION_REQUIRED)
    console.log('\n[TEST 3] Verifying Missing Section rejection...');
    const noSecRes = await request('POST', '/api/quiz/verify-access-code', {
      access_code: accessCode,
      student_id: stdNoSec,
      student_name: 'No Section Student',
      student_section: ''
    });
    assert.strictEqual(noSecRes.status, 403);
    assert.strictEqual(noSecRes.json.error_code, 'SECTION_REQUIRED');
    console.log(`✅ PASSED: Student without section rejected with SECTION_REQUIRED`);

    // 4. BSDA student accesses BSDA quiz -> Must SUCCEED (200)
    console.log('\n[TEST 4] Verifying Matching Section access...');
    const allowRes = await request('POST', '/api/quiz/verify-access-code', {
      access_code: accessCode,
      student_id: stdBSDA,
      student_name: 'Fatima DA Student',
      student_email: `fatima.da.${uid}@univ.edu`,
      student_section: sectionBSDA
    });
    assert.strictEqual(allowRes.status, 200, 'BSDA student must receive 200 OK');
    assert.strictEqual(allowRes.json.success, true);
    console.log(`✅ PASSED: BSDA-1A student successfully unlocked Quiz 1`);

    // 5. Verify NO Auto-Enrollment into Enrolled Students Roster
    console.log('\n[TEST 5] Verifying NO auto-enrollment in Enrolled Students list...');
    const rosterRes = await request('GET', `/api/lab-classes/students?class_name=${encodeURIComponent(sectionBSDA)}`);
    assert.strictEqual(rosterRes.status, 200);
    const enrolledIds = rosterRes.json.students.map(s => s.student_id);
    assert(!enrolledIds.includes(stdBSDA), 'Student MUST NOT be auto-enrolled in class roster via access key');
    console.log(`✅ PASSED: Student ${stdBSDA} is NOT in Enrolled Students roster after entering exam key`);

    // 6. Teacher manually enrolls student into BSDA-1A
    console.log('\n[TEST 6] Teacher manually enrolls student into BSDA-1A...');
    const manualEnroll = await request('POST', '/api/lab-classes/students/enroll', {
      student_id: stdBSDA,
      full_name: 'Fatima DA Student',
      email: `fatima.da.${uid}@univ.edu`,
      section: sectionBSDA,
      session: 'Fall'
    });
    assert.strictEqual(manualEnroll.status, 200);
    const rosterAfterManual = await request('GET', `/api/lab-classes/students?class_name=${encodeURIComponent(sectionBSDA)}`);
    const afterIds = rosterAfterManual.json.students.map(s => s.student_id);
    assert(afterIds.includes(stdBSDA), 'Manually enrolled student is now in roster');
    console.log(`✅ PASSED: Only manual teacher enrollment adds student to class roster`);

    // 7. Student submits exam -> Verify Submission Recording & Section Binding
    console.log('\n[TEST 7] Student submits exam and verification of submission record...');
    const submitRes = await request('POST', '/api/exam/submit', {
      student_id: stdBSDA,
      student_name: 'Fatima DA Student',
      student_email: `fatima.da.${uid}@univ.edu`,
      class_section: sectionBSDA,
      quiz_id: quizId,
      access_code: accessCode,
      answers: { 1: 'Large volume' },
      elapsed_seconds: 500,
      duration_seconds: 1440
    });
    assert.strictEqual(submitRes.status, 200);
    assert.strictEqual(submitRes.json.success, true);

    const sub = submitRes.json.submission;
    assert.strictEqual(sub.class_section, sectionBSDA, 'Submission class_section must be BSDA-1A');
    assert.strictEqual(sub.section, sectionBSDA, 'Submission section must be BSDA-1A');
    assert.strictEqual(sub.teacher_email, teacherEmail, 'Submission teacher_email populated');
    console.log(`✅ PASSED: Submission recorded with class_section "${sub.class_section}"`);

    // 8. Teacher Dashboard Data Fetch
    console.log('\n[TEST 8] Teacher dashboard data contains the submission...');
    const dashRes = await request('GET', `/api/teacher/dashboard-data?teacher_email=${encodeURIComponent(teacherEmail)}`);
    assert.strictEqual(dashRes.status, 200);
    const submissions = dashRes.json.submissions || [];
    const matchedSub = submissions.find(s => s.quiz_id === quizId && s.student_id === stdBSDA);
    assert(matchedSub, 'Submission found in teacher dashboard submissions array');
    console.log(`✅ PASSED: Submission found in teacher dashboard data`);

    // 9. Teacher Portal Filtering Logic Simulation
    console.log('\n[TEST 9] Simulating Teacher Portal frontend filtering logic...');
    // Simulated getSubmissionSection:
    function getSubmissionSection(s) {
      if (!s) return '';
      if (s.class_section && String(s.class_section).trim()) return String(s.class_section).trim();
      if (s.section && String(s.section).trim()) return String(s.section).trim();
      const q = quizRes.json.quiz;
      if (q && q.class_section && String(q.class_section).trim()) return String(q.class_section).trim();
      return '';
    }
    assert.strictEqual(getSubmissionSection(matchedSub), sectionBSDA);

    // Simulated getLabsAndExamsForClassSubject:
    const classUpper = sectionBSDA.toUpperCase();
    const subjectCodeUpper = 'DAC-1001L';
    const classQuizzes = [quizRes.json.quiz].filter(q => {
      const qSec = (q.class_section || q.section || '').trim().toUpperCase();
      const qCode = (q.course_code || q.course_title || '').trim().toUpperCase();
      return qSec === classUpper && qCode.includes(subjectCodeUpper);
    });
    assert.strictEqual(classQuizzes.length, 1);

    const relevantSubs = submissions.filter(s => {
      const sSec = getSubmissionSection(s).toUpperCase();
      const sQuiz = classQuizzes.some(q => q.id === s.quiz_id);
      return (sSec === classUpper || !sSec) && sQuiz;
    });
    assert.strictEqual(relevantSubs.length, 1, 'Relevant submissions count for class subject must be 1');

    // Simulated getSubmissionsForActiveLab:
    const activeQuizId = quizId;
    const activeLabSubs = submissions.filter(s => s.quiz_id === activeQuizId);
    assert.strictEqual(activeLabSubs.length, 1, 'Submissions for active quiz must be 1');
    console.log(`✅ PASSED: Frontend filtering logic correctly matches and counts submission.`);

    console.log('\n================================================================');
    console.log('🏁 ALL TESTS PASSED SUCCESSFULLY!');
    console.log('================================================================');
  } finally {
    await new Promise(resolve => server.close(resolve));
    if (backupMain !== null) fs.writeFileSync(DB_PATH, backupMain, 'utf8');
    if (backupFrontend !== null) fs.writeFileSync(FRONTEND_DB_PATH, backupFrontend, 'utf8');
    console.log('🧹 Restored database backup and closed isolated test server.');
  }
  process.exit(0);
})().catch(err => {
  console.error('💥 TEST FAILED:', err);
  process.exit(1);
});