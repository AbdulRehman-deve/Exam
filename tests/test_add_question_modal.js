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
  console.log('🧪 Starting Add Question to Bank & Zero Random Data Tests...');

  // 1. Verify HTML elements for modalQuestionBankEntry
  const tp = readAsset('teacher_portal.html');
  const requiredIds = [
    'modalQuestionBankEntry',
    'qbEntryModalTitle',
    'btnSaveQBEntry',
    'qbEntryId',
    'qbEntryCourse',
    'qbEntryClass',
    'qbEntryTopic',
    'qbEntryType',
    'qbEntryTitle',
    'qbEntryMarks',
    'qbEntryStatement',
    'qbEntryHints',
    'qbEntryStarterCode'
  ];

  requiredIds.forEach(id => {
    assert.ok(tp.includes(`id="${id}"`), `Element with id="${id}" must exist in teacher_portal.html`);
  });
  console.log('✓ All modalQuestionBankEntry form elements and IDs are present in DOM');

  // Verify no uncaught qbEntryOpt0 accesses without null checks in openClassQuestionBankModal
  assert.ok(!tp.includes("document.getElementById('qbEntryOpt0').value = ''"), 'qbEntryOpt0 must not be assigned without element check');
  console.log('✓ openClassQuestionBankModal handles legacy inputs safely without throwing TypeError');

  // 2. Test saving a question via API
  const saveRes = await request('POST', '/api/question-bank/save', {
    course_code: 'CS-401',
    class_section: 'BSAI-5B',
    topic: 'Database Design',
    type: 'coding',
    title: 'ER Diagram to Schema Mapping Task',
    statement: 'Map the given ER diagram to 3NF relational schema.',
    marks: 15,
    hints: 'Check composite primary keys and foreign key constraints.',
    teacher_name: 'Database Faculty',
    source: 'manual'
  });

  assert.strictEqual(saveRes.status, 200);
  assert.strictEqual(saveRes.body.success, true);
  const createdQ = saveRes.body.question;
  assert.ok(createdQ && createdQ.id, 'Created question must have an ID');
  assert.strictEqual(createdQ.marks, 15);
  console.log('✓ Successfully saved new question to BSAI-5B Question Bank:', createdQ.id);

  // 3. Verify it is queryable in class bank
  const getQB = await request('GET', '/api/question-bank?course_code=CS-401&class_section=BSAI-5B');
  assert.strictEqual(getQB.status, 200);
  const foundQ = getQB.body.questions.find(q => q.id === createdQ.id);
  assert.ok(foundQ, 'Saved question must appear in class question bank query');
  console.log('✓ Question found in class question bank query');

  // 4. Verify saving a lab question and an exam question BOTH automatically sync into that class's Question Bank (no manual sync click needed)
  const tempLabId = 'test_autosync_lab_' + Date.now();
  const labStmt = 'AutoSyncLabStatement_' + Date.now() + ': Implement B+ Tree search in C++.';
  const labSaveRes = await request('POST', '/api/labs/save', {
    id: tempLabId,
    title: 'Lab With Automatic Question Bank Sync',
    course_code: 'CS-401',
    class_section: 'BSAI-5B',
    teacher_name: 'Test Faculty',
    questions: [
      {
        id: 99991,
        title: 'B+ Tree Practical Problem',
        type: 'coding',
        marks: 10,
        statement: labStmt
      }
    ]
  });
  assert.strictEqual(labSaveRes.status, 200);

  const tempQuizId = 'test_autosync_quiz_' + Date.now();
  const examStmt = 'AutoSyncExamStatement_' + Date.now() + ': Explain ACID properties in database transactions.';
  await request('POST', '/api/quiz/save', {
    id: tempQuizId,
    title: 'Quiz With Auto QB Sync',
    course_code: 'CS-401 (BSAI-5B)',
    class_section: 'BSAI-5B',
    duration_minutes: 45,
    questions: []
  });
  const quizQRes = await request('POST', '/api/quiz/questions/update', {
    quiz_id: tempQuizId,
    questions: [
      {
        id: 88881,
        type: 'theory',
        marks: 8,
        question: examStmt
      }
    ]
  });
  assert.strictEqual(quizQRes.status, 200);

  const getQBAfter = await request('GET', '/api/question-bank?course_code=CS-401&class_section=BSAI-5B');
  const labFound = (getQBAfter.body.questions || []).find(q => q.statement === labStmt);
  const examFound = (getQBAfter.body.questions || []).find(q => q.statement === examStmt);
  assert.ok(labFound, 'Saving a lab question must automatically store it in that class Question Bank!');
  assert.ok(examFound, 'Saving an exam question must automatically store it in that class Question Bank!');
  console.log('✓ Confirmed: Lab and Exam questions automatically sync into class Question Bank without clicking Auto-Sync');

  // Clean up temp lab, quiz, and synced QB entries
  await request('POST', '/api/labs/delete', { id: tempLabId });
  await request('POST', '/api/quiz/delete', { id: tempQuizId });
  if (labFound) await request('POST', '/api/question-bank/delete', { id: labFound.id });
  if (examFound) await request('POST', '/api/question-bank/delete', { id: examFound.id });

  // Clean up the created manual test question
  await request('POST', '/api/question-bank/delete', { id: createdQ.id });
  console.log('✓ Cleaned up test question, lab, and quiz');

  // 5. Verify no MCQs in Question Bank
  const allQBRes = await request('GET', '/api/question-bank?limit=all');
  const mcqsInBank = (allQBRes.body.questions || []).filter(q => q.type === 'mcq');
  assert.strictEqual(mcqsInBank.length, 0, 'No MCQ questions should exist in the question bank');
  console.log('✓ Zero MCQ questions present in Question Bank');

  console.log('\n🎉 ALL ADD QUESTION TO BANK & ZERO RANDOM DATA TESTS PASSED! 🚀');
}

runTests().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});

