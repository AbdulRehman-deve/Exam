const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');

console.log('================================================================');
console.log('🧪 TESTING PER-STUDENT DB ISOLATION, EXAM KEY ENROLL & AUTOSAVE');
console.log('================================================================');

const PORT = 3098;
const DB_PATH = path.join(__dirname, '..', 'backend', 'nigraan_database.json');
const FRONTEND_DB_PATH = path.join(__dirname, '..', 'frontend', 'backend', 'nigraan_database.json');
const STUDENT_PORTAL_PATH = path.join(__dirname, '..', 'frontend', 'student_portal.html');
const TEACHER_PORTAL_PATH = path.join(__dirname, '..', 'frontend', 'teacher_portal.html');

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
    const class3A = `CS3A-${String(uid).slice(-4)}`;
    const class5A = `CS5A-${String(uid).slice(-4)}`;
    const class5B = `CS5B-${String(uid).slice(-4)}`;

    const stdA = `FA24-ISOA-${String(uid).slice(-4)}`;
    const stdB = `FA24-ISOB-${String(uid).slice(-4)}`;
    const std5B = `FA24-ISO5B-${String(uid).slice(-4)}`;
    const teacherEmail = `prof.iso.${uid}@university.edu.pk`;

    // 1. Register Teacher & Students -> Durable Flush + Login persistence
    console.log('\n[TEST 1] Teacher & Student DB persistence & login isolation...');
    const tReg = await request('POST', '/api/teacher/register', {
      full_name: 'Dr. Isolation Tester',
      email: teacherEmail,
      password: 'Password123!',
      department: 'Computer Science'
    });
    assert.strictEqual(tReg.status, 200);
    assert.strictEqual(tReg.json.success, true);

    const tLogin = await request('POST', '/api/teacher/login', {
      email: teacherEmail,
      password: 'Password123!'
    });
    assert.strictEqual(tLogin.status, 200);
    assert.strictEqual(tLogin.json.success, true);

    for (const s of [
      { id: stdA, name: 'Ayesha Khan', email: `ayesha.${uid}@univ.edu`, section: class3A },
      { id: stdB, name: 'Bilal Ahmed', email: `bilal.${uid}@univ.edu`, section: class3A }
    ]) {
      const reg = await request('POST', '/api/student/register', {
        student_id: s.id,
        full_name: s.name,
        email: s.email,
        password: 'StudentPass1!',
        department: 'Computer Science',
        section: s.section,
        session: 'Fall',
        semester: 'Semester 3'
      });
      assert.strictEqual(reg.status, 200);
      assert.strictEqual(reg.json.success, true);
    }

    const diskDb1 = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    assert(diskDb1.students.some(s => s.student_id === stdA), 'Student A flushed to DB file');
    assert(diskDb1.students.some(s => s.student_id === stdB), 'Student B flushed to DB file');
    const savedTeacher = diskDb1.teachers.find(t => (t.email || '').toLowerCase() === teacherEmail);
    assert(savedTeacher && savedTeacher.last_login, 'Teacher registration and last_login persisted in DB');
    console.log('✅ PASSED: Teacher & Student DB registrations & login timestamps flushed.');

    // 2. Teacher creates Exam for CS-3A & empty classes stay strictly isolated
    console.log('\n[TEST 2] Exam Access Key unlock -> auto-enroll into class roster & strict class isolation...');
    const empty5ARes = await request('GET', `/api/lab-classes/students?class_name=${encodeURIComponent(class5A)}`);
    assert.strictEqual(empty5ARes.status, 200);
    assert.strictEqual(empty5ARes.json.students.length, 0, 'Fresh section BSCS-5A must not pull unrelated students from other sections');

    const examRes = await request('POST', '/api/quiz/save', {
      title: `Midterm Exam ${class3A}`,
      course_code: 'CS-201',
      class_section: class3A,
      duration_minutes: 45,
      teacher_name: 'Dr. Isolation Tester',
      teacher_email: teacherEmail,
      questions: [
        { id: 1, type: 'mcq', prompt: 'What is LIFO?', options: ['Stack', 'Queue', 'Tree', 'Graph'], answer: 'Stack', marks: 5 },
        { id: 2, type: 'subjective', prompt: 'Explain Binary Search.', marks: 10 }
      ]
    });
    assert.strictEqual(examRes.status, 200);
    assert.strictEqual(examRes.json.success, true);
    const accessCode = examRes.json.quiz.access_code;
    const quizId = examRes.json.quiz.id;
    assert(accessCode && quizId, 'Quiz created with access_code and id');

    // Unlock Exam Key by Student A & Student B (plus an unregistered candidate logging in via key!)
    const walkInStudentId = `FA24-WALKIN-${String(uid).slice(-4)}`;
    for (const st of [
      { id: stdA, name: 'Ayesha Khan', email: `ayesha.${uid}@univ.edu`, section: class3A },
      { id: stdB, name: 'Bilal Ahmed', email: `bilal.${uid}@univ.edu`, section: class3A },
      { id: walkInStudentId, name: 'Walkin Key Student', email: `walkin.${uid}@univ.edu`, section: '' }
    ]) {
      const unlock = await request('POST', '/api/quiz/verify-access-code', {
        access_code: accessCode,
        student_id: st.id,
        student_name: st.name,
        student_email: st.email,
        student_section: st.section || undefined
      });
      assert.strictEqual(unlock.status, 200);
      assert.strictEqual(unlock.json.success, true);
    }

    const roster3A = await request('GET', `/api/lab-classes/students?class_name=${encodeURIComponent(class3A)}`);
    assert.strictEqual(roster3A.status, 200);
    const ids3A = roster3A.json.students.map(s => s.student_id);
    assert(ids3A.includes(stdA), 'Student A auto-enrolled in CS-3A roster via Exam Key');
    assert(ids3A.includes(stdB), 'Student B auto-enrolled in CS-3A roster via Exam Key');
    assert(ids3A.includes(walkInStudentId), 'Walk-in Exam Key student auto-enrolled in CS-3A roster');
    const walkInRow = roster3A.json.students.find(s => s.student_id === walkInStudentId);
    assert.strictEqual(walkInRow.enrolled_via, 'EXAM_ACCESS_KEY', 'Roster tracks EXAM_ACCESS_KEY enrollment source');

    // Check BSCS-5B manual enrollment and per-class summary counts
    const enr5B = await request('POST', '/api/lab-classes/students/enroll', {
      student_id: std5B,
      full_name: 'Sana Tariq',
      email: `sana.${uid}@univ.edu`,
      section: class5B,
      session: 'Fall'
    });
    assert.strictEqual(enr5B.status, 200);
    assert.strictEqual(enr5B.json.success, true);

    const summaryRes = await request('GET', '/api/lab-classes/summary');
    assert.strictEqual(summaryRes.status, 200);
    const c3A = summaryRes.json.classes.find(c => (c.section || c.class_name || '').toUpperCase() === class3A.toUpperCase());
    const c5B = summaryRes.json.classes.find(c => (c.section || c.class_name || '').toUpperCase() === class5B.toUpperCase());
    assert(c3A && c3A.count === 3, `Expected 3 students in ${class3A}, got ${c3A && c3A.count}`);
    assert(c3A.via_exam_key === 3, `Expected via_exam_key=3 in ${class3A}, got ${c3A.via_exam_key}`);
    assert(c5B && c5B.count === 1, `Expected 1 student in ${class5B}, got ${c5B && c5B.count}`);

    // Create & dispatch a Practical Lab to CS-3A class -> all 3 Exam Key students receive it
    const labRes = await request('POST', '/api/labs/save', {
      title: 'Stack & Queue Practical',
      lab_number: 'Lab 01',
      course_code: 'CS-201',
      class_section: class3A,
      questions: [{ id: 1, title: 'Implement Stack', prompt: 'Write C++ stack push/pop', marks: 10 }]
    });
    assert.strictEqual(labRes.status, 200);
    const labId = labRes.json.lab.id;

    const assignRes = await request('POST', '/api/labs/assign', {
      lab_id: labId,
      student_ids: 'ALL',
      teacher_name: 'Dr. Isolation Tester'
    });
    assert.strictEqual(assignRes.status, 200);
    assert.strictEqual(assignRes.json.assigned_count, 3, 'All 3 Exam Key students in section received the practical lab');
    assert(assignRes.json.assigned_students.includes(walkInStudentId), 'Walk-in Exam Key student in assigned_students');
    console.log('✅ PASSED: Exam Key logins auto-enrolled students class-wise and received Practical Labs.');

    // 3. Dynamic Auto-Save, Manual Save & Timer Recovery (Isolated per Student)
    console.log('\n[TEST 3] Dynamic Exam Auto-Save, Manual Save & Remaining Timer recovery...');
    const hbA = await request('POST', '/api/session/heartbeat', {
      student_id: stdA,
      student_name: 'Ayesha Khan',
      section: class3A,
      quiz_id: quizId,
      access_code: accessCode,
      elapsed_seconds: 120,
      answers: { 1: 'Stack' },
      dev_cpp_code: '#include <iostream>\n// A draft',
      word_html: '<p>Ayesha draft essay</p>',
      in_exam: true,
      exam_status: 'IN_PROGRESS'
    });
    assert.strictEqual(hbA.status, 200);

    const manualA = await request('POST', '/api/exam/save-progress', {
      student_id: stdA,
      student_name: 'Ayesha Khan',
      section: class3A,
      quiz_id: quizId,
      access_code: accessCode,
      elapsed_seconds: 215,
      answers: { 1: 'Stack', 2: 'Divide and conquer algorithm.' },
      dev_cpp_code: '#include <iostream>\nint main(){return 7;}',
      word_html: '<p>Ayesha updated Word doc</p>'
    });
    assert.strictEqual(manualA.status, 200);
    assert.strictEqual(manualA.json.success, true);

    const hbB = await request('POST', '/api/session/heartbeat', {
      student_id: stdB,
      student_name: 'Bilal Ahmed',
      section: class3A,
      quiz_id: quizId,
      access_code: accessCode,
      elapsed_seconds: 42,
      answers: { 1: 'Queue' },
      dev_cpp_code: '// Bilal isolated code',
      in_exam: true,
      exam_status: 'IN_PROGRESS'
    });
    assert.strictEqual(hbB.status, 200);

    // Re-unlock Student A and verify complete isolation + elapsed timer continuity
    const recoverA = await request('POST', '/api/quiz/verify-access-code', {
      access_code: accessCode,
      student_id: stdA
    });
    assert.strictEqual(recoverA.status, 200);
    assert.strictEqual(recoverA.json.quiz.saved_elapsed_seconds, 215, 'Elapsed timer restored accurately without resetting to 0');
    assert.strictEqual(recoverA.json.quiz.draft_answers['2'], 'Divide and conquer algorithm.', 'Manual saved answers restored');
    assert.strictEqual(recoverA.json.quiz.draft_dev_cpp, '#include <iostream>\nint main(){return 7;}', 'C++ draft restored');
    assert.strictEqual(recoverA.json.quiz.draft_word_html, '<p>Ayesha updated Word doc</p>', 'Word doc draft restored');

    const recoverB = await request('POST', '/api/quiz/verify-access-code', {
      access_code: accessCode,
      student_id: stdB
    });
    assert.strictEqual(recoverB.json.quiz.saved_elapsed_seconds, 42, 'Student B timer stayed completely isolated from Student A');
    assert.strictEqual(recoverB.json.quiz.draft_answers['1'], 'Queue', 'Student B answer never mixed with Student A');

    // Submit Student A and assert draft cleaned up while Student B draft remains
    const submitA = await request('POST', '/api/exam/submit', {
      student_id: stdA,
      quiz_id: quizId,
      answers: { 1: 'Stack', 2: 'Divide and conquer algorithm.' },
      elapsed_seconds: 220,
      duration_seconds: 2700
    });
    assert.strictEqual(submitA.status, 200);
    const diskAfterSubmit = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    assert(!diskAfterSubmit.exam_drafts[`${stdA}::${quizId}`], 'Student A exam draft cleaned up on submission');
    assert(diskAfterSubmit.exam_drafts[`${stdB}::${quizId}`], 'Student B exam draft preserved independently');
    console.log('✅ PASSED: Dynamic auto-save, manual save, timer recovery & isolation verified.');

    // 4. Practical Lab Question Auto-Save & Per-Student Isolation
    console.log('\n[TEST 4] Practical Lab Auto-Save & Per-Student Progress Isolation...');
    const saveLabA = await request('POST', '/api/labs/save-question-progress', {
      lab_id: labId,
      question_id: '1',
      student_id: stdA,
      student_name: 'Ayesha Khan',
      class_section: class3A,
      code: '// Ayesha Stack Implementation'
    });
    assert.strictEqual(saveLabA.status, 200);

    const saveLabB = await request('POST', '/api/labs/save-question-progress', {
      lab_id: labId,
      question_id: '1',
      student_id: stdB,
      student_name: 'Bilal Ahmed',
      class_section: class3A,
      code: '// Bilal Stack Implementation'
    });
    assert.strictEqual(saveLabB.status, 200);

    const progA = await request('GET', `/api/labs/student-progress?lab_id=${encodeURIComponent(labId)}&student_id=${encodeURIComponent(stdA)}`);
    const progB = await request('GET', `/api/labs/student-progress?lab_id=${encodeURIComponent(labId)}&student_id=${encodeURIComponent(stdB)}`);
    assert(progA.json.submission, 'Student A lab submission draft present');
    assert(progB.json.submission, 'Student B lab submission draft present');
    assert.strictEqual(progA.json.submission.questions_progress['1'].code, '// Ayesha Stack Implementation');
    assert.strictEqual(progB.json.submission.questions_progress['1'].code, '// Bilal Stack Implementation');
    console.log('✅ PASSED: Lab task progress auto-saved cleanly & isolated per student.');

    // 5. Frontend UI Controls & Helpers Verification
    console.log('\n[TEST 5] Verifying Frontend UI hooks in student_portal.html & teacher_portal.html...');
    const studentHtml = fs.readFileSync(STUDENT_PORTAL_PATH, 'utf8');
    const teacherHtml = fs.readFileSync(TEACHER_PORTAL_PATH, 'utf8');
    assert(studentHtml.includes('id="btnManualSaveExamProgress"'), 'Student exam header has manual Save Now button');
    assert(studentHtml.includes('async function manualSaveExamProgress()'), 'Student portal defines manualSaveExamProgress()');
    assert(studentHtml.includes('function saveExamDraftLocally()'), 'Student portal defines saveExamDraftLocally()');
    assert(studentHtml.includes('function attachExamUnloadDraftSaver()'), 'Student portal preserves draft on unload/pagehide');
    assert(studentHtml.includes('function triggerLabAutoSave()'), 'Student lab IDE triggers live auto-save');
    assert(studentHtml.includes('function getScopedStudentStorageKey('), 'Student portal isolates localStorage keys per student');
    assert(studentHtml.includes('_restored_elapsed_seconds'), 'Student portal restores remaining exam timer state');

    assert(teacherHtml.includes('id="enrollStudentClassSelect"'), 'Teacher Enroll Student modal includes class/section dropdown');
    assert(teacherHtml.includes('id="enrollStudentSection"'), 'Teacher Enroll Student modal includes editable section input');
    assert(teacherHtml.includes('id="rosterClassWiseCountsBar"'), 'Teacher Enrolled Students panel shows class-wise student counts');
    assert(teacherHtml.includes('function renderClassWiseCountsBar()'), 'renderClassWiseCountsBar() implemented');
    assert(teacherHtml.includes('function onEnrollClassSelectChange(selectedVal)'), 'onEnrollClassSelectChange(selectedVal) implemented');
    assert(teacherHtml.includes('EXAM_ACCESS_KEY'), 'Teacher roster surfaces Exam Access Key auto-enrolled students');
    console.log('✅ PASSED: All frontend UI controls & isolation hooks verified.');

    console.log('\n================================================================');
    console.log('🏁 ALL EXAM KEY AUTO-ENROLL, DB ISOLATION & AUTOSAVE TESTS PASSED!');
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
