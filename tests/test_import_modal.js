const { readAsset, findAsset } = require('./test_helper');
const http = require('http');
const assert = require('assert');
const fs = require('fs');

function request(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request({
      hostname: 'localhost',
      port: 3000,
      path: path,
      method: method,
      headers: {
        'Content-Type': 'application/json',
        ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {})
      }
    }, res => {
      let raw = '';
      res.on('data', chunk => raw += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(raw) });
        } catch (e) {
          resolve({ status: res.statusCode, raw });
        }
      });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

async function runTests() {
  console.log('🧪 Starting Import Modal & Question Bank Verification Tests...');

  // 1. Verify GET /api/question-bank?limit=all returns questions
  const qbRes = await request('GET', '/api/question-bank?limit=all');
  assert.strictEqual(qbRes.status, 200, 'Question bank endpoint should return 200');
  assert.strictEqual(qbRes.body.success, true, 'Question bank response should be success');
  assert.ok(Array.isArray(qbRes.body.questions), 'questions should be an array');
  assert.ok(qbRes.body.questions.length > 0, 'questions array should not be empty');
  console.log(`✓ /api/question-bank?limit=all returned ${qbRes.body.questions.length} questions`);

  // 2. Verify CS-401 questions exist
  const cs401Questions = qbRes.body.questions.filter(q => q.course_code && q.course_code.toUpperCase().includes('CS-401'));
  console.log(`✓ Found ${cs401Questions.length} question(s) matching CS-401`);
  assert.ok(cs401Questions.length > 0, 'There should be questions for CS-401');

  // 3. Test HTML frontend code integrity
  const tp = readAsset('teacher_portal.html');

  // Verify openImportModalForLab is async and fetches /api/question-bank?limit=all
  assert.ok(tp.includes('async function openImportModalForLab(labId)'), 'openImportModalForLab must be async');
  assert.ok(tp.includes("fetch('/api/question-bank?limit=all')"), 'openImportModalForLab must fetch question bank');
  assert.ok(tp.includes('All Courses (${questionBankData.length} Questions)'), 'Dropdown must show All Courses with count');
  assert.ok(!tp.includes('renderLabWorkspace(lab.id)'), 'renderLabWorkspace bug must be fixed');

  // 4. Test actual import execution into a test lab
  const labId = 'test_import_modal_lab_' + Date.now();
  await request('POST', '/api/labs/save', {
    id: labId,
    title: 'Lab 06 Test for Import',
    course_code: 'CS-401',
    class_section: 'BSAI-5B',
    teacher_name: 'Test Faculty',
    questions: []
  });

  // Pick 2 questions to import
  const q1 = cs401Questions[0];
  const q2 = qbRes.body.questions.find(q => q.course_code !== 'CS-401') || cs401Questions[1] || cs401Questions[0];

  const fetchLabRes = await request('GET', '/api/labs');
  const targetLab = fetchLabRes.body.labs.find(l => l.id === labId);
  assert.ok(targetLab, 'Target lab should be created');

  targetLab.questions.push({
    id: Date.now() + 1,
    title: q1.title,
    type: q1.type || 'coding',
    marks: q1.marks !== undefined ? q1.marks : 10,
    statement: q1.statement,
    starter_code: q1.starter_code || ''
  });
  targetLab.questions.push({
    id: Date.now() + 2,
    title: q2.title,
    type: q2.type || 'coding',
    marks: q2.marks !== undefined ? q2.marks : 10,
    statement: q2.statement,
    starter_code: q2.starter_code || ''
  });

  const saveImportedRes = await request('POST', '/api/labs/save', targetLab);
  assert.strictEqual(saveImportedRes.status, 200);
  assert.strictEqual(saveImportedRes.body.lab.questions.length, 2, 'Lab should now have 2 imported questions');
  console.log('✓ Successfully imported questions into Lab 06 (CS-401)');

  // Clean up test lab immediately so database remains clean
  await request('POST', '/api/labs/delete', { id: labId });

  console.log('\n🎉 ALL IMPORT MODAL VERIFICATION TESTS PASSED SUCCESSFULLY! 🚀');
}

runTests().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});

