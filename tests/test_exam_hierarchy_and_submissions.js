const fs = require('fs');
const http = require('http');

console.log('================================================================');
console.log('🧪 TESTING EXAMS HIERARCHY, ROSTER, AND SUBMISSIONS FILTERING');
console.log('================================================================\n');

let failed = 0;
let passed = 0;

function assert(condition, message) {
  if (!condition) {
    console.error(`❌ FAILED: ${message}`);
    failed++;
  } else {
    console.log(`✅ PASSED: ${message}`);
    passed++;
  }
}

const { readAsset } = require('./test_helper');
const html = readAsset('teacher_portal.html');

// [TEST 1] Check 3-Level Hierarchical Structure in Tab 2 HTML
console.log('[TEST 1] Verifying 3-Level Hierarchical Structure in Tab 2...');
assert(html.includes('id="examBreadcrumbsBar"'), 'Persistent Breadcrumb bar exists');
assert(html.includes('id="crumbExamClasses"'), 'Breadcrumb crumbExamClasses exists');
assert(html.includes('id="crumbExamSubjects"'), 'Breadcrumb crumbExamSubjects exists');
assert(html.includes('id="crumbExamWorkspace"'), 'Breadcrumb crumbExamWorkspace exists');

assert(html.includes('id="examViewClasses"'), 'Level 1: Academic Classes View container exists');
assert(html.includes('id="examClassesGrid"'), 'Level 1: examClassesGrid exists');
assert(html.includes('id="examClassSearchInput"'), 'Level 1: Search filter input exists');

assert(html.includes('id="examViewSubjects"'), 'Level 2: Course Subjects View container exists');
assert(html.includes('id="examSubjectsGrid"'), 'Level 2: examSubjectsGrid exists');
assert(html.includes('id="examSubjectSearchInput"'), 'Level 2: Search filter input exists');

assert(html.includes('id="examViewWorkspace"'), 'Level 3: Exam Workspace container exists');
assert(html.includes('id="classExamsRosterContainer"'), 'Level 3: Examination History & Records Roster exists');
assert(html.includes('id="examViewBuilder"'), 'Level 4: Exam Builder View container exists');
assert(html.includes('id="examConfigurationCard"'), 'Exam Configuration Builder exists');
assert(html.includes('id="questionsList"'), 'Assigned Questions & Custom Marks Manager exists');

// [TEST 2] Verifying JavaScript Controller Functions
console.log('\n[TEST 2] Verifying Controller Functions in JavaScript...');
const expectedFunctions = [
  'function showExamView',
  'function filterExamClasses',
  'function renderExamClasses',
  'function selectExamClass',
  'function filterExamSubjects',
  'function renderExamSubjects',
  'function selectExamSubject',
  'function renderExamWorkspace',
  'function renderExamBuilder',
  'function renderClassExamsRoster',
  'function loadExamIntoBuilder',
  'function createNewExamDraftForActiveSubject',
  'function deleteExam',
  'function viewCurrentClassSubjectSubmissions',
  'function viewSubmissionsForQuiz',
  'function renderSubmissionClassChips',
  'function setSubmissionClassFilter',
  'function populateSubmissionSubjectSelect',
  'function onSubmissionSubjectSelectChange',
  'function populateSubmissionExamSelect',
  'function onSubmissionExamSelectChange',
  'function resetClassSubjectSubmissionFilter',
  'function getFilteredSubmissionsList',
  'function exportClassResultsCSV'
];

expectedFunctions.forEach(fn => {
  assert(html.includes(fn), `${fn} is defined`);
});

// [TEST 3] Verifying Submissions Class & Subject Filter Bar in Tab 3
console.log('\n[TEST 3] Verifying Submissions Class & Subject Filter Controls...');
assert(html.includes('id="submissionsClassFilterBar"'), 'Submissions Class Filter Bar exists');
assert(html.includes('id="submissionsClassChips"'), 'Submissions Class Chips container exists');
assert(html.includes('id="submissionSubjectSelect"'), 'Submissions Subject dropdown exists');
assert(!html.includes('id="submissionExamSelect"'), 'Submissions Assessment dropdown removed as requested');
assert(html.includes('id="btnExportClassResultsCsv"'), 'Export Class Results CSV button exists');
assert((html.match(/id="submissionSortSelect"/g) || []).length === 1, 'Exactly one single Sort dropdown exists (duplicate removed)');

// [TEST 4] Verifying Script Blocks Syntax Validity
console.log('\n[TEST 4] Verifying Script Blocks Syntax...');
const scriptRegex = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
let match;
let scriptIndex = 1;
let syntaxErrors = 0;
while ((match = scriptRegex.exec(html)) !== null) {
  const code = match[1];
  try {
    new Function(code);
  } catch (err) {
    console.error(`Script block ${scriptIndex} syntax error:`, err.message);
    syntaxErrors++;
  }
  scriptIndex++;
}
assert(syntaxErrors === 0, 'All script blocks have 100% valid JavaScript syntax');

// [TEST 5] Checking 0 Urdu Characters
console.log('\n[TEST 5] Verifying 0 Urdu Characters in teacher_portal.html...');
const urduMatches = html.match(/[\u0600-\u06FF]/g);
assert(!urduMatches || urduMatches.length === 0, `0 Urdu characters found (actual: ${urduMatches ? urduMatches.length : 0})`);

// [TEST 6] Testing Backend /api/quiz/delete Endpoint
console.log('\n[TEST 6] Testing Backend /api/quiz/delete API Endpoint...');

function postJson(path, data) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(data);
    const req = http.request(
      {
        hostname: 'localhost',
        port: 3000,
        path: path,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload)
        }
      },
      res => {
        let body = '';
        res.on('data', chunk => (body += chunk));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, data: JSON.parse(body) });
          } catch (e) {
            resolve({ status: res.statusCode, body });
          }
        });
      }
    );
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

(async () => {
  try {
    // 1. Create a dummy test exam first
    const saveRes = await postJson('/api/quiz/save', {
      id: 'QUIZ-TEMP-TEST',
      title: 'Temporary Test Exam for Deletion',
      course_code: 'CS-TEMP',
      class_section: 'BSCS-TEST',
      duration_minutes: 30,
      access_code: '999888',
      questions: []
    });
    assert(saveRes.status === 200 && saveRes.data.success, 'Created temporary test quiz for deletion check');

    // 2. Call /api/quiz/delete
    const delRes = await postJson('/api/quiz/delete', {
      quiz_id: 'QUIZ-TEMP-TEST'
    });
    assert(delRes.status === 200 && delRes.data.success, 'Successfully deleted test quiz via /api/quiz/delete');

    // 3. Verify it is no longer returned in dashboard data
    const dashboardData = await new Promise((resolve, reject) => {
      http.get('http://localhost:3000/api/teacher/dashboard-data', res => {
        let body = '';
        res.on('data', chunk => (body += chunk));
        res.on('end', () => resolve(JSON.parse(body)));
      }).on('error', reject);
    });

    const foundDeleted = (dashboardData.quizzes || []).find(q => q.id === 'QUIZ-TEMP-TEST');
    assert(!foundDeleted, 'Deleted quiz is verified removed from database persistence');

  } catch (err) {
    console.error('API Test Error:', err.message);
    failed++;
  }

  console.log('\n================================================================');
  console.log(`🏁 TEST SUMMARY: ${passed} PASSED | ${failed} FAILED`);
  console.log('================================================================');

  if (failed > 0) process.exit(1);
})();

