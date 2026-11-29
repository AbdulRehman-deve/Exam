const assert = require('assert');
const fs = require('fs');
const path = require('path');
const http = require('http');

console.log('================================================================');
console.log('🧪 TESTING TEACHER AUTH, PER-TEACHER ISOLATION, CLASSES & KEYS');
console.log('================================================================\n');

const ROOT = path.join(__dirname, '..');
const DB_FILES = [
  path.join(ROOT, 'backend', 'nigraan_database.json'),
  path.join(ROOT, 'frontend', 'backend', 'nigraan_database.json')
];

const snapshots = new Map();
DB_FILES.forEach(p => {
  if (fs.existsSync(p)) {
    snapshots.set(p, fs.readFileSync(p, 'utf8'));
  }
});

function restoreDatabases() {
  snapshots.forEach((raw, p) => {
    fs.writeFileSync(p, raw, 'utf8');
  });
}

function makeReq(baseUrl, method, reqPath, body = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(reqPath, baseUrl);
    const payload = body ? JSON.stringify(body) : null;
    const headers = {};
    if (payload) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    }
    const req = http.request({
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers
    }, res => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, headers: res.headers, data: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, headers: res.headers, raw: data });
        }
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function runTests() {
  const serverApp = require(path.join(ROOT, 'backend', 'server.js'));
  const server = http.createServer(serverApp);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Ensure simulated mail mode works fast
    await makeReq(baseUrl, 'POST', '/api/test/mock-smtp', { mode: 'success' });

    const ts = Date.now();
    const emailA = `teacher_alpha_${ts}@university.edu.pk`;
    const passA = 'AlphaSecure2026';
    const emailB = `teacher_beta_${ts}@university.edu.pk`;
    const passB = 'BetaSecure2026';

    // -----------------------------------------------------------------------
    // 1. Teacher Security Signup (Password Confirm, Email Validation, OTP & Confirmation Mail)
    // -----------------------------------------------------------------------
    console.log('[TEST 1] Teacher 2-step OTP Registration, Confirmation Email & Re-Login After Sign-Out...');
    const badConfirm = await makeReq(baseUrl, 'POST', '/api/teacher/request-otp', {
      full_name: 'Dr. Alpha',
      email: emailA,
      department: 'Computer Science',
      password: passA,
      confirm_password: 'WrongConfirm1'
    });
    assert.strictEqual(badConfirm.status, 400, 'Must reject mismatched confirm_password');

    const badEmail = await makeReq(baseUrl, 'POST', '/api/teacher/request-otp', {
      full_name: 'Dr. Alpha',
      email: 'not-an-email',
      department: 'Computer Science',
      password: passA,
      confirm_password: passA
    });
    assert.strictEqual(badEmail.status, 400, 'Must reject invalid email format');

    const otpReq = await makeReq(baseUrl, 'POST', '/api/teacher/request-otp', {
      full_name: 'Dr. Alpha',
      email: emailA,
      department: 'Computer Science',
      phone: '+923001112233',
      password: passA,
      confirm_password: passA
    });
    assert.strictEqual(otpReq.status, 200, `Expected OTP request 200, got ${otpReq.status}: ${otpReq.data?.message}`);
    assert.ok(otpReq.data.otp_token, 'Expected stateless otp_token');
    assert.ok(/^\d{6}$/.test(String(otpReq.data.simulated_code || '')), 'Expected 6-digit OTP code in test mode');

    // Missing/wrong OTP must fail when require_otp is set
    const badOtpReg = await makeReq(baseUrl, 'POST', '/api/teacher/register', {
      full_name: 'Dr. Alpha',
      email: emailA,
      department: 'Computer Science',
      password: passA,
      confirm_password: passA,
      otp: '000000',
      otp_token: otpReq.data.otp_token,
      require_otp: true
    });
    assert.strictEqual(badOtpReg.status, 400, 'Wrong OTP must be rejected');

    // Valid OTP succeeds & dispatches confirmation email
    const regA = await makeReq(baseUrl, 'POST', '/api/teacher/register', {
      full_name: 'Dr. Alpha',
      email: emailA,
      department: 'Computer Science',
      phone: '+923001112233',
      username: emailA,
      password: passA,
      confirm_password: passA,
      otp: otpReq.data.simulated_code,
      otp_token: otpReq.data.otp_token,
      require_otp: true
    });
    assert.strictEqual(regA.status, 200, `Teacher A registration failed: ${regA.data?.message}`);
    assert.strictEqual(regA.data.success, true);
    assert.strictEqual(regA.data.teacher.email, emailA);

    // Check confirmation email logged
    const dbAfterRegA = JSON.parse(fs.readFileSync(DB_FILES[0], 'utf8'));
    const sentToA = (dbAfterRegA.sent_emails || []).filter(m => m.to === emailA);
    assert.ok(sentToA.some(m => (m.subject || '').includes('Verification Code')), 'OTP verification email logged');
    assert.ok(sentToA.some(m => (m.subject || '').includes('Faculty Account Confirmed')), 'Registration confirmation email dispatched');

    // Re-login repeatedly (simulating Sign Out -> Re-Login, including mixed-case input)
    const checkReg = await makeReq(baseUrl, 'POST', '/api/teacher/check-registered', { username_or_email: emailA.toUpperCase() });
    assert.strictEqual(checkReg.status, 200);
    assert.strictEqual(checkReg.data.is_registered, true, 'check-registered must locate registered teacher');

    const loginA1 = await makeReq(baseUrl, 'POST', '/api/teacher/login', { email: emailA.toUpperCase(), password: passA });
    assert.strictEqual(loginA1.status, 200, 'Login after sign-out must succeed with chosen password');
    assert.strictEqual(loginA1.data.teacher.email, emailA);

    const wrongLogin = await makeReq(baseUrl, 'POST', '/api/teacher/login', { email: emailA, password: 'WrongPassword99' });
    assert.strictEqual(wrongLogin.status, 401, 'Wrong password must return 401');

    // Wrong password on master/admin must NOT auto-create/succeed
    const badAdminLogin = await makeReq(baseUrl, 'POST', '/api/teacher/login', { email: 'admin', password: 'not-master-password' });
    assert.strictEqual(badAdminLogin.status, 401, 'Invalid admin password must be rejected with 401');

    // Register Teacher B
    const otpReqB = await makeReq(baseUrl, 'POST', '/api/teacher/request-otp', {
      full_name: 'Prof. Beta',
      email: emailB,
      department: 'Artificial Intelligence',
      password: passB,
      confirm_password: passB
    });
    assert.strictEqual(otpReqB.status, 200);
    const regB = await makeReq(baseUrl, 'POST', '/api/teacher/register', {
      full_name: 'Prof. Beta',
      email: emailB,
      department: 'Artificial Intelligence',
      username: emailB,
      password: passB,
      confirm_password: passB,
      otp: otpReqB.data.simulated_code,
      otp_token: otpReqB.data.otp_token,
      require_otp: true
    });
    assert.strictEqual(regB.status, 200);
    console.log('✅ TEST 1 PASSED: 2-step OTP registration, confirmation email, & post-logout re-login verified.');

    // -----------------------------------------------------------------------
    // 2. Clean Start + Strict Per-Teacher Class / Subject / Quiz / Lab / QB Isolation
    // -----------------------------------------------------------------------
    console.log('\n[TEST 2] Testing Strict 2-Teacher Isolation & Zero Auto-Generated Classes...');
    const dashInitB = await makeReq(baseUrl, 'GET', `/api/teacher/dashboard-data?teacher_email=${encodeURIComponent(emailB)}&teacher_username=${encodeURIComponent(emailB)}`);
    assert.strictEqual(dashInitB.status, 200);
    assert.strictEqual((dashInitB.data.classes || []).length, 0, 'New teacher B must start with 0 classes');
    assert.strictEqual((dashInitB.data.lab_subjects || []).length, 0, 'New teacher B must start with 0 subjects');
    assert.strictEqual((dashInitB.data.quizzes || []).length, 0, 'New teacher B must start with 0 quizzes');
    assert.strictEqual((dashInitB.data.labs || []).length, 0, 'New teacher B must start with 0 labs');
    assert.strictEqual((dashInitB.data.question_bank || []).length, 0, 'New teacher B must start with 0 question bank entries');

    // Teacher A creates Subject SE-202 with exact code, name, icon (NO class attached!)
    const saveSubjA = await makeReq(baseUrl, 'POST', '/api/lab-subjects/save', {
      code: 'SE-202',
      name: 'Software Engineering',
      icon: '🛠️',
      department: 'Software Engineering',
      teacher_email: emailA,
      teacher_username: emailA,
      teacher_name: 'Dr. Alpha'
    });
    assert.strictEqual(saveSubjA.status, 200);
    assert.strictEqual(saveSubjA.data.subject.code, 'SE-202');
    assert.strictEqual(saveSubjA.data.subject.name, 'Software Engineering');
    assert.strictEqual(saveSubjA.data.subject.icon, '🛠️');
    assert.strictEqual((saveSubjA.data.subject.classes || []).length, 0, 'Saving standalone subject must NOT auto-generate random classes');

    // Teacher A creates standalone Class BSSE-6A
    const saveClassA = await makeReq(baseUrl, 'POST', '/api/lab-classes/save', {
      name: 'BSSE-6A',
      session: '2024-2028',
      semester: 'Semester 6',
      degree: 'BS Software Engineering',
      subject_id: saveSubjA.data.subject.id,
      teacher_email: emailA,
      teacher_username: emailA,
      teacher_name: 'Dr. Alpha'
    });
    assert.strictEqual(saveClassA.status, 200);
    assert.strictEqual(saveClassA.data.classes.length, 1, 'Teacher A should have strictly 1 class BSSE-6A');

    // Teacher A creates Quiz + Question Bank entry
    const quizCodeA = '718293';
    const saveQuizA = await makeReq(baseUrl, 'POST', '/api/quiz/save', {
      id: `QUIZ-ALPHA-${ts}`,
      title: 'Alpha Midterm Exam',
      course_code: 'SE-202 (BSSE-6A)',
      class_section: 'BSSE-6A',
      duration_minutes: 60,
      access_code: quizCodeA,
      teacher_name: 'Dr. Alpha',
      teacher_username: emailA,
      teacher_email: emailA,
      questions: [{ id: 101, type: 'theory', marks: 10, question: 'Explain SOLID principles.' }]
    });
    assert.strictEqual(saveQuizA.status, 200);

    // Teacher B STILL sees ZERO of Teacher A's data across ALL endpoints
    const dashB = await makeReq(baseUrl, 'GET', `/api/teacher/dashboard-data?teacher_email=${encodeURIComponent(emailB)}&teacher_username=${encodeURIComponent(emailB)}`);
    assert.strictEqual(dashB.data.classes.length, 0, 'Teacher B must NOT see Teacher A class BSSE-6A');
    assert.strictEqual(dashB.data.lab_subjects.length, 0, 'Teacher B must NOT see Teacher A subject SE-202');
    assert.strictEqual(dashB.data.quizzes.length, 0, 'Teacher B must NOT see Teacher A quiz');
    assert.strictEqual(dashB.data.question_bank.length, 0, 'Teacher B must NOT see Teacher A auto-synced question bank entry');

    const subjCheckB = await makeReq(baseUrl, 'GET', `/api/lab-subjects?teacher_email=${encodeURIComponent(emailB)}&teacher_username=${encodeURIComponent(emailB)}`);
    assert.strictEqual(subjCheckB.data.lab_subjects.length, 0);
    assert.strictEqual(subjCheckB.data.classes.length, 0);

    const qbCheckB = await makeReq(baseUrl, 'GET', `/api/question-bank?teacher_email=${encodeURIComponent(emailB)}&teacher_username=${encodeURIComponent(emailB)}`);
    assert.strictEqual(qbCheckB.data.questions.length, 0);

    // Teacher B creates same course code SE-202 & class BSSE-6A independently -> must NOT collide or be blocked when A deletes!
    const saveSubjB = await makeReq(baseUrl, 'POST', '/api/lab-subjects/save', {
      code: 'SE-202',
      name: 'Beta SE Section',
      teacher_email: emailB,
      teacher_username: emailB,
      teacher_name: 'Prof. Beta'
    });
    assert.strictEqual(saveSubjB.status, 200);
    const saveClassB = await makeReq(baseUrl, 'POST', '/api/lab-classes/save', {
      name: 'BSSE-6A',
      session: '2025-2029',
      semester: 'Semester 6',
      degree: 'BS Software Engineering',
      subject_id: saveSubjB.data.subject.id,
      teacher_email: emailB,
      teacher_username: emailB,
      teacher_name: 'Prof. Beta'
    });
    assert.strictEqual(saveClassB.status, 200);
    assert.notStrictEqual(saveClassB.data.class.id, saveClassA.data.class.id, 'Same-named class across 2 teachers must have isolated class IDs');

    // Teacher A deletes THEIR class BSSE-6A -> Teacher B MUST STILL keep THEIR BSSE-6A!
    const delClassA = await makeReq(baseUrl, 'POST', '/api/lab-classes/delete', {
      class_id: saveClassA.data.class.id,
      name: 'BSSE-6A',
      subject_id: saveSubjA.data.subject.id,
      teacher_email: emailA,
      teacher_username: emailA
    });
    assert.strictEqual(delClassA.status, 200);
    const dashBAfterDelA = await makeReq(baseUrl, 'GET', `/api/teacher/dashboard-data?teacher_email=${encodeURIComponent(emailB)}&teacher_username=${encodeURIComponent(emailB)}`);
    assert.strictEqual(dashBAfterDelA.data.classes.length, 1, 'Deleting Teacher A class must NOT remove Teacher B class');
    assert.strictEqual(dashBAfterDelA.data.classes[0].session, '2025-2029');
    console.log('✅ TEST 2 PASSED: Strict per-teacher isolation verified across subjects, classes, exams, deletions & QB.');

    // -----------------------------------------------------------------------
    // 3. Exam Access Key Resolution & Performance Speed
    // -----------------------------------------------------------------------
    console.log('\n[TEST 3] Testing Exam Access Key Unlock & Fast Dashboard Latency...');
    const unlockA = await makeReq(baseUrl, 'POST', '/api/quiz/verify-access-code', {
      access_code: quizCodeA,
      student_id: `FA23-BCS-${ts.toString().slice(-4)}`,
      student_name: 'Test Candidate',
      student_email: `cand_${ts}@university.edu.pk`,
      student_section: 'BSSE-6A'
    });
    assert.strictEqual(unlockA.status, 200, `Exam key unlock failed: ${unlockA.data?.message}`);
    assert.strictEqual(unlockA.data.quiz.id, `QUIZ-ALPHA-${ts}`);

    const t0 = Date.now();
    const fastDash = await makeReq(baseUrl, 'GET', `/api/teacher/dashboard-data?teacher_email=${encodeURIComponent(emailA)}&teacher_username=${encodeURIComponent(emailA)}`);
    const elapsedMs = Date.now() - t0;
    assert.strictEqual(fastDash.status, 200);
    assert.ok(elapsedMs < 300, `Dashboard poll took ${elapsedMs}ms (expected < 300ms fast local response)`);
    console.log(`✅ TEST 3 PASSED: Exam access key unlocked cleanly & dashboard-data responded in ${elapsedMs}ms.`);

    // -----------------------------------------------------------------------
    // 4. Static Verification of Teacher & Student Portals
    // -----------------------------------------------------------------------
    console.log('\n[TEST 4] Verifying Frontend Contracts, Syntax & No Schedule Leak...');
    const teacherHtml = fs.readFileSync(path.join(ROOT, 'frontend', 'teacher_portal.html'), 'utf8');
    const studentHtml = fs.readFileSync(path.join(ROOT, 'frontend', 'student_portal.html'), 'utf8');
    assert.ok(teacherHtml.includes('id="authRegConfirmPassword"'), 'Confirm password input present');
    assert.ok(teacherHtml.includes('id="teacherOtpStep"'), '2-step OTP panel present');
    assert.ok(teacherHtml.includes('id="teacherRegOtpInput"'), '6-digit OTP input present');
    assert.ok(teacherHtml.includes('function scopedLocalKey('), 'Teacher-scoped localStorage key helper present');
    assert.ok(!teacherHtml.includes('return loginTeacher();'), 'Broken loginTeacher() call removed');
    assert.ok(!teacherHtml.includes("const defaultSections = ['BSCS-3A'"), 'Hardcoded random section defaults removed');
    assert.ok(!teacherHtml.includes("else if (dateEl.value && !currentQuiz.exam_date)"), 'Schedule DOM leak removed from renderExamForm');
    assert.ok(studentHtml.includes("k.startsWith('nigraan_custom_quizzes__')"), 'Student portal supports teacher-scoped local fallback keys');
    console.log('✅ TEST 4 PASSED: All frontend security, scoping, and schedule-leak contracts verified!');

    // -----------------------------------------------------------------------
    // 5. Vercel Frontend Serverless Routing (?__api_path= & frontend/api/)
    // -----------------------------------------------------------------------
    console.log('\n[TEST 5] Testing Vercel frontend/api & frontend/backend teacher signup routing...');
    const frontendApiHandler = require(path.join(ROOT, 'frontend', 'api', 'index.js'));
    const frontendTeacherOtpWrapper = require(path.join(ROOT, 'frontend', 'api', 'teacher', 'request-otp.js'));
    const rootTeacherOtpWrapper = require(path.join(ROOT, 'api', 'teacher', 'request-otp.js'));

    const srvFrontend = http.createServer(frontendApiHandler);
    await new Promise(resolve => srvFrontend.listen(0, '127.0.0.1', resolve));
    try {
      const fBase = `http://127.0.0.1:${srvFrontend.address().port}`;
      await makeReq(fBase, 'POST', '/api?__api_path=test/mock-smtp', { mode: 'success' });
      const fEmail = `vercel_teacher_${ts}@university.edu.pk`;
      const fPass = 'VercelPass2026';
      const fOtp = await makeReq(fBase, 'POST', '/api?__api_path=teacher/request-otp', {
        full_name: 'Prof Vercel Verified',
        email: fEmail,
        department: 'Software Engineering',
        password: fPass,
        confirm_password: fPass
      });
      assert.strictEqual(fOtp.status, 200, `frontend/api ?__api_path=teacher/request-otp failed (${fOtp.status}): ${fOtp.data?.message}`);
      assert.ok(fOtp.data.simulated_code && fOtp.data.otp_token, 'frontend/api returned OTP code and signed token');

      const fReg = await makeReq(fBase, 'POST', '/api?__api_path=teacher/register', {
        full_name: 'Prof Vercel Verified',
        email: fEmail,
        department: 'Software Engineering',
        password: fPass,
        confirm_password: fPass,
        otp: fOtp.data.simulated_code,
        otp_token: fOtp.data.otp_token,
        require_otp: true
      });
      assert.strictEqual(fReg.status, 200, `frontend/api ?__api_path=teacher/register failed: ${fReg.data?.message}`);
      assert.strictEqual(fReg.data.success, true);

      const fLogin = await makeReq(fBase, 'POST', '/api?__api_path=teacher/login', {
        email: fEmail,
        password: fPass
      });
      assert.strictEqual(fLogin.status, 200, 'Vercel frontend teacher login succeeds after signup');

      // Also verify direct file-route wrappers do not 404
      assert.strictEqual(typeof frontendTeacherOtpWrapper, 'function');
      assert.strictEqual(typeof rootTeacherOtpWrapper, 'function');
      await makeReq(fBase, 'POST', '/api?__api_path=test/mock-smtp', { mode: 'reset' }).catch(() => {});
    } finally {
      if (typeof srvFrontend.closeAllConnections === 'function') srvFrontend.closeAllConnections();
      await new Promise(resolve => srvFrontend.close(resolve));
    }
    console.log('✅ TEST 5 PASSED: Vercel frontend/api & frontend/backend teacher OTP signup & login verified!');

    console.log('\n================================================================');
    console.log('🏁 ALL NEW AUTH, ISOLATION, CLASSES & ACCESS KEY TESTS PASSED!');
    console.log('================================================================');
  } finally {
    if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
    server.close();
    try { await require('mongoose').disconnect(); } catch (e) {}
    restoreDatabases();
  }
}

runTests().then(() => {
  process.exit(0);
}).catch(err => {
  restoreDatabases();
  console.error('❌ TEST FAILED:', err);
  process.exit(1);
});
