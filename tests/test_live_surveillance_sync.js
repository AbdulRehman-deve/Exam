const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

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
  console.log('=== Running Live Surveillance Sync, Deduplication & Design Test Suite ===');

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
    // PART 1: Serverless Cross-Container Live Session + Submission Cloud Sync
    // -------------------------------------------------------------------------
    console.log('\n[TEST 1] Verifying live active_sessions + submissions persist across sibling Vercel containers without flickering to 0...');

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
          if (!prefix || k.startsWith(prefix)) {
            blobs.push({ pathname: k, uploadedAt: v.uploadedAt });
          }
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

    const ts = Date.now();
    const teacherEmail = `hamid.surv.${ts}@ntu.edu.pk`;
    const teacherUser = `hamid_surv_${ts}`;
    const studentId = `25-NTU-CS-FL-9001`;
    const quizId = `QUIZ-SURV-${ts}`;
    const accessCode = `SV${String(ts).slice(-4)}`;

    // Boot Container 1
    clearServerCache();
    const apiC1 = require(path.join(ROOT, 'frontend', 'api', 'index.js'));
    const srvC1 = http.createServer(apiC1);
    await new Promise(r => srvC1.listen(0, '127.0.0.1', r));
    const c1Url = `http://127.0.0.1:${srvC1.address().port}`;

    let srvC2 = null;
    try {
      const saveQuizRes = await makeReq(c1Url, 'POST', '/api?__api_path=quiz/save', {
        id: quizId,
        title: 'Lab Evaluation 01: Surveillance Test',
        course_code: 'CS-201',
        class_section: 'BSCS-4A',
        access_code: accessCode,
        teacher_name: 'Dr. Hamid Ali',
        teacher_username: teacherUser,
        teacher_email: teacherEmail,
        duration_minutes: 30,
        questions: [{ id: 'Q1', type: 'theory', title: 'Explain Pointers', marks: 10 }]
      });
      assert.strictEqual(saveQuizRes.status, 200, 'Quiz save should succeed');

      // Student unlocks exam on Container 1
      const unlockRes = await makeReq(c1Url, 'POST', '/api?__api_path=quiz/verify-access-code', {
        access_code: accessCode,
        student_id: studentId,
        student_name: 'Abdul Rehman',
        student_email: 'abdul.test@ntu.edu.pk',
        student_section: 'BSCS-4A'
      });
      assert.strictEqual(unlockRes.status, 200, 'Student unlock should succeed');

      // Student logs a violation heartbeat on Container 1
      const hbRes = await makeReq(c1Url, 'POST', '/api?__api_path=session/heartbeat', {
        student_id: studentId,
        student_name: 'Abdul Rehman',
        email: 'abdul.test@ntu.edu.pk',
        quiz_id: quizId,
        access_code: accessCode,
        in_exam: true,
        exam_status: 'IN_PROGRESS',
        violation_type: 'TAB_SWITCH',
        violation_description: 'Window blur event'
      });
      assert.strictEqual(hbRes.status, 200);
      assert.strictEqual(hbRes.data.violations_count, 1);

      // Boot Container 2 (cold container wiping /tmp to prove Cloud Blob holds live sessions!)
      if (fs.existsSync(tmpDbPath)) fs.unlinkSync(tmpDbPath);
      clearServerCache();
      const apiC2 = require(path.join(ROOT, 'frontend', 'api', 'index.js'));
      srvC2 = http.createServer(apiC2);
      await new Promise(r => srvC2.listen(0, '127.0.0.1', r));
      const c2Url = `http://127.0.0.1:${srvC2.address().port}`;

      // Routine dashboard poll WITHOUT &sync=1 must STILL see the live session on Container 2!
      const pollC2_live = await makeReq(
        c2Url,
        'GET',
        `/api?__api_path=teacher/dashboard-data&teacher_email=${encodeURIComponent(teacherEmail)}&teacher_username=${encodeURIComponent(teacherUser)}`
      );
      assert.strictEqual(pollC2_live.status, 200);
      assert.ok(pollC2_live.data.active_sessions[studentId], 'Container 2 must receive live active session from Cloud Blob without flicker to 0');
      assert.strictEqual(pollC2_live.data.active_sessions[studentId].exam_status, 'IN_PROGRESS');
      assert.strictEqual(pollC2_live.data.active_sessions[studentId].violations_count, 1);

      // Student submits paper on Container 1
      const submitRes = await makeReq(c1Url, 'POST', '/api?__api_path=exam/submit', {
        student_id: studentId,
        student_name: 'Abdul Rehman',
        student_email: 'abdul.test@ntu.edu.pk',
        class_section: 'BSCS-4A',
        quiz_id: quizId,
        answers: { Q1: 'Pointers hold memory addresses.' },
        elapsed_seconds: 120,
        duration_seconds: 1800,
        violation_logs: [{ id: 'V1', type: 'TAB_SWITCH', description: 'Window blur', timestamp: new Date().toISOString() }]
      });
      assert.strictEqual(submitRes.status, 200);
      assert.strictEqual(submitRes.data.success, true);

      // Simulate stale post-submit background heartbeat from student portal (both in_exam:false and stale in_exam:true)
      await new Promise(r => setTimeout(r, 30));
      const postSubmitHb1 = await makeReq(c1Url, 'POST', '/api?__api_path=session/heartbeat', {
        student_id: studentId,
        student_name: 'Abdul Rehman',
        quiz_id: quizId,
        access_code: accessCode,
        in_exam: false,
        exam_status: 'IN_PROGRESS'
      });
      assert.strictEqual(postSubmitHb1.status, 200);

      const postSubmitHb2 = await makeReq(c1Url, 'POST', '/api?__api_path=session/heartbeat', {
        student_id: studentId,
        student_name: 'Abdul Rehman',
        quiz_id: quizId,
        access_code: accessCode,
        in_exam: true,
        exam_status: 'IN_PROGRESS'
      });
      assert.strictEqual(postSubmitHb2.status, 200);

      // ForceContainer 2 cache age past 1500ms and poll without &sync=1 -> must see 0 active IN_PROGRESS & 1 submission!
      await new Promise(r => setTimeout(r, 1600));
      const pollC2_after = await makeReq(
        c2Url,
        'GET',
        `/api?__api_path=teacher/dashboard-data&teacher_email=${encodeURIComponent(teacherEmail)}&teacher_username=${encodeURIComponent(teacherUser)}`
      );
      assert.strictEqual(pollC2_after.status, 200);
      assert.strictEqual((pollC2_after.data.submissions || []).length, 1, 'Container 2 must have 1 submitted paper (never flickering to 0)');
      const c2Sess = pollC2_after.data.active_sessions[studentId];
      assert.ok(!c2Sess || c2Sess.in_exam === false && c2Sess.exam_status === 'ONLINE', 'Post-submit heartbeat must never resurrect IN_PROGRESS exam session');

      console.log('✅ PASSED [TEST 1]: Cross-container Cloud Blob sync + zero flicker + post-submit heartbeat guard verified.');
    } finally {
      await new Promise(r => srvC1.close(r));
      if (srvC2) await new Promise(r => srvC2.close(r));
      delete global.__MOCK_BLOB_STORE;
    }

    // -------------------------------------------------------------------------
    // PART 2: Frontend Deduplication, Accurate Unique Turnout & Non-Overlap CSS
    // -------------------------------------------------------------------------
    console.log('\n[TEST 2] Verifying teacher_portal.html single-card deduplication, turnout counting, student heartbeat & CSS...');
    const teacherHtml = fs.readFileSync(path.join(ROOT, 'frontend', 'teacher_portal.html'), 'utf8');
    const teacherCss = fs.readFileSync(path.join(ROOT, 'frontend', 'teacher_portal.css'), 'utf8');
    const studentHtml = fs.readFileSync(path.join(ROOT, 'frontend', 'student_portal.html'), 'utf8');

    // Verify CSS fixes against overlap and ugly ellipsis cutoff
    const wsHeaderBlock = teacherCss.match(/\.ws-header\s*\{[\s\S]*?\}/);
    assert.ok(wsHeaderBlock && /flex-wrap:\s*wrap/.test(wsHeaderBlock[0]), '.ws-header must wrap cleanly so ws-id never overlaps badge');
    const wsValBlock = teacherCss.match(/\.ws-telemetry-val\s*\{[\s\S]*?\}/);
    assert.ok(wsValBlock && !/max-width:\s*190px/.test(wsValBlock[0]) && /white-space:\s*normal/.test(wsValBlock[0]), '.ws-telemetry-val must allow clean wrapping without 190px ellipsis truncation');

    // Verify student_portal heartbeat fixes
    assert.ok(!studentHtml.includes("exam_status: currentQuiz ? 'IN_PROGRESS' : 'ONLINE'"), 'Background student heartbeat must never infer IN_PROGRESS from lingering currentQuiz');
    assert.ok(studentHtml.includes("exam_status: 'ONLINE'"), 'Background student heartbeat must report ONLINE');

    // Execute teacher portal metrics + workstation rendering in a clean VM sandbox
    const scriptMatch = Array.from(teacherHtml.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi))
      .find(m => !/src\s*=/.test(m[1]) && m[2].includes('function renderWorkstations'));
    assert.ok(scriptMatch, 'Inline script must exist in teacher_portal.html');
    const inlineScriptBody = scriptMatch[2];

    const domNodes = {
      statActiveStudents: { innerText: '' },
      statCompletedSubmissions: { innerText: '' },
      statFlaggedStations: { innerText: '' },
      statTotalTurnout: { innerText: '' },
      activeSessionsCountBadge: { innerText: '' },
      statTotalQuestions: { innerText: '' },
      statTotalMarks: { innerText: '' },
      submissionsCountBadge: { innerText: '' },
      labsCountBadge: { innerText: '' },
      labsSidebarCountBadge: { innerText: '' },
      workstationsContainer: { innerHTML: '' },
      noWorkstationsPlaceholder: { style: { display: 'none' } },
      surveillanceClassFilter: { innerHTML: '' },
      countFilterAll: { innerText: '' },
      countFilterInProgress: { innerText: '' },
      countFilterSubmitted: { innerText: '' },
      countFilterClean: { innerText: '' },
      countFilterViolations: { innerText: '' }
    };

    const escapeHtmlFn = (s) => String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

    const extractFn = (name) => {
      const idx = inlineScriptBody.indexOf(`function ${name}(`);
      assert.ok(idx >= 0, `Function ${name} must exist in teacher_portal.html`);
      let depth = 0;
      let startBrace = inlineScriptBody.indexOf('{', idx);
      for (let i = startBrace; i < inlineScriptBody.length; i++) {
        if (inlineScriptBody[i] === '{') depth++;
        else if (inlineScriptBody[i] === '}') {
          depth--;
          if (depth === 0) return inlineScriptBody.slice(idx, i + 1);
        }
      }
      throw new Error(`Unbalanced braces for ${name}`);
    };

    const vmContext = vm.createContext({
      escapeHtml: escapeHtmlFn,
      cleanFacultyName: (n) => String(n || '').toLowerCase().replace(/[^a-z0-9]/g, ''),
      currentTeacher: { username: 'hamid', email: 'hamid@ntu.edu.pk', full_name: 'Dr. Hamid Ali' },
      currentQuiz: { id: 'Q1', title: 'Lab Evaluation 01', questions: [] },
      allQuizzesList: [
        { id: 'Q1', title: 'Lab Evaluation 01', course_code: 'CS-201', access_code: '111111', teacher_username: 'hamid', teacher_email: 'hamid@ntu.edu.pk' },
        { id: 'Q2', title: 'Lab Evaluation 02', course_code: 'CS-201', access_code: '222222', teacher_username: 'hamid', teacher_email: 'hamid@ntu.edu.pk' }
      ],
      academicClassesList: [{ id: 'C1', name: 'BSCS-4A', teacher_email: 'hamid@ntu.edu.pk' }],
      studentsList: [{ student_id: '25-NTU-CS-FL-1002', full_name: 'Abdul Rehman', email: 'abdul@ntu.edu.pk', section: 'BSCS-4A' }],
      activeSessions: {},
      submissionsList: [],
      surveillanceFilter: 'all',
      surveillanceSearch: '',
      surveillanceClassFilter: 'all',
      document: {
        getElementById: (id) => domNodes[id] || null,
        querySelectorAll: () => []
      },
      isQuizOwnedByTeacher: () => true,
      isSubmissionOwnedByTeacher: () => true,
      getTeacherQuizzes: function () { return vmContext.allQuizzesList; },
      getTeacherLabs: () => [],
      Date, Array, Object, Set, Map, Math, String, Number, Boolean, isNaN
    });

    const snippet = [
      extractFn('getTeacherSubmissions'),
      extractFn('isSessionOwnedByTeacher'),
      extractFn('getTeacherActiveSessions'),
      extractFn('renderMetrics'),
      extractFn('updateSurveillanceClassFilterOptions'),
      extractFn('wsSvgIcon'),
      extractFn('renderWorkstations')
    ].join('\n\n');
    vm.runInContext(snippet, vmContext);

    // Case 2A: Same student submitted Q1 at T0 and has a stale active_session for Q1 (matching Screenshot 2 bug!)
    vmContext.submissionsList = [{
      id: 'SUB-1',
      student_id: '25-NTU-CS-FL-1002',
      student_name: 'Abdul Rehman',
      student_email: 'abdul@ntu.edu.pk',
      class_section: 'BSCS-4A',
      quiz_id: 'Q1',
      quiz_title: 'Lab Evaluation 01',
      course_code: 'CS-201',
      access_code: '111111',
      submitted_at: '2026-11-29T07:34:00.000Z',
      violations_count: 3,
      violation_logs: [{ id: 'v1' }, { id: 'v2' }, { id: 'v3' }],
      score: null
    }];
    vmContext.activeSessions = {
      '25-NTU-CS-FL-1002': {
        student_id: '25-NTU-CS-FL-1002',
        student_name: 'Abdul Rehman',
        email: 'abdul@ntu.edu.pk',
        section: 'BSCS-4A',
        quiz_id: 'Q1',
        quiz_title: 'Lab Evaluation 01',
        access_code: '111111',
        started_at: '2026-11-29T07:33:00.000Z',
        exam_status: 'IN_PROGRESS',
        in_exam: false,
        violations_count: 0
      }
    };

    vm.runInContext('renderMetrics(); renderWorkstations();', vmContext);
    assert.strictEqual(domNodes.statActiveStudents.innerText, 0, 'Already-submitted quiz session must NOT count as Taking Paper');
    assert.strictEqual(domNodes.statCompletedSubmissions.innerText, 1, 'Completed Submissions must be 1');
    assert.strictEqual(domNodes.statFlaggedStations.innerText, 1, 'Flagged Workstations must be 1');
    assert.strictEqual(domNodes.statTotalTurnout.innerText, 1, 'Total Candidate Turnout must be 1 (unique candidate), never 2');
    const cardsA = (domNodes.workstationsContainer.innerHTML.match(/class="workstation-card\b/g) || []).length;
    assert.strictEqual(cardsA, 1, 'Exactly 1 workstation card must be rendered for Abdul Rehman (never 2 cards)');
    assert.ok(domNodes.workstationsContainer.innerHTML.includes('3 Violations Recorded'), 'Full violations text must appear without truncation');
    assert.ok(domNodes.workstationsContainer.innerHTML.includes('Pending Evaluation'), 'Full Pending Evaluation text must appear without truncation');

    // Case 2B: Same student submitted Q1 AND is genuinely live taking Q2 -> 1 taking, 1 submitted, Turnout = 1, Cards = 1!
    vmContext.activeSessions = {
      '25-NTU-CS-FL-1002': {
        student_id: '25-NTU-CS-FL-1002',
        student_name: 'Abdul Rehman',
        email: 'abdul@ntu.edu.pk',
        section: 'BSCS-4A',
        quiz_id: 'Q2',
        quiz_title: 'Lab Evaluation 02',
        access_code: '222222',
        started_at: '2026-11-29T08:00:00.000Z',
        exam_status: 'IN_PROGRESS',
        in_exam: true,
        violations_count: 1,
        violation_logs: [{ id: 'va' }]
      }
    };
    vm.runInContext('renderMetrics(); renderWorkstations();', vmContext);
    assert.strictEqual(domNodes.statActiveStudents.innerText, 1, 'Live Q2 must show 1 Taking Paper');
    assert.strictEqual(domNodes.statCompletedSubmissions.innerText, 1, 'Q1 submission still 1');
    assert.strictEqual(domNodes.statFlaggedStations.innerText, 1, 'Unique Flagged Workstations must stay 1 (not double-counted as 2)');
    assert.strictEqual(domNodes.statTotalTurnout.innerText, 1, 'Unique Total Candidate Turnout must stay 1 (not 2)');
    const cardsB = (domNodes.workstationsContainer.innerHTML.match(/class="workstation-card\b/g) || []).length;
    assert.strictEqual(cardsB, 1, 'Even with live + prior submission, strictly 1 unified student card must render');
    assert.ok(domNodes.workstationsContainer.innerHTML.includes('1 Completed Paper'), 'Unified card must reference prior completed submission cleanly');

    console.log('✅ PASSED [TEST 2]: Single-card deduplication, accurate unique turnout & non-truncated UI verified!');
    console.log('\n🎉 ALL LIVE SURVEILLANCE TESTS PASSED SUCCESSFULLY!');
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
