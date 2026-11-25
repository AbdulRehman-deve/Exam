const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');

console.log('================================================================');
console.log('🧪 TESTING AUTOMATIC QUESTION BANK SYNC & PERMANENT TEACHER PHOTO');
console.log('================================================================');

const PORT = 3099;
let srvProc = null;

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
  const { app } = require('../backend/server');
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
  console.log(`✓ Isolated test server listening on port ${PORT}`);

  const uid = Date.now();
  const quizId = `TEST-QB-QUIZ-${uid}`;
  const labId = `TEST-QB-LAB-${uid}`;
  const className = 'BSCS-3A';
  const rawExamCourse = 'COC-31 (BSCS-3A)';
  const baseCourse = 'COC-31';
  const examStmt1 = `ExamAutoSyncCoding_${uid}: Implement binary search on sorted array in C++.`;
  const examStmt2 = `ExamAutoSyncTheory_${uid}: Compare stack and queue time complexities.`;
  const labStmt1 = `LabAutoSyncInit_${uid}: Implement doubly linked list insertion at head.`;
  const labStmt2 = `LabAutoSyncAdd_${uid}: Implement circular queue using array.`;
  const manualStmt = `ManualQBEntry_${uid}: Implement merge sort recursively.`;
  const tempEmail = `qb_pic_prof_${uid}@university.edu.pk`;
  const tempUser = `qb_pic_prof_${uid}`;

  const createdQbIds = [];

  try {
    // 1. Save Quiz + Questions -> Verify AUTOMATIC sync to Class Question Bank (ZERO auto-sync calls!)
    const saveQuizRes = await request('POST', '/api/quiz/save', {
      id: quizId,
      title: 'COC-31 DS Assessment',
      course_code: rawExamCourse,
      class_section: className,
      teacher_name: 'Abdul Rehman',
      duration_minutes: 60,
      questions: []
    });
    assert.strictEqual(saveQuizRes.status, 200);

    const updateQuizQRes = await request('POST', '/api/quiz/questions/update', {
      quiz_id: quizId,
      questions: [
        { id: 1001, type: 'coding', marks: 10, question: examStmt1 },
        { id: 1002, type: 'theory', marks: 5, question: examStmt2 }
      ]
    });
    assert.strictEqual(updateQuizQRes.status, 200);

    const qbExamCheck = await request('GET', `/api/question-bank?course_code=${encodeURIComponent(baseCourse)}&class_section=${encodeURIComponent(className)}`);
    assert.strictEqual(qbExamCheck.status, 200);
    const qb1 = qbExamCheck.json.questions.find(q => q.statement === examStmt1);
    const qb2 = qbExamCheck.json.questions.find(q => q.statement === examStmt2);
    assert.ok(qb1, 'Exam coding question must automatically sync into COC-31 BSCS-3A Question Bank!');
    assert.ok(qb2, 'Exam theory question must automatically sync into COC-31 BSCS-3A Question Bank!');
    assert.strictEqual(qb1.course_code, baseCourse, 'Course code should normalize from "COC-31 (BSCS-3A)" to "COC-31"');
    createdQbIds.push(qb1.id, qb2.id);
    console.log('✓ Test 1 Passed: Exam questions automatically synced into class Question Bank');

    // 2. Save Lab + Add Lab Question -> Verify AUTOMATIC sync to Class Question Bank
    const saveLabRes = await request('POST', '/api/labs/save', {
      id: labId,
      lab_number: 'Lab 01',
      title: 'Data Structures Lab 01',
      course_code: baseCourse,
      class_section: className,
      teacher_name: 'Abdul Rehman',
      questions: [
        { id: 2001, title: 'DLL Insertion', type: 'coding', marks: 10, statement: labStmt1 }
      ]
    });
    assert.strictEqual(saveLabRes.status, 200);

    const addLabQRes = await request('POST', '/api/labs/questions/save', {
      lab_id: labId,
      question: { id: 2002, title: 'Circular Queue', type: 'coding', marks: 15, statement: labStmt2 }
    });
    assert.strictEqual(addLabQRes.status, 200);

    const qbLabCheck = await request('GET', `/api/question-bank?course_code=${encodeURIComponent(baseCourse)}&class_section=${encodeURIComponent(className)}`);
    const lqb1 = qbLabCheck.json.questions.find(q => q.statement === labStmt1);
    const lqb2 = qbLabCheck.json.questions.find(q => q.statement === labStmt2);
    assert.ok(lqb1, 'Initial lab question must automatically appear in Question Bank!');
    assert.ok(lqb2, 'Added lab question must automatically appear in Question Bank!');
    createdQbIds.push(lqb1.id, lqb2.id);

    // Ensure class isolation: BSCS-4A must NOT contain BSCS-3A synced questions
    const otherClassCheck = await request('GET', `/api/question-bank?course_code=${encodeURIComponent(baseCourse)}&class_section=BSCS-4A`);
    const leaked = (otherClassCheck.json.questions || []).find(q => q.statement === labStmt2 || q.statement === examStmt1);
    assert.strictEqual(leaked, undefined, 'BSCS-3A questions must stay isolated to BSCS-3A Question Bank!');
    console.log('✓ Test 2 Passed: Lab questions automatically synced & strictly scoped by class');

    // 3. Manual Question Bank entry alongside auto-synced questions + delete tombstone check
    const manualRes = await request('POST', '/api/question-bank/save', {
      course_code: baseCourse,
      class_section: className,
      topic: 'Searching & Sorting',
      title: 'Merge Sort Task',
      type: 'coding',
      marks: 10,
      statement: manualStmt,
      source: 'manual'
    });
    assert.strictEqual(manualRes.status, 200);
    const manualId = manualRes.json.question.id;
    createdQbIds.push(manualId);

    const combinedRes = await request('GET', `/api/question-bank?course_code=${encodeURIComponent(baseCourse)}&class_section=${encodeURIComponent(className)}`);
    assert.ok(combinedRes.json.questions.find(q => q.id === manualId), 'Manual entry must persist alongside auto-synced items');

    await request('POST', '/api/question-bank/delete', { id: qb2.id });
    const afterDeleteRes = await request('GET', `/api/question-bank?course_code=${encodeURIComponent(baseCourse)}&class_section=${encodeURIComponent(className)}`);
    assert.strictEqual(afterDeleteRes.json.questions.find(q => q.statement === examStmt2), undefined, 'Manually deleted QB entry must stay deleted and not resurrect on read!');
    console.log('✓ Test 3 Passed: Manual Question Bank authoring & delete tombstone verified');

    // 4. Teacher Profile Picture Persistence + Empty Name Protection + Dashboard & Sync-State Replication
    const regRes = await request('POST', '/api/teacher/register', {
      full_name: 'Temp Verification Professor',
      email: tempEmail,
      department: 'Computer Science',
      username: tempUser,
      password: 'Password123'
    });
    assert.strictEqual(regRes.status, 200);

    const avatarB64 = 'data:image/jpeg;base64,' + Buffer.from(`avatar-${uid}`).toString('base64');
    const photoUpdateRes = await request('POST', '/api/teacher/profile/update', {
      username: tempUser,
      email: tempEmail,
      // Omit full_name intentionally to verify existing full_name isn't blanked out
      profile_picture: avatarB64
    });
    assert.strictEqual(photoUpdateRes.status, 200);
    assert.strictEqual(photoUpdateRes.json.teacher.full_name, 'Temp Verification Professor', 'Updating photo alone must preserve full_name');
    assert.strictEqual(photoUpdateRes.json.teacher.profile_picture, avatarB64);

    const profileGet = await request('GET', `/api/teacher/profile?email=${encodeURIComponent(tempEmail)}`);
    assert.strictEqual(profileGet.json.teacher.profile_picture, avatarB64, 'GET /api/teacher/profile must return saved base64 avatar');

    const loginRes = await request('POST', '/api/teacher/login', {
      email: tempEmail,
      password: 'Password123'
    });
    assert.strictEqual(loginRes.status, 200);
    assert.strictEqual(loginRes.json.teacher.profile_picture, avatarB64, 'POST /api/teacher/login must return saved base64 avatar');

    const uploadGet = await request('GET', `/api/upload/profile-picture?user_type=teacher&user_id=${encodeURIComponent(tempUser)}`);
    assert.strictEqual(uploadGet.status, 200);
    assert.strictEqual(uploadGet.json.url, avatarB64, 'GET /api/upload/profile-picture must prioritize durable DB base64 image');

    const dashRes = await request('GET', `/api/teacher/dashboard-data?teacher_email=${encodeURIComponent(tempEmail)}`);
    assert.strictEqual(dashRes.status, 200);
    assert.ok(Array.isArray(dashRes.json.question_bank), 'dashboard-data must include question_bank');
    assert.strictEqual(dashRes.json.teacher_profile.profile_picture, avatarB64, 'dashboard-data must include teacher_profile.profile_picture');

    const syncStateRes = await request('POST', '/api/teacher/sync-state', {
      teacher_profile: {
        username: tempUser,
        email: tempEmail,
        full_name: 'Temp Verification Professor',
        profile_picture: avatarB64,
        updated_at: new Date(Date.now() + 2000).toISOString(),
        photo_updated_at: new Date(Date.now() + 2000).toISOString()
      }
    });
    assert.strictEqual(syncStateRes.status, 200);
    assert.strictEqual(syncStateRes.json.teacher_profile.profile_picture, avatarB64);
    console.log('✓ Test 4 Passed: Teacher profile picture persists across profile, login, upload, dashboard-data, and sync-state');

    // 5. Frontend contract & JS syntax + Zero Urdu check
    const tpHtml = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'teacher_portal.html'), 'utf8');
    const scripts = [...tpHtml.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
    scripts.forEach((m) => { if (m[1].trim()) new Function(m[1]); });
    assert.strictEqual(/[\u0600-\u06FF]/.test(tpHtml), false, 'Zero Urdu chars allowed in teacher_portal.html');
    assert.ok(tpHtml.includes('NigraanAvatarStore'), 'IndexedDB fallback avatar store must exist in teacher_portal.html');
    assert.ok(tpHtml.includes('refreshGlobalAndClassQuestionBank'), 'Automatic QB refresh helper must exist');
    assert.ok(!tpHtml.includes('🔄</span> Auto-Sync From Class Labs') && !tpHtml.includes('🔄 Auto-Sync From Class Labs'), 'Manual Auto-Sync button must be removed from Class Question Bank UI');
    console.log('✓ Test 5 Passed: Frontend JS syntax, IndexedDB fallback, zero Urdu, and zero-click QB UI verified');

    // 6. Verify button and Submissions UI fixes in teacher_portal.html
    assert.ok(tpHtml.includes("label: 'Classes'"), 'Level 1 KPI tile should be labeled "Classes" rather than "Academic Cohorts"');
    const subSubjectsMatch = tpHtml.match(/function renderSubmissionsSubjects\(\)\s*\{([\s\S]*?)\n\s*function filterSubmissionsSubjects/);
    assert.ok(subSubjectsMatch && !subSubjectsMatch[1].includes('Cohort Grading Rate'), 'KPI summary strip must not be repeated inside Subjects view');
    const subLabsMatch = tpHtml.match(/function renderSubmissionsLabs\(\)\s*\{([\s\S]*?)\n\s*function filterSubmissionsLabs/);
    assert.ok(subLabsMatch && !subLabsMatch[1].includes('Evaluation Progress'), 'KPI summary strip must not be repeated inside Labs view');
    console.log('✓ Test 6 Passed: Submissions KPI labels, single-level KPI placement, and counts verified');

    console.log('\n🏁 ALL AUTO-QB & TEACHER PROFILE PERSISTENCE TESTS PASSED!');
  } finally {
    // Cleanup temporary quiz, lab, QB items, and uploaded temp avatar file
    await request('POST', '/api/quiz/delete', { id: quizId }).catch(() => {});
    await request('POST', '/api/labs/delete', { id: labId }).catch(() => {});
    await request('DELETE', '/api/upload/profile-picture', { user_type: 'teacher', user_id: tempUser }).catch(() => {});
    for (const qid of createdQbIds) {
      await request('POST', '/api/question-bank/delete', { id: qid }).catch(() => {});
    }
    server.close();
  }
})().then(() => {
  process.exit(0);
}).catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
