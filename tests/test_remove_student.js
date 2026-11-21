const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

function postJSON(urlPath, data) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify(data);
    const req = http.request({
      hostname: 'localhost',
      port: 3000,
      path: urlPath,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData)
      }
    }, res => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(body) });
        } catch (e) {
          resolve({ status: res.statusCode, raw: body });
        }
      });
    });
    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

function getJSON(urlPath) {
  return new Promise((resolve, reject) => {
    http.get('http://localhost:3000' + urlPath, res => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(body) });
        } catch (e) {
          resolve({ status: res.statusCode, raw: body });
        }
      });
    }).on('error', reject);
  });
}

async function run() {
  console.log('================================================================');
  console.log('🧪 TESTING STUDENT ROSTER REMOVAL ENGINE & NO RESURRECTION');
  console.log('================================================================\n');

  const testStudentId = 'FA22-TEST-' + Math.floor(100000 + Math.random() * 900000);
  const testStudentName = 'Permanent Removal Candidate';
  const testSection = 'BSCS-3B';
  const testClassId = 'CLS-BSCS-3B';

  // [TEST 1] Enroll test student
  console.log(`[TEST 1] Enrolling student [${testStudentId}] into section ${testSection}...`);
  const enrollRes = await postJSON('/api/lab-classes/students/enroll', {
    student_id: testStudentId,
    full_name: testStudentName,
    section: testSection,
    class_id: testClassId,
    session: 'Fall'
  });
  assert.strictEqual(enrollRes.status, 200, 'Enroll status must be 200');
  assert.strictEqual(enrollRes.data.success, true, 'Enroll must succeed');
  console.log(`✅ TEST 1 PASSED: Candidate [${testStudentId}] successfully enrolled!`);

  // [TEST 2] Verify student is visible in roster
  console.log(`\n[TEST 2] Fetching roster for section ${testSection}...`);
  const getRes1 = await getJSON(`/api/lab-classes/students?class_name=${testSection}&class_id=${testClassId}`);
  assert.strictEqual(getRes1.status, 200, 'GET roster status must be 200');
  const found1 = (getRes1.data.students || []).find(s => s.student_id === testStudentId);
  assert(found1, `Student ${testStudentId} must be present in roster`);
  console.log(`✅ TEST 2 PASSED: Candidate found in class roster (${found1.student_id}: ${found1.full_name})!`);

  // [TEST 3] Remove student permanently
  console.log(`\n[TEST 3] Removing candidate [${testStudentId}] via POST /api/lab-classes/students/remove...`);
  const removeRes = await postJSON('/api/lab-classes/students/remove', {
    student_ids: [testStudentId],
    class_name: testSection,
    class_id: testClassId,
    section: testSection
  });
  assert.strictEqual(removeRes.status, 200, 'Remove status must be 200');
  assert.strictEqual(removeRes.data.success, true, 'Remove must succeed');
  console.log(`✅ TEST 3 PASSED: Server response: "${removeRes.data.message}"`);

  // [TEST 4] Verify candidate is permanently absent from roster
  console.log(`\n[TEST 4] Verifying candidate is absent from roster...`);
  const getRes2 = await getJSON(`/api/lab-classes/students?class_name=${testSection}&class_id=${testClassId}`);
  const found2 = (getRes2.data.students || []).find(s => s.student_id === testStudentId);
  assert(!found2, `Student ${testStudentId} must NOT be present in roster after removal`);
  console.log(`✅ TEST 4 PASSED: Candidate is immediately gone from roster!`);

  // [TEST 5] Verify NO resurrection after multiple fetches
  console.log(`\n[TEST 5] Calling roster multiple times to verify no resurrection or ghost seeding...`);
  for (let i = 1; i <= 3; i++) {
    const checkRes = await getJSON(`/api/lab-classes/students?class_name=${testSection}&class_id=${testClassId}`);
    const ghost = (checkRes.data.students || []).find(s => s.student_id === testStudentId);
    assert(!ghost, `Student must NOT resurrect on check #${i}`);
  }
  console.log(`✅ TEST 5 PASSED: 0 ghost records or resurrections detected across multiple calls!`);

  // [TEST 6] Check frontend single-confirm wiring (zero double popup)
  console.log(`\n[TEST 6] Checking frontend teacher_portal.html single confirmation logic...`);
  const portalHtml = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'teacher_portal.html'), 'utf8');
  assert(portalHtml.includes('executeRemoveStudents([studentId], true)'), 'confirmRemoveSingleStudent must pass true to skip duplicate confirm');
  assert(portalHtml.includes('executeRemoveStudents(studentIds, alreadyConfirmed = false)'), 'executeRemoveStudents must accept alreadyConfirmed parameter');
  assert(portalHtml.includes('localStorage.setItem(\'nigraan_excluded_students\''), 'Removed students must be cached locally to prevent resurrection');
  console.log(`✅ TEST 6 PASSED: Frontend single confirmation and persistent exclusion verified!`);

  // [TEST 7] Strict Urdu character verification
  console.log(`\n[TEST 7] Checking 0 Urdu characters across modified files...`);
  const urduRegex = /[\u0600-\u06FF]/;
  const filesToCheck = [
    'frontend/teacher_portal.html',
    'backend/server.js'
  ];
  filesToCheck.forEach(file => {
    const content = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    assert(!urduRegex.test(content), `${file} must contain 0 Urdu characters`);
  });
  console.log(`✅ TEST 7 PASSED: 100% English verified with zero Urdu characters!`);

  console.log('\n================================================================');
  console.log('🎉 ALL 7 REMOVE STUDENT & ANTI-RESURRECTION TESTS PASSED (100%)');
  console.log('================================================================');
}

run().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
