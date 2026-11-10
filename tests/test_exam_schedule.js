const { readAsset, findAsset } = require('./test_helper');
const http = require('http');
const assert = require('assert');
const fs = require('fs');

const PORT = 3000;

function request(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request({
      hostname: 'localhost',
      port: PORT,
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

// Helpers to generate time strings in HH:mm
function getTimeString(date) {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

async function runScheduleTests() {
  console.log('================================================================');
  console.log('📅 STARTING EXAM DATE & TIME SCHEDULE STRICT ENFORCEMENT TESTS');
  console.log('================================================================\n');

  let passed = 0;
  let total = 0;

  async function test(name, fn) {
    total++;
    try {
      process.stdout.write(`[TEST ${total}] ${name}... `);
      await fn();
      console.log('✅ PASSED');
      passed++;
    } catch (err) {
      console.log('❌ FAILED:', err.message);
      throw err;
    }
  }

  const nowDate = new Date();
  const todayStr = nowDate.toLocaleDateString('en-CA');

  // TEST 1: Reject invalid schedule where end_time <= start_time
  await test('Reject invalid schedule where end_time <= start_time', async () => {
    const res = await request('POST', '/api/quiz/save', {
      id: 'TEST-QUIZ-INVALID-WINDOW',
      title: 'Invalid Window Exam',
      course_code: 'CS-201',
      duration_minutes: 30,
      exam_date: todayStr,
      start_time: '14:30',
      end_time: '14:00'
    });
    assert.strictEqual(res.status, 400, 'Should reject invalid window with 400');
    assert.strictEqual(res.body.success, false);
    assert.ok(res.body.message.includes('End time must be later than start time'));
  });

  // TEST 2: Save valid exam with schedule
  const earlyCode = '912301';
  await test('Save examination with strict future schedule window', async () => {
    // 2 hours in the future
    const futureStart = new Date(Date.now() + 2 * 60 * 60 * 1000);
    const futureEnd = new Date(Date.now() + 2.5 * 60 * 60 * 1000);

    const res = await request('POST', '/api/quiz/save', {
      id: 'TEST-QUIZ-FUTURE-WINDOW',
      title: 'Future Scheduled Exam CS201',
      course_code: 'CS-201',
      access_code: earlyCode,
      duration_minutes: 30,
      exam_date: todayStr,
      start_time: getTimeString(futureStart),
      end_time: getTimeString(futureEnd)
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.quiz.start_time, getTimeString(futureStart));
    assert.strictEqual(res.body.quiz.end_time, getTimeString(futureEnd));
  });

  // TEST 3: Student attempts EARLY access before start time -> STRICTLY BLOCKED
  await test('Strict Early Access Block: Student entering before start time is rejected', async () => {
    const res = await request('POST', '/api/quiz/verify-access-code', {
      access_code: earlyCode,
      student_id: 'FA22-BCS-001'
    });
    assert.strictEqual(res.status, 403, 'Early access must be forbidden with 403');
    assert.strictEqual(res.body.success, false);
    assert.strictEqual(res.body.schedule_status, 'EARLY');
    assert.ok(res.body.message.includes('Examination Window Not Started'));
    assert.ok(!res.body.quiz, 'Quiz data/questions must NOT be exposed early');
  });

  // TEST 4: Save examination with PAST / EXPIRED schedule
  const expiredCode = '912302';
  await test('Save examination with expired past schedule window', async () => {
    // 2 hours in the past
    const pastStart = new Date(Date.now() - 2.5 * 60 * 60 * 1000);
    const pastEnd = new Date(Date.now() - 2 * 60 * 60 * 1000);

    const res = await request('POST', '/api/quiz/save', {
      id: 'TEST-QUIZ-EXPIRED-WINDOW',
      title: 'Past Expired Exam CS201',
      course_code: 'CS-201',
      access_code: expiredCode,
      duration_minutes: 30,
      exam_date: todayStr,
      start_time: getTimeString(pastStart),
      end_time: getTimeString(pastEnd)
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
  });

  // TEST 5: Student attempts LATE access after end time -> STRICTLY BLOCKED
  await test('Strict Late Access Block: Student entering after end time is rejected', async () => {
    const res = await request('POST', '/api/quiz/verify-access-code', {
      access_code: expiredCode,
      student_id: 'FA22-BCS-001'
    });
    assert.strictEqual(res.status, 403, 'Expired access must be forbidden with 403');
    assert.strictEqual(res.body.success, false);
    assert.strictEqual(res.body.schedule_status, 'EXPIRED');
    assert.ok(res.body.message.includes('Examination Window Concluded'));
    assert.ok(!res.body.quiz, 'Quiz data/questions must NOT be exposed late');
  });

  // TEST 6: Student accesses during ACTIVE window -> UNLOCKED with timer capping
  const activeCode = '912303';
  await test('Active Window Access: Student enters during active window, timer capped to remaining', async () => {
    // Started 10 minutes ago, ends in 20 minutes
    const actStart = new Date(Date.now() - 10 * 60 * 1000);
    const actEnd = new Date(Date.now() + 20 * 60 * 1000);

    await request('POST', '/api/quiz/save', {
      id: 'TEST-QUIZ-ACTIVE-WINDOW',
      title: 'Live Active Window Exam CS201',
      course_code: 'CS-201',
      access_code: activeCode,
      duration_minutes: 30, // allocated 30 mins, but only ~20 mins remain in window!
      exam_date: todayStr,
      start_time: getTimeString(actStart),
      end_time: getTimeString(actEnd),
      questions: [
        { id: 1, question: 'Sample Task', marks: 10, type: 'coding' }
      ]
    });

    const res = await request('POST', '/api/quiz/verify-access-code', {
      access_code: activeCode,
      student_id: 'FA22-BCS-001'
    });
    assert.strictEqual(res.status, 200, 'Active access must succeed with 200');
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.quiz, 'Quiz must be unlocked');
    assert.ok(res.body.quiz.scheduled_window, 'Must include scheduled_window details');
    assert.strictEqual(res.body.quiz.scheduled_window.exam_date, todayStr);
    assert.ok(res.body.quiz.effective_duration_seconds > 0, 'Must have effective duration');
    // Because 20 mins remain out of 30 allocated, effective_duration_minutes should be <= 21
    assert.ok(res.body.quiz.effective_duration_minutes <= 21 && res.body.quiz.effective_duration_minutes >= 19,
      `Effective duration (${res.body.quiz.effective_duration_minutes}) should reflect ~20 mins remaining`);
  });

  // TEST 7: Open-access examination without date/time schedule works normally
  const openCode = '912304';
  await test('Open Access Exam (No schedule set) works without window restriction', async () => {
    await request('POST', '/api/quiz/save', {
      id: 'TEST-QUIZ-OPEN-ACCESS',
      title: 'Standard Open Exam CS201',
      course_code: 'CS-201',
      access_code: openCode,
      duration_minutes: 45
    });

    const res = await request('POST', '/api/quiz/verify-access-code', {
      access_code: openCode,
      student_id: 'FA22-BCS-001'
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.quiz.duration_minutes, 45);
    assert.strictEqual(res.body.quiz.scheduled_window, undefined);
  });

  // TEST 8: Verify UI components in teacher_portal.html & student_portal.html
  await test('Frontend HTML & CSS verification for date/time controls', async () => {
    const tpHtml = readAsset('teacher_portal.html');
    const spHtml = readAsset('student_portal.html');
    const tpCss = readAsset('teacher_portal.css');
    const spCss = readAsset('student_portal.css');

    // Teacher portal inputs
    assert.ok(tpHtml.includes('id="examDate"'), 'examDate input must exist in teacher portal');
    assert.ok(tpHtml.includes('id="examStartTime"'), 'examStartTime input must exist in teacher portal');
    assert.ok(tpHtml.includes('id="examEndTime"'), 'examEndTime input must exist in teacher portal');
    assert.ok(tpHtml.includes('onExamScheduleChange()'), 'onExamScheduleChange must trigger on change');
    assert.ok(tpHtml.includes('id="examScheduleSummaryBanner"'), 'Live summary banner must exist');

    // Student portal particulars
    assert.ok(spHtml.includes('id="particularScheduleRow"'), 'particularScheduleRow must exist in student portal');
    assert.ok(spHtml.includes('schedule_status === \'EARLY\''), 'EARLY schedule status check must exist in student portal');
    assert.ok(spHtml.includes('effective_duration_seconds'), 'effective_duration_seconds must be handled in student portal');
    assert.ok(spCss.includes('.alert-box.warning'), 'alert-box.warning must be styled in student_portal.css');
    assert.ok(spCss.includes('.alert-box.success'), 'alert-box.success must be styled in student_portal.css');
  });

  console.log('\n================================================================');
  console.log(`🏁 EXAM SCHEDULE TEST SUITE: ${passed} / ${total} TESTS PASSED (100%)`);
  console.log('================================================================\n');
}

runScheduleTests().catch(err => {
  console.error('\n❌ Test suite failed:', err);
  process.exit(1);
});

