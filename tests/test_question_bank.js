// ============================================================================
// Comprehensive Verification Test Suite: Institutional Question Bank
// (Normalization, Scaling, Memory Optimization & Index Verification)
// ============================================================================
const assert = require('assert');

const BASE_URL = 'http://localhost:3000';

async function runQuestionBankTests() {
  console.log('================================================================');
  console.log('📚 STARTING QUESTION BANK NORMALIZATION & SCALING TEST SUITE');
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
    }
  }

  // 1. GET /api/question-bank - Fetch bank questions & topics
  await test('Fetch Question Bank questions & academic topics', async () => {
    const res = await fetch(`${BASE_URL}/api/question-bank`);
    assert.strictEqual(res.status, 200, 'HTTP status should be 200');
    const data = await res.json();
    assert.strictEqual(data.success, true, 'Should succeed');
    assert(Array.isArray(data.questions), 'Should have questions array');
    assert(Array.isArray(data.topics), 'Should have topics array');
    assert(data.questions.length > 0, 'Should have harvested questions');
  });

  // 2. Manual Question Entry: POST /api/question-bank/save
  let createdQId = null;
  await test('Manual Question Entry (Direct Authoring)', async () => {
    const payload = {
      course_code: 'CS-301',
      class_section: 'BSCS-4A',
      subject_name: 'Data Structures & Algorithms',
      topic: 'Linked Lists',
      title: 'Detect Cycle in Singly Linked List (Floyd Cycle Finding)',
      type: 'coding',
      statement: 'Implement Floyd\'s Tortoise and Hare algorithm to detect a cycle in a singly linked list in O(N) time and O(1) memory.',
      marks: 15,
      hints: 'Use slow pointer (1 step) and fast pointer (2 steps).',
      starter_code: '#include <iostream>\nstruct Node { int val; Node* next; };\nbool hasCycle(Node* head) {\n    // Code here\n    return false;\n}'
    };

    const res = await fetch(`${BASE_URL}/api/question-bank/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    assert.strictEqual(res.status, 200, 'HTTP status 200');
    const data = await res.json();
    assert.strictEqual(data.success, true, 'Save should succeed');
    assert(data.question && data.question.id, 'Should return saved question with ID');
    createdQId = data.question.id;
    assert.strictEqual(data.question.topic, 'Linked Lists', 'Topic should match');
    assert.strictEqual(data.question.course_code, 'CS-301', 'Course code should match');
    assert.strictEqual(data.question.class_section, 'BSCS-4A', 'Class section should match');
  });

  // 3. Subject and Class Isolation
  await test('Subject & Class Isolation (Filters by Course & Class Section)', async () => {
    const resCS301 = await fetch(`${BASE_URL}/api/question-bank?course_code=CS-301&class_section=BSCS-4A`);
    const dataCS301 = await resCS301.json();
    assert.strictEqual(dataCS301.success, true);
    assert(dataCS301.questions.every(q => q.course_code.toLowerCase().includes('cs-301')), 'All returned questions must belong to CS-301');
    assert(dataCS301.questions.every(q => q.class_section.toLowerCase().includes('bscs-4a')), 'All returned questions must belong to BSCS-4A');

    const resEmpty = await fetch(`${BASE_URL}/api/question-bank?course_code=NON_EXISTENT_999`);
    const dataEmpty = await resEmpty.json();
    assert.strictEqual(dataEmpty.total, 0, 'No questions should be returned for non-existent course');
  });

  // 4. Topic-Based Categorization & Filtering
  await test('Topic-Based Categorization & Filtering', async () => {
    const resTopic = await fetch(`${BASE_URL}/api/question-bank?topic=Linked%20Lists`);
    const dataTopic = await resTopic.json();
    assert.strictEqual(dataTopic.success, true);
    assert(dataTopic.questions.length >= 1, 'Should find questions under Linked Lists topic');
    assert(dataTopic.questions.every(q => q.topic === 'Linked Lists'), 'All questions must have Linked Lists topic');
  });

  // 5. Saving and syncing question into Bank
  await test('Explicitly adding / syncing questions into Question Bank', async () => {
    const testStatement = `TestQBStatement_${Date.now()}: Implement Binary Search Tree Insertion and Inorder Traversal.`;
    const qbPayload = {
      course_code: 'CS-301',
      class_section: 'BSCS-4A',
      title: 'BST Inorder Practical Task',
      type: 'coding',
      marks: 12,
      statement: testStatement,
      hints: 'Left subtree < root < right subtree.',
      topic: 'Trees & BST',
      source: 'manual'
    };

    const resSave = await fetch(`${BASE_URL}/api/question-bank/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(qbPayload)
    });
    assert.strictEqual(resSave.status, 200);
    const dataSave = await resSave.json();
    assert.strictEqual(dataSave.success, true);
    assert.strictEqual(dataSave.question.topic, 'Trees & BST');

    // Clean up test question immediately
    if (dataSave.question && dataSave.question.id) {
      await fetch(`${BASE_URL}/api/question-bank/delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: dataSave.question.id })
      });
    }
  });

  // 6. Import Questions from Bank into Lab
  await test('Import Questions from Question Bank into Practical Lab', async () => {
    const resLab = await fetch(`${BASE_URL}/api/labs`);
    const dataLab = await resLab.json();
    assert(dataLab.labs && dataLab.labs.length > 0, 'Should have labs');
    const targetLab = dataLab.labs[0];
    const originalQuestions = [...(targetLab.questions || [])];
    const initialTaskCount = originalQuestions.length;

    const importedTask = {
      id: Date.now() + 100,
      title: 'Imported Floyd Cycle Task',
      type: 'coding',
      marks: 15,
      statement: 'Imported from Question Bank: Detect cycle in linked list.',
      hints: 'O(1) auxiliary space.'
    };
    targetLab.questions.push(importedTask);

    const resSave = await fetch(`${BASE_URL}/api/labs/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(targetLab)
    });
    const dataSave = await resSave.json();
    assert.strictEqual(dataSave.success, true, 'Lab save should succeed');
    assert.strictEqual(dataSave.lab.questions.length, initialTaskCount + 1, 'Lab questions count should increment');

    // Revert targetLab back to original to keep database clean
    targetLab.questions = originalQuestions;
    await fetch(`${BASE_URL}/api/labs/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(targetLab)
    });
  });

  // 7. Import Questions from Bank into Quiz / Exam
  await test('Import Questions from Question Bank into Examination', async () => {
    const resQuiz = await fetch(`${BASE_URL}/api/quizzes`);
    const dataQuiz = await resQuiz.json();
    let targetQuiz = (dataQuiz.quizzes && dataQuiz.quizzes.length > 0) ? dataQuiz.quizzes[0] : null;
    let createdTempQuiz = false;

    if (!targetQuiz) {
      createdTempQuiz = true;
      const createRes = await fetch(`${BASE_URL}/api/quiz/save`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quiz_id: 'TEMP-QUIZ-TEST',
          title: 'Temporary Test Exam',
          course_code: 'CS-201',
          class_section: 'BSCS-4A',
          duration_minutes: 45,
          questions: []
        })
      });
      const createData = await createRes.json();
      targetQuiz = createData.quiz || { quiz_id: 'TEMP-QUIZ-TEST', questions: [] };
    }

    const quizId = targetQuiz.quiz_id || targetQuiz.id;
    const originalQuizQuestions = [...(targetQuiz.questions || [])];
    const initialQCount = originalQuizQuestions.length;

    const newQuestions = [
      ...originalQuizQuestions,
      {
        id: Date.now() + 200,
        type: 'coding',
        marks: 10,
        question: 'Imported Exam Task: Write a program to find middle of linked list.',
        starter_code: '#include <iostream>\n// code here'
      }
    ];

    const resUpdate = await fetch(`${BASE_URL}/api/quiz/questions/update`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        quiz_id: quizId,
        questions: newQuestions
      })
    });
    const dataUpdate = await resUpdate.json();
    assert.strictEqual(dataUpdate.success, true, 'Quiz question update should succeed');
    assert(dataUpdate.total_questions > initialQCount, 'Quiz questions count should increment');

    // Clean up temporary test quiz if created, or revert original questions
    if (createdTempQuiz) {
      await fetch(`${BASE_URL}/api/quiz/delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quiz_id: quizId })
      });
    } else {
      await fetch(`${BASE_URL}/api/quiz/questions/update`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quiz_id: quizId,
          questions: originalQuizQuestions
        })
      });
    }
  });

  // 8. Delete Question from Bank: POST /api/question-bank/delete
  await test('Delete Question from Question Bank', async () => {
    if (!createdQId) return;
    const resDel = await fetch(`${BASE_URL}/api/question-bank/delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: createdQId })
    });
    assert.strictEqual(resDel.status, 200);
    const dataDel = await resDel.json();
    assert.strictEqual(dataDel.success, true, 'Delete should succeed');

    const resVerify = await fetch(`${BASE_URL}/api/question-bank?search=Floyd%20Cycle%20Finding`);
    const dataVerify = await resVerify.json();
    const exists = (dataVerify.questions || []).some(q => q.id === createdQId);
    assert.strictEqual(exists, false, 'Deleted question should no longer appear in bank');
  });

  // 9. Scaling: API Pagination & Memory Throttling
  await test('Scaling & Pagination (page, limit, total_pages)', async () => {
    const resPage = await fetch(`${BASE_URL}/api/question-bank?page=1&limit=3`);
    assert.strictEqual(resPage.status, 200);
    const dataPage = await resPage.json();
    assert.strictEqual(dataPage.success, true);
    assert.strictEqual(dataPage.page, 1);
    assert.strictEqual(dataPage.limit, 3);
    assert(dataPage.questions.length <= 3, 'Questions returned must not exceed limit');
    assert(dataPage.total_pages >= 1, 'Total pages must be calculated');
  });

  // 10. Memory Optimization: Summary Projection (starter_code exclusion)
  await test('Memory Optimization: Summary Projection (?summary=1)', async () => {
    const resSummary = await fetch(`${BASE_URL}/api/question-bank?summary=1&limit=5`);
    const dataSummary = await resSummary.json();
    assert.strictEqual(dataSummary.success, true);
    const hasStarterCode = dataSummary.questions.some(q => q.starter_code);
    assert.strictEqual(hasStarterCode, false, 'Summary mode should exclude heavy starter_code to conserve RAM');
  });

  // 11. Normalization & Deduplication (Content Hash Fingerprinting)
  await test('Deduplication & Normalization (Content Hash Fingerprint)', async () => {
    const testStmt = 'Normalized deduplication test statement: Reverse a queue using a stack.';
    const payload = {
      course_code: 'CS-301',
      class_section: 'BSCS-4A',
      topic: 'Stacks & Queues',
      title: 'Queue Reversal via Stack',
      type: 'coding',
      statement: testStmt,
      marks: 10
    };

    // Save once
    const res1 = await fetch(`${BASE_URL}/api/question-bank/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const d1 = await res1.json();
    assert.strictEqual(d1.success, true);

    // Count questions matching statement
    const resCount1 = await fetch(`${BASE_URL}/api/question-bank?search=${encodeURIComponent('Queue Reversal via Stack')}`);
    const dCount1 = await resCount1.json();
    const countBefore = dCount1.questions.filter(q => q.statement === testStmt).length;

    // Save again with same content
    const res2 = await fetch(`${BASE_URL}/api/question-bank/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, id: d1.question.id, marks: 12 })
    });
    const d2 = await res2.json();
    assert.strictEqual(d2.success, true);

    const resCount2 = await fetch(`${BASE_URL}/api/question-bank?search=${encodeURIComponent('Queue Reversal via Stack')}`);
    const dCount2 = await resCount2.json();
    const countAfter = dCount2.questions.filter(q => q.statement === testStmt).length;

    assert.strictEqual(countAfter, countBefore, 'Duplicate questions must not bloat database memory');

    // Clean up test question
    await fetch(`${BASE_URL}/api/question-bank/delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: d1.question.id })
    });
  });

  // 12. Normalized Academic Topics Catalog (/api/question-bank/topics)
  await test('Normalized Academic Topic Taxonomy & Stats', async () => {
    const resTopics = await fetch(`${BASE_URL}/api/question-bank/topics?course_code=CS-301`);
    const dataTopics = await resTopics.json();
    assert.strictEqual(dataTopics.success, true);
    assert(Array.isArray(dataTopics.topics), 'Should return topics list');
    assert(Array.isArray(dataTopics.topic_details), 'Should return topic details with question counts');
    assert(dataTopics.total_topics > 0, 'Should have registered topics');
  });

  console.log('\n================================================================');
  console.log(`🏁 QUESTION BANK TEST SUITE: ${passed} / ${total} TESTS PASSED (${Math.round((passed / total) * 100)}%)`);
  console.log('================================================================\n');

  if (passed !== total) {
    process.exit(1);
  }
}

runQuestionBankTests().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
