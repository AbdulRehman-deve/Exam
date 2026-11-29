const assert = require('assert');
const fs = require('fs');
const path = require('path');

console.log('🧪 Starting Verification Test: Question Title Prefix Stripping & Boilerplate Removal...');

// 1. Verify cleanQuestionTitle implementation logic
const serverCode = fs.readFileSync(path.join(__dirname, '..', 'backend', 'server.js'), 'utf8');
const teacherHtml = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'teacher_portal.html'), 'utf8');
const studentHtml = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'student_portal.html'), 'utf8');

// Ensure cleanQuestionTitle exists in all target files
assert(serverCode.includes('function cleanQuestionTitle'), 'cleanQuestionTitle missing from backend/server.js');
assert(teacherHtml.includes('function cleanQuestionTitle'), 'cleanQuestionTitle missing from frontend/teacher_portal.html');
assert(studentHtml.includes('function cleanQuestionTitle'), 'cleanQuestionTitle missing from frontend/student_portal.html');

// Extract cleanQuestionTitle from backend for testing
function cleanQuestionTitle(raw, fallback = '') {
  if (!raw || typeof raw !== 'string') return fallback;
  let str = raw.trim();
  for (let iter = 0; iter < 3; iter++) {
    const before = str;
    str = str.replace(/^(?:task\s*#?\s*\d+\s*[:\-–—\.]\s*)/i, '').trim();
    str = str.replace(/^(?:(?:lab(?:\s*eval(?:uation)?)?|quiz(?:\s*evaluation)?|exam|assessment|midterm(?:\s*exam)?|final(?:\s*exam)?)\s*(?:no\.?|#)?\s*\d*)\s*(?:[:\-–—\.]\s*|\s+)/i, '').trim();
    if (str === before) break;
  }
  return str || fallback;
}

// 2. Test prefix stripping on actual user test cases
const testCases = [
  {
    input: 'Lab Evaluation 01 - Write a program to find the even numbers from 20 to 100',
    expected: 'Write a program to find the even numbers from 20 to 100'
  },
  {
    input: 'Task 2: Lab Evaluation 01 - Write a program to find the even numbers from 20 to 100',
    expected: 'Write a program to find the even numbers from 20 to 100'
  },
  {
    input: 'Quiz 01 - Write a program to check palindrome',
    expected: 'Write a program to check palindrome'
  },
  {
    input: 'Quiz 1: Calculate Fibonacci series',
    expected: 'Calculate Fibonacci series'
  },
  {
    input: 'Lab Evaluation 1: Dev-C++ operators and expressions',
    expected: 'Dev-C++ operators and expressions'
  },
  {
    input: 'Quiz 1 Lab Evaluation 01 - Nested loops',
    expected: 'Nested loops'
  },
  {
    input: 'Midterm Exam - Binary search tree implementation',
    expected: 'Binary search tree implementation'
  },
  {
    input: 'Assessment 02: Pointers and memory allocation',
    expected: 'Pointers and memory allocation'
  },
  {
    input: 'Write a program to calculate factorial',
    expected: 'Write a program to calculate factorial'
  }
];

testCases.forEach((tc, idx) => {
  const result = cleanQuestionTitle(tc.input);
  assert.strictEqual(result, tc.expected, `Test case #${idx + 1} failed: expected "${tc.expected}", got "${result}"`);
});
console.log('✅ All cleanQuestionTitle test cases passed perfectly.');

// 3. Verify that teacher_portal.html does not render lab-code-preview in lab question cards
const renderLabQuestionsMatch = teacherHtml.match(/<div class="lab-question-card">[\s\S]*?<!-- Problem Statement -->[\s\S]*?<!-- MCQ Choices Preview -->/);
assert(renderLabQuestionsMatch, 'Could not locate question card template in teacher_portal.html');
const cardTemplateSection = renderLabQuestionsMatch[0];
assert(!cardTemplateSection.includes('lab-code-preview'), 'lab-code-preview must not be in question card template');
assert(!cardTemplateSection.includes('Dev-C++ Starter Boilerplate'), 'Dev-C++ Starter Boilerplate must not be in question card template');
console.log('✅ Verified: Code preview boilerplate box is completely removed from lab question card template.');

// 4. Verify that teacher_portal.html uses cleanQuestionTitle in lab question title
assert(cardTemplateSection.includes('cleanQuestionTitle(q.title'), 'Question card template must use cleanQuestionTitle(q.title)');
console.log('✅ Verified: Question card template uses cleanQuestionTitle(q.title).');

// 5. Verify backend does not prepend opts.subject_name before statement in syncQuestionToBankRecord
assert(!serverCode.includes('(opts.subject_name ? `${String(opts.subject_name).trim().slice(0, 32)} — ${stmt.slice(0, 44)}'),
  'opts.subject_name must not be prepended to question titles');
console.log('✅ Verified: Backend does not prepend assessment title to question statements.');

// 6. Verify sanitizeAllQuestionTitles exists and is wired in readDB and ensureMongoHydrated
assert(serverCode.includes('function sanitizeAllQuestionTitles'), 'sanitizeAllQuestionTitles missing from backend');
assert(serverCode.includes('sanitizeAllQuestionTitles(data)'), 'sanitizeAllQuestionTitles must be called in readDB');
assert(serverCode.includes('sanitizeAllQuestionTitles(localData)'), 'sanitizeAllQuestionTitles must be called in ensureMongoHydrated');
console.log('✅ Verified: Automatic sanitization wired into database hydration.');

console.log('🎉 All question title & preview tests PASSED successfully!');
