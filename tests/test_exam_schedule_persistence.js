const assert = require('assert');
const http = require('http');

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
          resolve({ status: res.statusCode, body: JSON.parse(body) });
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
    http.get({
      hostname: 'localhost',
      port: 3000,
      path: urlPath
    }, res => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(body) });
        } catch (e) {
          resolve({ status: res.statusCode, raw: body });
        }
      });
    }).on('error', reject);
  });
}

async function run() {
  console.log('--- Testing Exam Schedule Window Persistence ---');

  const testQuizId = `QUIZ-SCHED-${Date.now().toString().slice(-6)}`;
  const schedulePayload = {
    id: testQuizId,
    title: 'Automated Schedule Persistence Verification',
    course_code: 'CS-401 (BSCS-3A)',
    class_section: 'BSCS-3A',
    duration_minutes: 60,
    access_code: '928374',
    exam_date: '2026-11-25',
    start_time: '10:00',
    end_time: '11:00',
    instructions: 'Strict start and cutoff window enforced.',
    teacher_name: 'Abdul Rehman',
    questions: []
  };

  // 1. Save exam with schedule
  const saveRes = await postJSON('/api/quiz/save', schedulePayload);
  assert.strictEqual(saveRes.status, 200, 'Quiz save should return 200');
  assert.strictEqual(saveRes.body.success, true, 'Quiz save success should be true');
  assert.strictEqual(saveRes.body.quiz.exam_date, '2026-11-25');
  assert.strictEqual(saveRes.body.quiz.start_time, '10:00');
  assert.strictEqual(saveRes.body.quiz.end_time, '11:00');
  console.log('PASS: Exam successfully saved with exam_date, start_time, and end_time.');

  // 2. Query dashboard data and verify persistence
  const dashRes = await getJSON('/api/teacher/dashboard-data');
  assert.strictEqual(dashRes.status, 200, 'Dashboard data should return 200');
  const found = (dashRes.body.quizzes || []).find(q => q.id === testQuizId);
  assert.ok(found, 'Saved quiz must exist in dashboard-data quizzes list');
  assert.strictEqual(found.exam_date, '2026-11-25');
  assert.strictEqual(found.start_time, '10:00');
  assert.strictEqual(found.end_time, '11:00');
  console.log('PASS: Exam retrieved from database with intact exam_date, start_time, and end_time.');

  // 3. Test invalid schedule rejection (end_time <= start_time)
  const invalidPayload = {
    ...schedulePayload,
    start_time: '11:00',
    end_time: '10:00'
  };
  const invalidRes = await postJSON('/api/quiz/save', invalidPayload);
  assert.strictEqual(invalidRes.status, 400, 'Should reject invalid window where end <= start');
  assert.strictEqual(invalidRes.body.success, false);
  console.log('PASS: Server correctly rejected invalid schedule window (end <= start).');

  // Clean up test quiz
  await postJSON('/api/quiz/delete', { quiz_id: testQuizId });
  console.log('PASS: Cleaned up test quiz.');
  console.log('--- ALL EXAM SCHEDULE TESTS PASSED ---');
}

run().catch(err => {
  console.error('FAILED:', err);
  process.exit(1);
});
