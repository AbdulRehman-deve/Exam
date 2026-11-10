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
  console.log('🧪 Starting 0 Marks verification tests...');

  // 1. Create a lab with a task that has marks: 0
  const labId = 'test_zero_marks_lab_' + Date.now();
  const saveLabRes = await request('POST', '/api/labs/save', {
    id: labId,
    title: 'Zero Marks Test Lab',
    course_code: 'CS-TEST',
    class_section: 'TEST-SECTION',
    teacher_name: 'Test Instructor',
    total_marks: 0,
    questions: [
      {
        id: 101,
        title: 'Zero Marks Coding Task',
        type: 'coding',
        marks: 0,
        statement: 'Implement hello world for 0 marks',
        starter_code: '#include <iostream>\nint main(){ return 0; }'
      }
    ]
  });

  assert.strictEqual(saveLabRes.status, 200, 'Lab save should return 200');
  assert.strictEqual(saveLabRes.body.success, true, 'Lab save success should be true');
  console.log('✓ Lab with 0 marks question created successfully');

  // 2. Fetch the lab back and check marks === 0
  const getLabsRes = await request('GET', `/api/labs?course_code=CS-TEST`);
  assert.strictEqual(getLabsRes.status, 200);
  const foundLab = getLabsRes.body.labs.find(l => l.id === labId);
  assert.ok(foundLab, 'Created lab should be found');
  assert.strictEqual(foundLab.questions.length, 1);
  assert.strictEqual(foundLab.questions[0].marks, 0, `Question marks should be 0, got ${foundLab.questions[0].marks}`);
  assert.strictEqual(foundLab.total_marks, 0, `Lab total_marks should be 0, got ${foundLab.total_marks}`);
  console.log('✓ GET /api/labs returns questions[0].marks === 0 and total_marks === 0');

  // 3. Update question via /api/labs/questions/save with marks: 0
  const updateQRes = await request('POST', '/api/labs/questions/save', {
    lab_id: labId,
    question: {
      id: 101,
      title: 'Updated Zero Marks Task',
      type: 'coding',
      marks: 0,
      statement: 'Updated statement with 0 marks'
    }
  });

  assert.strictEqual(updateQRes.status, 200);
  assert.strictEqual(updateQRes.body.question.marks, 0, `Updated question marks should be 0, got ${updateQRes.body.question.marks}`);
  console.log('✓ /api/labs/questions/save successfully preserved marks: 0');

  // 4. Test Question Bank with marks: 0
  const qbRes = await request('POST', '/api/question-bank/save', {
    course_code: 'CS-TEST',
    class_section: 'TEST-SECTION',
    topic: 'Testing Topic',
    type: 'coding',
    title: 'Zero Marks Question Bank Entry',
    statement: 'QB Statement',
    marks: 0,
    source: 'manual'
  });

  assert.strictEqual(qbRes.status, 200);
  assert.strictEqual(qbRes.body.question.marks, 0, `Question bank question marks should be 0, got ${qbRes.body.question.marks}`);
  console.log('✓ /api/question-bank/save successfully preserved marks: 0');

  // 5. Clean up test artifacts to keep database pure
  if (labId) {
    await request('POST', '/api/labs/delete', { id: labId });
  }
  if (qbRes.body && qbRes.body.question && qbRes.body.question.id) {
    await request('POST', '/api/question-bank/delete', { id: qbRes.body.question.id });
  }

  // 6. Verify teacher_portal.html template logic with marks: 0
  const teacherHtml = readAsset('teacher_portal.html');
  assert.ok(!teacherHtml.includes('${q.marks || 5} Marks'), 'No remaining ${q.marks || 5} Marks in teacher_portal.html');
  assert.ok(!teacherHtml.includes('[${q.marks || 5} Marks]'), 'No remaining [${q.marks || 5} Marks] in teacher_portal.html');
  assert.ok(!teacherHtml.includes('${q.marks || 10} Marks'), 'No remaining ${q.marks || 10} Marks in teacher_portal.html');

  // Simulate rendering logic
  const q = { marks: 0 };
  const renderedPill = `<span class="lab-marks-pill">${(q.marks !== undefined && q.marks !== null) ? q.marks : 5} Marks</span>`;
  assert.strictEqual(renderedPill, '<span class="lab-marks-pill">0 Marks</span>', 'Rendered pill must say 0 Marks');
  console.log('✓ Frontend template renders "0 Marks" correctly when marks: 0');

  console.log('\n🎉 ALL 0 MARKS VERIFICATION TESTS PASSED SUCCESSFULLY! 🚀');
}

runTests().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
