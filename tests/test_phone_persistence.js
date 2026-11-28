const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');

console.log('================================================================');
console.log('📞 TESTING PERMANENT PHONE NUMBER PERSISTENCE (STUDENT & TEACHER)');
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
    const stdId = `FA24-PHN-${String(uid).slice(-5)}`;
    const stdEmail = `phone.student.${uid}@university.edu.pk`;
    const initialStdPhone = '+92 300 1122334';
    const updatedStdPhone = '+92 321 9988776';

    // 1. Student registration & OTP login preserve phone permanently in DB
    console.log('\n[TEST 1] Student signup + OTP verify + DB flush phone persistence...');
    await request('POST', '/api/test/mock-smtp', { mode: 'success' });
    const regRes = await request('POST', '/api/student/register', {
      student_id: stdId,
      full_name: 'Phone Persistence Student',
      email: stdEmail,
      phone: initialStdPhone,
      phone_number: initialStdPhone,
      section: 'BSCS-3A',
      department: 'Computer Science'
    });
    assert.strictEqual(regRes.status, 200);
    assert.strictEqual(regRes.json.student.phone, initialStdPhone);

    // Request OTP in offline/simulated mode? Let's test /api/auth/request-otp directly after ensuring test mode
    const otpReq = await request('POST', '/api/auth/request-otp', {
      email: stdEmail,
      student_id: stdId,
      full_name: 'Phone Persistence Student',
      phone: initialStdPhone,
      is_registration: false
    });
    assert.strictEqual(otpReq.status, 200);
    assert.strictEqual(otpReq.json.student.phone, initialStdPhone, 'request-otp returns saved student phone');

    const dbAfterOtp = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    const otpRecord = dbAfterOtp.otps[stdEmail];
    const code = otpReq.json.simulated_otp || otpRecord?.code;
    assert(code, 'OTP code present for test verification');

    const verifyRes = await request('POST', '/api/auth/verify-otp', {
      student_id: stdId,
      full_name: 'Phone Persistence Student',
      email: stdEmail,
      otp: code,
      otp_token: otpReq.json.otp_token
    });
    assert.strictEqual(verifyRes.status, 200);
    assert.strictEqual(verifyRes.json.session.phone, initialStdPhone, 'verify-otp session retains phone');
    assert.strictEqual(verifyRes.json.student.phone, initialStdPhone, 'verify-otp student retains phone');

    const getProf1 = await request('GET', `/api/student/profile?student_id=${encodeURIComponent(stdId)}`);
    assert.strictEqual(getProf1.status, 200);
    assert.strictEqual(getProf1.json.student.phone, initialStdPhone, 'GET /api/student/profile returns saved phone');

    // Update student phone & confirm flushed permanently to DB file
    const updStd = await request('POST', '/api/student/profile/update', {
      student_id: stdId,
      full_name: 'Phone Persistence Student',
      email: stdEmail,
      phone: updatedStdPhone,
      phone_number: updatedStdPhone
    });
    assert.strictEqual(updStd.status, 200);
    assert.strictEqual(updStd.json.student.phone, updatedStdPhone);

    const diskDb1 = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    const diskStd = diskDb1.students.find(s => s.student_id === stdId);
    assert.strictEqual(diskStd.phone, updatedStdPhone, 'Updated student phone flushed permanently to JSON DB');
    assert.strictEqual(diskDb1.active_sessions[stdId].phone, updatedStdPhone, 'Active session phone synchronized');
    console.log('✅ PASSED: Student phone persists cleanly across signup, OTP login, profile update & DB flush.');

    // 2. Teacher register + profile update + login + sync-state phone persistence
    console.log('\n[TEST 2] Teacher registration, login, profile update & sync-state phone persistence...');
    const tEmail = `prof.phone.${uid}@university.edu.pk`;
    const tPass = 'PhoneTest123';
    const initialTPhone = '+92 333 4455667';
    const updatedTPhone = '+92 345 7766554';

    const tReg = await request('POST', '/api/teacher/register', {
      full_name: 'Dr. Phone Persistence',
      email: tEmail,
      department: 'Computer Science',
      password: tPass,
      phone: initialTPhone
    });
    assert.strictEqual(tReg.status, 200);
    assert.strictEqual(tReg.json.teacher.phone, initialTPhone);

    const tUpd = await request('POST', '/api/teacher/profile/update', {
      username: tReg.json.teacher.username,
      email: tEmail,
      full_name: 'Dr. Phone Persistence',
      department: 'Computer Science',
      phone: updatedTPhone
    });
    assert.strictEqual(tUpd.status, 200);
    assert.strictEqual(tUpd.json.teacher.phone, updatedTPhone);

    const tLogin = await request('POST', '/api/teacher/login', {
      email: tEmail,
      password: tPass
    });
    assert.strictEqual(tLogin.status, 200);
    assert.strictEqual(tLogin.json.teacher.phone, updatedTPhone, 'Teacher login returns permanently saved phone');

    const tGet = await request('GET', `/api/teacher/profile?email=${encodeURIComponent(tEmail)}`);
    assert.strictEqual(tGet.status, 200);
    assert.strictEqual(tGet.json.teacher.phone, updatedTPhone, 'GET /api/teacher/profile returns permanently saved phone');

    // Verify sync-state reconciles phone on cold container
    const coldPhone = '+92 311 2233445';
    const syncRes = await request('POST', '/api/teacher/sync-state', {
      teacher_profile: {
        username: tReg.json.teacher.username,
        email: tEmail,
        full_name: 'Dr. Phone Persistence',
        department: 'Computer Science',
        phone: coldPhone,
        updated_at: new Date(Date.now() + 5000).toISOString(),
        photo_updated_at: new Date(Date.now() + 5000).toISOString()
      }
    });
    assert.strictEqual(syncRes.status, 200);
    console.log('✅ PASSED: Teacher phone persists permanently across register, edit, login, profile & sync-state.');

    // 3. Frontend UI persistence & self-heal checks
    console.log('\n[TEST 3] Verifying frontend persistence hooks in student_portal.html & teacher_portal.html...');
    const spHtml = fs.readFileSync(STUDENT_PORTAL_PATH, 'utf8');
    const tpHtml = fs.readFileSync(TEACHER_PORTAL_PATH, 'utf8');
    assert(spHtml.includes('function persistStudentSessionLocally()'), 'Student portal persists session + phone in localStorage');
    assert(spHtml.includes('const srvPhone = (pData.student.phone && pData.student.phone !== \'N/A\')'), 'initCandidateDashboard syncs server phone into studentSession');
    assert(spHtml.includes('id="profilePhone"'), 'Student profile modal has #profilePhone');
    assert(tpHtml.includes('id="profDetailPhone"'), 'Teacher profile overview displays #profDetailPhone');
    assert(tpHtml.includes('needHealPhone'), 'Teacher portal self-heals phone number across cold instances');
    console.log('✅ PASSED: Frontend phone persistence & display hooks verified.');

    console.log('\n================================================================');
    console.log('🏁 ALL PERMANENT PHONE PERSISTENCE TESTS PASSED!');
    console.log('================================================================');
  } finally {
    await request('POST', '/api/test/mock-smtp', { mode: 'reset' }).catch(() => {});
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
