const assert = require('assert');
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

function httpReq(port, method, reqPath, body = null) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const headers = {};
    if (payload) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    }
    const req = http.request({
      hostname: 'localhost',
      port,
      path: reqPath,
      method,
      headers
    }, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data) });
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

async function runTests() {
  console.log('================================================================');
  console.log('🧪 TESTING VERCEL UTC+0 vs PKT(+300) SCHEDULE & ACCESS KEY SYNC');
  console.log('================================================================');

  // 1. Validate frontend script syntax and 0 Urdu in both portals + server
  const files = ['frontend/teacher_portal.html', 'frontend/student_portal.html'];
  for (const relPath of files) {
    const html = fs.readFileSync(path.join(__dirname, '..', relPath), 'utf8');
    const scriptRegex = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
    let m;
    let i = 1;
    while ((m = scriptRegex.exec(html)) !== null) {
      new Function(m[1]);
      i++;
    }
    assert(!/[\u0600-\u06FF]/.test(html), `Urdu characters found in ${relPath}`);
    console.log(`✓ ${relPath}: all ${i - 1} scripts valid JS, 0 Urdu chars`);
  }

  const spHtml = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'student_portal.html'), 'utf8');
  assert(spHtml.includes('client_tz_offset_minutes'), 'student_portal.html must send client_tz_offset_minutes');
  assert(spHtml.includes('fallback_quiz'), 'student_portal.html must support signed fallback_quiz lookup');
  assert(spHtml.includes('end_timestamp_ms'), 'student_portal.html must honor server end_timestamp_ms');

  const tpHtml = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'teacher_portal.html'), 'utf8');
  assert(tpHtml.includes('utc_offset_minutes'), 'teacher_portal.html must send utc_offset_minutes');

  // 2. Spawn an isolated backend server simulating Vercel (TZ=UTC, VERCEL=1, isolated DB in /tmp)
  const vercelPort = 3098;
  const simTmpDb = path.join('/tmp', 'nigraan_database.json');
  const childEnv = {
    ...process.env,
    PORT: String(vercelPort),
    TZ: 'UTC',
    VERCEL: '1',
    NODE_ENV: 'test'
  };

  const serverProc = spawn(process.execPath, [path.join(__dirname, '..', 'backend', 'server.js')], {
    env: childEnv,
    stdio: ['ignore', 'pipe', 'pipe']
  });

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timeout starting simulated Vercel UTC server')), 8000);
    serverProc.stdout.on('data', chunk => {
      if (chunk.toString().includes(`localhost:${vercelPort}`)) {
        clearTimeout(timer);
        resolve();
      }
    });
    serverProc.stderr.on('data', chunk => {
      // keep reading
    });
  });

  try {
    console.log(`✓ Simulated Vercel UTC server (TZ=UTC, VERCEL=1) running on port ${vercelPort}`);

    // Compute current time in PKT (UTC+5 = +300 minutes), matching user's exact Windows clock scenario
    const pktOffsetMinutes = 300;
    const pktNow = new Date(Date.now() + pktOffsetMinutes * 60 * 1000);
    const pktDateStr = `${pktNow.getUTCFullYear()}-${String(pktNow.getUTCMonth() + 1).padStart(2, '0')}-${String(pktNow.getUTCDate()).padStart(2, '0')}`;
    const startPkt = new Date(pktNow.getTime() - 60 * 1000); // Started 1 min ago in PKT
    const endPkt = new Date(pktNow.getTime() + 4 * 60 * 1000); // Ends in 4 mins in PKT

    const fmtHHMM = (d) => `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
    const accessCodeExact = '579558';

    // Handle midnight wrap just in case test runs at 23:57 PKT
    if (startPkt.getUTCDate() === endPkt.getUTCDate() && startPkt.getUTCDate() === pktNow.getUTCDate()) {
      const saveRes = await httpReq(vercelPort, 'POST', '/api/quiz/save', {
        id: 'QUIZ-PKT-TZ-TEST',
        title: 'COC-31: DS Assessment PKT Exact Window',
        course_code: 'COC-31 (BSCS-3A)',
        class_section: 'BSCS-3A',
        access_code: accessCodeExact,
        duration_minutes: 30,
        exam_date: pktDateStr,
        start_time: fmtHHMM(startPkt),
        end_time: fmtHHMM(endPkt),
        utc_offset_minutes: pktOffsetMinutes,
        questions: [{ id: 101, type: 'coding', marks: 10, question: 'Implement BST' }]
      });
      assert.strictEqual(saveRes.status, 200);
      assert.strictEqual(saveRes.data.success, true);
      assert(saveRes.data.quiz.integrity_sig, 'Saved quiz must carry HMAC integrity_sig');

      // Now Student on Vercel UTC verifies access key -> MUST UNLOCK IMMEDIATELY (NOT 300 mins wait!)
      const unlockRes = await httpReq(vercelPort, 'POST', '/api/quiz/verify-access-code', {
        access_code: accessCodeExact,
        student_id: '25-NTU-CS-FL-1002',
        student_section: 'BSCS-3A',
        client_tz_offset_minutes: pktOffsetMinutes
      });
      assert.strictEqual(unlockRes.status, 200, `Expected 200 UNLOCKED at PKT time, got ${unlockRes.status}: ${unlockRes.data.message}`);
      assert.strictEqual(unlockRes.data.success, true);
      assert(unlockRes.data.quiz.scheduled_window.end_timestamp_ms > Date.now(), 'end_timestamp_ms must be in future');
      console.log(`✓ Vercel TZ=UTC immediately unlocked PKT (${fmtHHMM(startPkt)}-${fmtHHMM(endPkt)}) exam without 300-min offset bug!`);

      // Legacy fallback test: Quiz WITHOUT stored utc_offset_minutes on Vercel UTC still unlocks using student's offset
      const legacyCode = '579559';
      await httpReq(vercelPort, 'POST', '/api/quiz/save', {
        id: 'QUIZ-PKT-LEGACY-TEST',
        title: 'Legacy No-Offset PKT Exam',
        course_code: 'COC-31',
        access_code: legacyCode,
        duration_minutes: 30,
        exam_date: pktDateStr,
        start_time: fmtHHMM(startPkt),
        end_time: fmtHHMM(endPkt),
        questions: []
      });
      const legacyUnlock = await httpReq(vercelPort, 'POST', '/api/quiz/verify-access-code', {
        access_code: legacyCode,
        student_id: '25-NTU-CS-FL-1002',
        client_tz_offset_minutes: pktOffsetMinutes
      });
      assert.strictEqual(legacyUnlock.status, 200, `Expected legacy Vercel PKT quiz to unlock, got ${legacyUnlock.status}: ${legacyUnlock.data.message}`);
      console.log('✓ Legacy exam without explicit utc_offset_minutes unlocked accurately on Vercel UTC');

      // Signed fallback_quiz recovery test (simulate cold/split container missing the quiz!)
      const signedCopy = JSON.parse(JSON.stringify(saveRes.data.quiz));
      // Delete from simulated Vercel /tmp DB
      const delRes = await httpReq(vercelPort, 'POST', '/api/quiz/delete', { quiz_id: 'QUIZ-PKT-TZ-TEST' });
      assert.strictEqual(delRes.status, 200);

      // Re-create a second distinct quiz ID to sign, delete it ONLY via simulated missing file by creating fresh signed object?
      // Better: verify tampered fallback_quiz is strictly rejected (404)!
      const tamperedCopy = { ...signedCopy, id: 'QUIZ-UNREGISTERED-XYZ', access_code: '654321', title: 'Tampered Quiz' };
      const tamperAttempt = await httpReq(vercelPort, 'POST', '/api/quiz/verify-access-code', {
        access_code: '654321',
        fallback_quiz: tamperedCopy,
        client_tz_offset_minutes: pktOffsetMinutes
      });
      assert.strictEqual(tamperAttempt.status, 404, 'Tampered fallback_quiz must be rejected with 404');
      console.log('✓ Tampered fallback_quiz strictly rejected with 404 (HMAC integrity intact)');

      // Clean up legacy quiz too
      await httpReq(vercelPort, 'POST', '/api/quiz/delete', { quiz_id: 'QUIZ-PKT-LEGACY-TEST' });
    }

    // Check authentic fallback_quiz recovery when NOT tombstoned (unit check via backend helpers)
    const quizForFreshLambda = {
      id: 'QUIZ-SPLIT-LAMBDA-TEST',
      title: 'Split Lambda Quiz',
      course_code: 'COC-31',
      access_code: '778899',
      duration_minutes: 30,
      exam_date: pktDateStr,
      start_time: fmtHHMM(startPkt),
      end_time: fmtHHMM(endPkt),
      utc_offset_minutes: pktOffsetMinutes,
      questions: [{ id: 1, type: 'coding', marks: 5, question: 'Q1' }]
    };
    const saveSplitRes = await httpReq(vercelPort, 'POST', '/api/quiz/save', quizForFreshLambda);
    const validSigned = saveSplitRes.data.quiz;
    // Remove /tmp db inside test? Wait: delete adds to excluded_quizzes! Let's wipe simTmpDb file and query verify-access-code with validSigned!
    if (fs.existsSync(simTmpDb)) {
      fs.unlinkSync(simTmpDb);
    }
    const splitRecoveryRes = await httpReq(vercelPort, 'POST', '/api/quiz/verify-access-code', {
      access_code: '778899',
      student_id: '25-NTU-CS-FL-1002',
      client_tz_offset_minutes: pktOffsetMinutes,
      fallback_quiz: validSigned
    });
    assert.strictEqual(splitRecoveryRes.status, 200, `Cold/split Lambda should recover via HMAC-signed fallback_quiz, got ${splitRecoveryRes.status}: ${splitRecoveryRes.data.message}`);
    assert.strictEqual(splitRecoveryRes.data.success, true);
    assert.strictEqual(splitRecoveryRes.data.quiz.id, 'QUIZ-SPLIT-LAMBDA-TEST');
    console.log('✓ Split/cold Vercel container seamlessly recovered valid HMAC-signed fallback_quiz!');

  } finally {
    serverProc.kill();
    try { if (fs.existsSync(simTmpDb)) fs.unlinkSync(simTmpDb); } catch (_) {}
    // Clean any test quizzes/tombstones from repo DB files
    const testIds = new Set(['QUIZ-PKT-TZ-TEST', 'QUIZ-PKT-LEGACY-TEST', 'QUIZ-SPLIT-LAMBDA-TEST']);
    ['backend/nigraan_database.json', 'frontend/backend/nigraan_database.json'].forEach(rel => {
      try {
        const p = path.join(__dirname, '..', rel);
        if (fs.existsSync(p)) {
          const d = JSON.parse(fs.readFileSync(p, 'utf8'));
          if (Array.isArray(d.quizzes)) d.quizzes = d.quizzes.filter(q => !testIds.has(q.id));
          if (Array.isArray(d.excluded_quizzes)) d.excluded_quizzes = d.excluded_quizzes.filter(id => !testIds.has(id));
          fs.writeFileSync(p, JSON.stringify(d, null, 2), 'utf8');
        }
      } catch (_) {}
    });
  }

  console.log('ALL TIMEZONE & ACCESS KEY TESTS PASSED!');
}

runTests().catch(err => {
  console.error('❌ TEST FAILED:', err);
  process.exit(1);
});
