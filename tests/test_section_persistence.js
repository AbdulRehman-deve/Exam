const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');

console.log('================================================================');
console.log('🎓 TESTING STUDENT SECTION PERSISTENCE (NO REVERT TO BSCS-4A)');
console.log('================================================================');

const PORT = 3097;
const DB_PATH = path.join(__dirname, '..', 'backend', 'nigraan_database.json');
const FRONTEND_DB_PATH = path.join(__dirname, '..', 'frontend', 'backend', 'nigraan_database.json');
const STUDENT_PORTAL_PATH = path.join(__dirname, '..', 'frontend', 'student_portal.html');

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
    await request('POST', '/api/test/mock-smtp', { mode: 'success' });
    const uid = Date.now();
    const stdId = `FA25-SEC-${String(uid).slice(-5)}`;
    const stdEmail = `section.test.${uid}@university.edu.pk`;

    // 1. Register with initial section BSCS-4A and verify OTP login
    console.log('\n[TEST 1] Register student with BSCS-4A, login via OTP, then update section to BSAI-5B...');
    const regRes = await request('POST', '/api/student/register', {
      student_id: stdId,
      full_name: 'Section Persistence Student',
      email: stdEmail,
      section: 'BSCS-4A',
      department: 'Computer Science'
    });
    assert.strictEqual(regRes.status, 200);
    assert.strictEqual(regRes.json.student.section, 'BSCS-4A');

    const otpReq1 = await request('POST', '/api/auth/request-otp', {
      email: stdEmail,
      student_id: stdId,
      full_name: 'Section Persistence Student',
      is_registration: false
    });
    assert.strictEqual(otpReq1.status, 200);
    const db1 = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    const code1 = otpReq1.json.simulated_otp || db1.otps?.[stdEmail]?.code;
    assert(code1, 'First OTP code generated');

    const ver1 = await request('POST', '/api/auth/verify-otp', {
      student_id: stdId,
      full_name: 'Section Persistence Student',
      email: stdEmail,
      otp: code1,
      otp_token: otpReq1.json.otp_token
    });
    assert.strictEqual(ver1.status, 200);
    assert.strictEqual(ver1.json.session.section, 'BSCS-4A');

    // 2. Update section via /api/student/profile/update to BSAI-5B
    const updRes = await request('POST', '/api/student/profile/update', {
      student_id: stdId,
      full_name: 'Section Persistence Student',
      email: stdEmail,
      section: 'BSAI-5B',
      department: 'Artificial Intelligence'
    });
    assert.strictEqual(updRes.status, 200);
    assert.strictEqual(updRes.json.student.section, 'BSAI-5B');
    assert(updRes.json.student.section_updated_at, 'section_updated_at should be recorded');

    const profRes = await request('GET', `/api/student/profile?student_id=${encodeURIComponent(stdId)}`);
    assert.strictEqual(profRes.status, 200);
    assert.strictEqual(profRes.json.is_fallback, false, 'Known student should not be marked fallback');
    assert.strictEqual(profRes.json.student.section, 'BSAI-5B', 'GET /api/student/profile retains BSAI-5B');

    const db2 = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    assert.strictEqual(db2.active_sessions[stdId].section, 'BSAI-5B', 'Active session section updated to BSAI-5B');
    assert.strictEqual(db2.active_sessions[stdId].class_section, 'BSAI-5B', 'Active session class_section synced to BSAI-5B');
    console.log('✅ PASSED: Profile update persists BSAI-5B in students & active_sessions.');

    // 3. Logout and re-login (even if stale client sends default BSCS-4A without newer timestamp)
    console.log('\n[TEST 2] Re-login via OTP preserves BSAI-5B even if client login payload carries stale default BSCS-4A...');
    const logoutRes = await request('POST', '/api/student/logout', {
      student_id: stdId,
      session_token: ver1.json.session.session_token
    });
    assert.strictEqual(logoutRes.status, 200);

    // Wait 1.1s or reset cooldown bucket? Wait: server rate limit / resend cooldown is 60s for same email!
    // Clear OTP cooldown in DB for isolated re-login test (same server process uses disk DB directly)
    const dbClear = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    if (dbClear.otps && dbClear.otps[stdEmail]) {
      delete dbClear.otps[stdEmail];
      fs.writeFileSync(DB_PATH, JSON.stringify(dbClear, null, 2), 'utf8');
      if (fs.existsSync(FRONTEND_DB_PATH)) fs.writeFileSync(FRONTEND_DB_PATH, JSON.stringify(dbClear, null, 2), 'utf8');
    }

    const otpReq2 = await request('POST', '/api/auth/request-otp', {
      email: stdEmail,
      section: 'BSCS-4A', // stale default must NOT override stored BSAI-5B
      is_registration: false
    });
    assert.strictEqual(otpReq2.status, 200);
    assert.strictEqual(otpReq2.json.student.section, 'BSAI-5B', 'request-otp must preserve BSAI-5B instead of reverting to BSCS-4A');

    const db3 = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    const code2 = otpReq2.json.simulated_otp || db3.otps?.[stdEmail]?.code;
    assert(code2, 'Second OTP code generated');

    const ver2 = await request('POST', '/api/auth/verify-otp', {
      email: stdEmail,
      otp: code2,
      otp_token: otpReq2.json.otp_token
    });
    assert.strictEqual(ver2.status, 200);
    assert.strictEqual(ver2.json.session.section, 'BSAI-5B', 'verify-otp session keeps BSAI-5B');
    assert.strictEqual(ver2.json.student.section, 'BSAI-5B', 'verify-otp student keeps BSAI-5B');
    console.log('✅ PASSED: Re-login keeps BSAI-5B and refuses stale BSCS-4A revert.');

    // 4. Cold/unknown student profile lookup marks is_fallback: true and newer client section timestamp heals server
    console.log('\n[TEST 3] Fallback profile flags is_fallback: true & newer client timestamp heals cold container...');
    const fallbackProf = await request('GET', `/api/student/profile?student_id=UNKNOWN-${uid}`);
    assert.strictEqual(fallbackProf.status, 200);
    assert.strictEqual(fallbackProf.json.is_fallback, true, 'Missing student returns is_fallback: true');
    assert.strictEqual(fallbackProf.json.student.is_fallback, true, 'Missing student object carries is_fallback: true');

    const dbClear2 = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    if (dbClear2.otps && dbClear2.otps[stdEmail]) {
      delete dbClear2.otps[stdEmail];
      fs.writeFileSync(DB_PATH, JSON.stringify(dbClear2, null, 2), 'utf8');
      if (fs.existsSync(FRONTEND_DB_PATH)) fs.writeFileSync(FRONTEND_DB_PATH, JSON.stringify(dbClear2, null, 2), 'utf8');
    }
    const releaseRes = await request('POST', '/api/student/logout', { student_id: stdId });
    assert.strictEqual(releaseRes.status, 200);

    const newerTs = new Date(Date.now() + 60000).toISOString();
    const otpReq3 = await request('POST', '/api/auth/request-otp', {
      email: stdEmail,
      section: 'BSCS-6C',
      section_updated_at: newerTs,
      is_registration: false
    });
    assert.strictEqual(otpReq3.status, 200);
    assert.strictEqual(otpReq3.json.student.section, 'BSCS-6C', 'Strictly newer client section heals server record');
    console.log('✅ PASSED: Cold fallback flag and timestamp healing work properly.');

    // 5. Frontend HTML/JS verification
    console.log('\n[TEST 4] Verifying frontend section persistence & no-revert guards...');
    const html = fs.readFileSync(STUDENT_PORTAL_PATH, 'utf8');
    assert(html.includes('function getCachedStudentProfileRecord('), 'Includes shared cached profile lookup helper');
    assert(html.includes('function applyStudentProfileToUI('), 'Includes applyStudentProfileToUI helper');
    assert(html.includes('id="studentSectionInput" class="split-input-control" placeholder="e.g. BSCS-4A"'), 'studentSectionInput has placeholder e.g. BSCS-4A');
    assert(!html.includes('id="studentSectionInput" class="split-input-control" placeholder="BSCS-4A"\n                      value="BSCS-4A"'), 'studentSectionInput has no hardcoded value');
    assert(html.includes('id="studentDeptInput" class="split-input-control" placeholder="e.g. Computer Science"'), 'studentDeptInput has placeholder e.g. Computer Science');
    assert(html.includes('studentSession.section_updated_at ='), 'Tracks section_updated_at across login & profile saves');
    assert(html.includes('if (isFallback)'), 'initCandidateDashboard guards against fallback BSCS-4A overwrite');
    assert(html.includes('if (!isFallback)'), 'openStudentProfileModal guards against fallback BSCS-4A overwrite');
    console.log('✅ PASSED: Frontend student_portal.html section persistence verified.');

    console.log('\n================================================================');
    console.log('🏁 ALL SECTION PERSISTENCE TESTS PASSED!');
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
