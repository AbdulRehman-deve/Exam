const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

function makeReq(baseUrl, method, urlPath, body = null) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(baseUrl + urlPath);
    const req = http.request({
      hostname: parsed.hostname,
      port: parsed.port,
      path: parsed.pathname + parsed.search,
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {}
    }, res => {
      let raw = '';
      res.on('data', chunk => { raw += chunk; });
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(raw || '{}') });
        } catch (e) {
          resolve({ status: res.statusCode, data: raw });
        }
      });
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function runTests() {
  console.log('=== Running Single-OTP Dispatch & Anti-Duplicate Email Test Suite ===');

  const tmpDbPath = path.join('/tmp', 'nigraan_database.json');
  const localDbPath = path.join(ROOT, 'backend', 'nigraan_database.json');
  const frontendDbPath = path.join(ROOT, 'frontend', 'backend', 'nigraan_database.json');

  const backups = {
    tmp: fs.existsSync(tmpDbPath) ? fs.readFileSync(tmpDbPath, 'utf8') : null,
    local: fs.existsSync(localDbPath) ? fs.readFileSync(localDbPath, 'utf8') : null,
    frontend: fs.existsSync(frontendDbPath) ? fs.readFileSync(frontendDbPath, 'utf8') : null
  };

  const prevVercel = process.env.VERCEL;
  const prevMongoUri = process.env.MONGO_URI;

  try {
    // -------------------------------------------------------------------------
    // PART 1: Verify Frontend Teacher & Student Portals Have Single Submit Guard
    // -------------------------------------------------------------------------
    console.log('\n[TEST 1] Verifying frontend form does NOT double-bind submit handlers...');
    const teacherHtml = fs.readFileSync(path.join(ROOT, 'frontend', 'teacher_portal.html'), 'utf8');
    const studentHtml = fs.readFileSync(path.join(ROOT, 'frontend', 'student_portal.html'), 'utf8');

    const onsubmitTriggers = (teacherHtml.match(/onsubmit=["'][^"']*handleTeacherAuthSubmit/g) || []).length;
    assert.strictEqual(onsubmitTriggers, 1, `Expected strictly 1 inline onsubmit calling handleTeacherAuthSubmit, found ${onsubmitTriggers}`);
    assert.ok(!/addEventListener\(\s*['"]submit['"][\s\S]{0,200}handleTeacherAuthSubmit/.test(teacherHtml), 'Must NOT bind duplicate addEventListener submit handler calling handleTeacherAuthSubmit');
    assert.ok(teacherHtml.includes('isTeacherAuthSubmitting'), 'Teacher portal must lock in-flight handleTeacherAuthSubmit calls');
    assert.ok(teacherHtml.includes('isTeacherOtpResending'), 'Teacher portal must lock in-flight resend calls');
    assert.ok(teacherHtml.includes('isTeacherOtpVerifying'), 'Teacher portal must lock in-flight OTP verification calls');
    assert.ok(teacherHtml.includes('isTeacherForgotSending'), 'Teacher portal must lock in-flight forgot-password calls');
    assert.ok(teacherHtml.includes("otpStepEl.style.display !== 'none'"), 'Pressing Enter on Step 2 must verify OTP instead of re-sending OTP');
    assert.ok(studentHtml.includes('isStudentOtpRequesting'), 'Student portal must lock in-flight OTP requests');
    console.log('✅ PASSED [TEST 1]: Frontend single-submission & in-flight locks verified.');

    // -------------------------------------------------------------------------
    // PART 2: Backend Concurrent Request-OTP Sends Strictly ONE Email (Zero Duplicate)
    // -------------------------------------------------------------------------
    console.log('\n[TEST 2] Firing concurrent /api/teacher/request-otp requests & verifying strictly 1 email sent...');

    const mockBlobMap = new Map();
    global.__MOCK_BLOB_STORE = {
      put: async (pathname, body) => {
        const now = new Date().toISOString();
        mockBlobMap.set(pathname, { body: String(body), uploadedAt: now });
        return { pathname, uploadedAt: now, url: `https://mock.private.blob/${pathname}` };
      },
      get: async (pathname) => {
        if (!mockBlobMap.has(pathname)) return null;
        const entry = mockBlobMap.get(pathname);
        return {
          statusCode: 200,
          stream: new ReadableStream({
            start(c) {
              c.enqueue(Buffer.from(entry.body, 'utf8'));
              c.close();
            }
          }),
          blob: { contentType: 'application/json' }
        };
      },
      list: async ({ prefix } = {}) => {
        const blobs = [];
        for (const [k, v] of mockBlobMap.entries()) {
          if (!prefix || k.startsWith(prefix)) blobs.push({ pathname: k, uploadedAt: v.uploadedAt });
        }
        return { blobs, hasMore: false };
      },
      del: async (paths) => {
        (Array.isArray(paths) ? paths : [paths]).forEach(p => mockBlobMap.delete(p));
      }
    };

    process.env.VERCEL = '1';
    delete process.env.MONGO_URI;
    if (fs.existsSync(tmpDbPath)) fs.unlinkSync(tmpDbPath);

    const clearServerCache = () => {
      Object.keys(require.cache).forEach(k => {
        if (k.includes('frontend\\backend\\server.js') || k.includes('frontend/backend/server.js') ||
            k.includes('frontend\\api\\') || k.includes('frontend/api/')) {
          delete require.cache[k];
        }
      });
    };

    clearServerCache();
    const apiC1 = require(path.join(ROOT, 'frontend', 'api', 'index.js'));
    const srvC1 = http.createServer(apiC1);
    await new Promise(r => srvC1.listen(0, '127.0.0.1', r));
    const c1Url = `http://127.0.0.1:${srvC1.address().port}`;

    let srvC2 = null;
    try {
      await makeReq(c1Url, 'POST', '/api?__api_path=test/mock-smtp', { mode: 'success', delay_ms: 150 });

      const ts = Date.now();
      const email = `single.otp.${ts}@university.edu.pk`;
      const regBody = {
        full_name: 'Prof. Tariq Mahmood',
        email,
        username: email,
        department: 'Computer Science',
        password: 'ValidPass2026!',
        confirm_password: 'ValidPass2026!'
      };

      // Baseline sent email count
      const mailBefore = await makeReq(c1Url, 'GET', '/api?__api_path=test/mock-emails');
      const countBefore = Array.isArray(mailBefore.data.emails)
        ? mailBefore.data.emails.filter(m => m.to === email).length
        : 0;

      // Fire TWO concurrent POSTs simultaneously (simulating double-submit race)
      const [r1, r2] = await Promise.all([
        makeReq(c1Url, 'POST', '/api?__api_path=teacher/request-otp', regBody),
        makeReq(c1Url, 'POST', '/api?__api_path=teacher/request-otp', regBody)
      ]);
      assert.strictEqual(r1.status, 200);
      assert.strictEqual(r2.status, 200);
      assert.strictEqual(r1.data.simulated_code, r2.data.simulated_code, 'Coalesced request must return the exact same OTP without regenerating a second one');
      assert.strictEqual(r1.data.otp_token, r2.data.otp_token, 'Coalesced request must share the exact same signed otp_token');

      const mailAfterConcurrent = await makeReq(c1Url, 'GET', '/api?__api_path=test/mock-emails');
      const sentAfterConcurrent = (mailAfterConcurrent.data.emails || []).filter(m => m.to === email);
      assert.strictEqual(sentAfterConcurrent.length - countBefore, 1, `Expected STRICTLY 1 email for concurrent requests, got ${sentAfterConcurrent.length - countBefore}`);

      // Verify sequential repeat within cooldown is blocked even on a second cold Vercel container!
      if (fs.existsSync(tmpDbPath)) fs.unlinkSync(tmpDbPath);
      clearServerCache();
      const apiC2 = require(path.join(ROOT, 'frontend', 'api', 'index.js'));
      srvC2 = http.createServer(apiC2);
      await new Promise(r => srvC2.listen(0, '127.0.0.1', r));
      const c2Url = `http://127.0.0.1:${srvC2.address().port}`;
      await makeReq(c2Url, 'POST', '/api?__api_path=test/mock-smtp', { mode: 'success' });

      const r3 = await makeReq(c2Url, 'POST', '/api?__api_path=teacher/request-otp', regBody);
      assert.strictEqual(r3.status, 429, 'Second Vercel container must enforce 20s cooldown via Cloud Blob');

      const mailAfterCooldownCheck = await makeReq(c2Url, 'GET', '/api?__api_path=test/mock-emails');
      const sentOnContainer2 = (mailAfterCooldownCheck.data.emails || []).filter(m => m.to === email).length;
      assert.strictEqual(sentOnContainer2, 0, 'Container 2 must dispatch 0 emails while cooldown is active');

      // Also verify completing registration still succeeds cleanly with the single dispatched OTP
      const regDone = await makeReq(c2Url, 'POST', '/api?__api_path=teacher/register', {
        ...regBody,
        otp: r1.data.simulated_code,
        otp_token: r1.data.otp_token,
        require_otp: true
      });
      assert.strictEqual(regDone.status, 200);
      assert.strictEqual(regDone.data.success, true);

      // Verify concurrent student OTP requests ALSO dispatch strictly 1 email
      const stuEmail = `stu.single.${ts}@university.edu.pk`;
      const stuBody = {
        student_id: `25-NTU-${String(ts).slice(-4)}`,
        full_name: 'Student Single',
        email: stuEmail,
        section: 'BSCS-4A',
        is_registration: true
      };
      const [s1, s2] = await Promise.all([
        makeReq(c1Url, 'POST', '/api?__api_path=auth/request-otp', stuBody),
        makeReq(c1Url, 'POST', '/api?__api_path=auth/request-otp', stuBody)
      ]);
      assert.strictEqual(s1.status, 200);
      assert.strictEqual(s2.status, 200);
      assert.strictEqual(s1.data.otp_token, s2.data.otp_token, 'Concurrent student OTP requests must coalesce');

      const mailAfterStu = await makeReq(c1Url, 'GET', '/api?__api_path=test/mock-emails');
      const stuEmailsSent = (mailAfterStu.data.emails || []).filter(m => m.to === stuEmail).length;
      assert.strictEqual(stuEmailsSent, 1, `Expected strictly 1 student OTP email, got ${stuEmailsSent}`);

      console.log('✅ PASSED [TEST 2]: Concurrent OTP coalescing + cross-container cooldown strictly capped dispatch at 1 email.');
    } finally {
      await new Promise(r => srvC1.close(r));
      if (srvC2) await new Promise(r => srvC2.close(r));
      delete global.__MOCK_BLOB_STORE;
    }

    console.log('\n🎉 ALL SINGLE-OTP DISPATCH TESTS PASSED!');
  } finally {
    if (prevVercel === undefined) delete process.env.VERCEL; else process.env.VERCEL = prevVercel;
    if (prevMongoUri === undefined) delete process.env.MONGO_URI; else process.env.MONGO_URI = prevMongoUri;
    const restoreFile = (p, content) => {
      if (content === null) {
        if (fs.existsSync(p)) fs.unlinkSync(p);
      } else {
        fs.writeFileSync(p, content, 'utf8');
      }
    };
    restoreFile(tmpDbPath, backups.tmp);
    restoreFile(localDbPath, backups.local);
    restoreFile(frontendDbPath, backups.frontend);
  }
}

runTests().catch(err => {
  console.error('❌ Test Failed:', err);
  process.exit(1);
});
