const assert = require('assert');
const fs = require('fs');
const path = require('path');
const http = require('http');

function httpReq(method, reqPath, body = null) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const headers = {};
    if (payload) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    }
    const req = http.request({
      hostname: 'localhost',
      port: 3000,
      path: reqPath,
      method,
      headers
    }, res => {
      let data = '';
      res.on('data', c => data += c);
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
  console.log('================================================================');
  console.log('🧪 TESTING UI CLEANUP, ANTI-FLICKER PERSISTENCE & SYNC-STATE');
  console.log('================================================================');

  const html = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'teacher_portal.html'), 'utf8');
  const serverJs = fs.readFileSync(path.join(__dirname, '..', 'backend', 'server.js'), 'utf8');

  // 1. Marked Submissions button removed from Exam Workspace topActionsEl
  const workspaceSectionMatch = html.match(/else if \(viewName === 'workspace'\) \{([\s\S]*?)else if \(viewName === 'builder'\)/);
  assert(workspaceSectionMatch, 'Could not locate workspace topActionsEl block');
  assert(!workspaceSectionMatch[1].includes('📋 Submissions'), 'Marked Submissions button must be removed from Exam Workspace toolbar');
  assert(!workspaceSectionMatch[1].includes('viewCurrentClassSubjectSubmissions()'), 'viewCurrentClassSubjectSubmissions button must be removed from workspace toolbar');
  assert(workspaceSectionMatch[1].includes('createNewExamDraftForActiveSubject()'), 'New Exam Draft button should remain in workspace toolbar');

  // 1b. Other marked UI sections removed
  assert(!html.includes('id="surveillanceClassFilter"'), 'Marked surveillance class filter dropdown must be removed');
  assert(!html.includes('id="filterChip_all"'), 'Marked surveillance filter chips must be removed');
  const builderToolbarMatch = html.match(/else if \(viewName === 'builder'\) \{([\s\S]*?)\n\s*\}\n\s*\}/);
  assert(builderToolbarMatch && !builderToolbarMatch[1].includes('saveExamConfiguration()'), 'Duplicate Save Exam Configuration button in builder top toolbar must be removed');
  const subLabsTopMatch = html.match(/else if \(viewName === 'labs'\) \{([\s\S]*?)renderSubmissionsLabs\(\);/);
  assert(subLabsTopMatch && !subLabsTopMatch[1].includes('Export Master Cumulative Gradebook'), 'Duplicate Export Master Cumulative button in subTopDynamicActions must be removed');
  const subLabsBodyMatch = html.match(/function renderSubmissionsLabs\(\) \{([\s\S]*?)function filterSubmissionsLabs/);
  assert(subLabsBodyMatch && !subLabsBodyMatch[1].includes('Back to Subjects'), 'Duplicate Back to Subjects button in subLabsHeaderActions must be removed');
  assert(subLabsBodyMatch && !subLabsBodyMatch[1].includes('+ Configure New Assessment'), 'Marked + Configure New Assessment button in empty state must be removed');
  console.log('✓ All 5 marked UI sections verified removed cleanly');

  // 2. Client-side anti-flicker persistence & tombstoning checks
  const requiredTokens = [
    'lastTeacherMutationTs',
    'persistCustomQuiz',
    'tombstoneDeletedQuiz',
    'persistCustomLab',
    'tombstoneDeletedLab',
    'applyQuizAndLabPersistence',
    'reconcileServerStateIfNeeded',
    'nigraan_custom_quizzes',
    'nigraan_excluded_quizzes',
    'nigraan_custom_labs',
    'nigraan_excluded_labs',
    '/api/teacher/sync-state',
    "cache: 'no-store'"
  ];
  requiredTokens.forEach(tok => {
    assert(html.includes(tok), `Missing token in teacher_portal.html: ${tok}`);
  });
  console.log('✓ All client-side quiz/lab persistence, tombstoning, and sync helpers present');

  // 3. Script syntax check across all <script> tags
  const scriptRegex = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  let scriptIndex = 1;
  while ((match = scriptRegex.exec(html)) !== null) {
    new Function(match[1]);
    scriptIndex++;
  }
  console.log(`✓ All ${scriptIndex - 1} script blocks in teacher_portal.html have valid JavaScript syntax`);

  // 4. Zero Urdu check
  assert(!/[\u0600-\u06FF]/.test(html), 'Found unexpected Urdu characters in teacher_portal.html');
  assert(!/[\u0600-\u06FF]/.test(serverJs), 'Found unexpected Urdu characters in backend/server.js');
  console.log('✓ Zero Urdu characters verified in both files');

  // 5. Server no-store headers & /api/teacher/sync-state reconciliation checks
  const dashRes = await httpReq('GET', '/api/teacher/dashboard-data');
  assert.strictEqual(dashRes.status, 200);
  assert((dashRes.headers['cache-control'] || '').includes('no-store'), 'API responses must include Cache-Control: no-store');
  console.log('✓ API responses enforce Cache-Control: no-store');

  const testQuizId = 'QUIZ-SYNC-VERIFY-999';
  const testLabId = 'LAB-SYNC-VERIFY-999';
  const nowIso = new Date().toISOString();

  // Sync custom quiz & lab onto server via /api/teacher/sync-state
  const syncAddRes = await httpReq('POST', '/api/teacher/sync-state', {
    custom_quizzes: [{
      id: testQuizId,
      title: 'COC-31: DS Verification Quiz',
      course_code: 'COC-31 (BSCS-3A)',
      class_section: 'BSCS-3A',
      access_code: '838374',
      duration_minutes: 60,
      questions: [{ id: 1, type: 'coding', marks: 10, question: 'Implement Stack' }],
      updated_at: nowIso
    }],
    custom_labs: [{
      id: testLabId,
      lab_number: 'Lab 99',
      title: 'Sync Verification Lab',
      course_code: 'COC-31',
      class_section: 'BSCS-3A',
      duration_minutes: 90,
      questions: [],
      updated_at: nowIso
    }]
  });
  assert(syncAddRes.status === 200 && syncAddRes.data.success, 'sync-state failed when syncing custom quiz & lab');

  const afterAddDash = await httpReq('GET', '/api/teacher/dashboard-data');
  const syncedQuiz = (afterAddDash.data.quizzes || []).find(q => q.id === testQuizId);
  const syncedLab = (afterAddDash.data.labs || []).find(l => l.id === testLabId);
  assert(syncedQuiz && syncedQuiz.questions.length === 1, 'Synced quiz missing from dashboard-data');
  assert(syncedLab, 'Synced lab missing from dashboard-data');
  console.log('✓ /api/teacher/sync-state successfully reconciled custom quiz and lab');

  // Verify tombstoning through /api/teacher/sync-state
  const syncDelRes = await httpReq('POST', '/api/teacher/sync-state', {
    excluded_quizzes: [testQuizId],
    excluded_labs: [testLabId]
  });
  assert(syncDelRes.status === 200 && syncDelRes.data.success, 'sync-state failed when applying tombstones');

  const afterDelDash = await httpReq('GET', '/api/teacher/dashboard-data');
  assert(!(afterDelDash.data.quizzes || []).some(q => q.id === testQuizId), 'Tombstoned quiz should not appear in dashboard-data');
  assert(!(afterDelDash.data.labs || []).some(l => l.id === testLabId), 'Tombstoned lab should not appear in dashboard-data');
  console.log('✓ /api/teacher/sync-state tombstoned deleted quiz & lab permanently');

  // Verify recreating same quiz ID via /api/quiz/save un-excludes, then /api/quiz/delete re-excludes
  const recreateRes = await httpReq('POST', '/api/quiz/save', {
    id: testQuizId,
    title: 'Re-created Quiz',
    course_code: 'COC-31',
    class_section: 'BSCS-3A',
    duration_minutes: 45,
    access_code: '112233',
    questions: []
  });
  assert(recreateRes.status === 200 && recreateRes.data.success, 'Re-creating previously tombstoned quiz via /api/quiz/save failed');

  const afterRecreate = await httpReq('GET', '/api/teacher/dashboard-data');
  assert((afterRecreate.data.quizzes || []).some(q => q.id === testQuizId), 'Re-created quiz should be visible again');

  const delFinalRes = await httpReq('POST', '/api/quiz/delete', { quiz_id: testQuizId });
  assert(delFinalRes.status === 200 && delFinalRes.data.success, 'Deleting test quiz failed');

  const afterFinalDel = await httpReq('GET', '/api/teacher/dashboard-data');
  assert(!(afterFinalDel.data.quizzes || []).some(q => q.id === testQuizId), 'Final deleted quiz still present');
  console.log('✓ Quiz save -> delete -> tombstone -> un-exclude -> delete lifecycle verified');

  // Clean up test tombstones from DB file so repo stays pristine
  const dbPath = path.join(__dirname, '..', 'backend', 'nigraan_database.json');
  const dbData = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
  dbData.excluded_quizzes = (dbData.excluded_quizzes || []).filter(id => id !== testQuizId);
  dbData.excluded_labs = (dbData.excluded_labs || []).filter(id => id !== testLabId);
  fs.writeFileSync(dbPath, JSON.stringify(dbData, null, 2), 'utf8');
  const feDbPath = path.join(__dirname, '..', 'frontend', 'backend', 'nigraan_database.json');
  if (fs.existsSync(feDbPath)) {
    fs.writeFileSync(feDbPath, JSON.stringify(dbData, null, 2), 'utf8');
  }

  console.log('ALL ANTI-FLICKER & UI TESTS PASSED!');
}

runTests().catch(err => {
  console.error('❌ TEST FAILED:', err);
  process.exit(1);
});
