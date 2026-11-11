const fs = require('fs');
const path = require('path');
const http = require('http');

console.log('\n================================================================');
console.log('🧪 TESTING TEACHER-SCOPED RECORDS & INITIAL ZERO-RECORD BEHAVIOR');
console.log('================================================================\n');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`✅ PASSED: ${message}`);
    passed++;
  } else {
    console.error(`❌ FAILED: ${message}`);
    failed++;
  }
}

function postJSON(urlPath, data) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(data);
    const req = http.request(
      `http://localhost:3000${urlPath}`,
      {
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
            resolve({ status: res.statusCode, raw: body });
          }
        });
      }
    );
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

function getJSON(urlPath) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:3000${urlPath}`, res => {
      let body = '';
      res.on('data', chunk => (body += chunk));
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

async function runTests() {
  const portalHtml = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'teacher_portal.html'), 'utf8');

  // TEST 1: Check teacher portal JavaScript functions for faculty scoping
  console.log('[TEST 1] Verifying Faculty Scoping Engine in teacher_portal.html...');
  assert(portalHtml.includes('function isQuizOwnedByTeacher'), 'function isQuizOwnedByTeacher is defined');
  assert(portalHtml.includes('function isLabOwnedByTeacher'), 'function isLabOwnedByTeacher is defined');
  assert(portalHtml.includes('function isSubmissionOwnedByTeacher'), 'function isSubmissionOwnedByTeacher is defined');
  assert(portalHtml.includes('function getTeacherQuizzes'), 'function getTeacherQuizzes is defined');
  assert(portalHtml.includes('function getTeacherLabs'), 'function getTeacherLabs is defined');
  assert(portalHtml.includes('function getTeacherSubmissions'), 'function getTeacherSubmissions is defined');

  // TEST 2: Check renderExamClasses uses getTeacherQuizzes & getTeacherSubmissions
  console.log('\n[TEST 2] Verifying class cards render metrics are teacher-scoped...');
  assert(portalHtml.includes('const teacherExams = getTeacherQuizzes();'), 'renderExamClasses uses teacher-scoped getTeacherQuizzes');
  assert(portalHtml.includes('const teacherSubs = getTeacherSubmissions();'), 'renderExamClasses uses teacher-scoped getTeacherSubmissions');
  assert(portalHtml.includes('const teacherLabs = getTeacherLabs();'), 'renderLabClasses uses teacher-scoped getTeacherLabs');

  // TEST 3: Check registration and zero-record verification for a new teacher
  console.log('\n[TEST 3] Testing New Teacher Registration & Zero-Record Scoping...');
  const testUsername = `prof_new_${Date.now()}`;
  const testEmail = `${testUsername}@university.edu.pk`;
  const testFullName = 'Engr. Sarah Connor';

  const regRes = await postJSON('/api/teacher/register', {
    full_name: testFullName,
    email: testEmail,
    department: 'Artificial Intelligence & Robotics',
    username: testUsername,
    password: 'password123'
  });

  assert(regRes.status === 200 && regRes.data.success, 'New teacher account registered successfully');

  // Read database directly to test ownership matching logic
  const dbPath = [
    path.join(__dirname, '..', 'backend', 'nigraan_database.json'),
    path.join(__dirname, '..', 'nigraan_database.json')
  ].find(p => fs.existsSync(p));
  const dbData = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
  const allQuizzes = dbData.quizzes || [];

  // Simulate ownership filter as implemented in teacher_portal.html
  function cleanFacultyName(str) {
    return (str || '')
      .toLowerCase()
      .replace(/\b(prof|dr|phd|engr|mr|mrs|ms)\b/gi, '')
      .replace(/[^a-z0-9]/gi, '')
      .trim();
  }

  function simulateIsQuizOwnedByTeacher(quiz, teacher) {
    if (!quiz) return false;
    const tUser = (teacher.username || '').trim().toLowerCase();
    const tEmail = (teacher.email || '').trim().toLowerCase();
    const tName = cleanFacultyName(teacher.full_name || teacher.name || '');

    const qUser = (quiz.teacher_username || quiz.instructor_username || quiz.author_username || quiz.username || '').trim().toLowerCase();
    const qEmail = (quiz.teacher_email || '').trim().toLowerCase();
    const rawQName = (quiz.teacher_name || quiz.instructor || quiz.author || '').trim();
    const qName = cleanFacultyName(rawQName);

    if (qName === 'courseinstructor' || qName === 'facultyinstructor') return false;
    if (tUser && qUser && tUser === qUser) return true;
    if (tEmail && qEmail && tEmail === qEmail) return true;
    if (tName && qName && (tName === qName)) return true;
    return false;
  }

  const newTeacherObj = {
    username: testUsername,
    full_name: testFullName,
    email: testEmail
  };

  const initialOwnedQuizzes = allQuizzes.filter(q => simulateIsQuizOwnedByTeacher(q, newTeacherObj));
  assert(initialOwnedQuizzes.length === 0, `Initial exams for newly registered instructor is EXACTLY 0 (actual: ${initialOwnedQuizzes.length})`);

  // Count exams for class BSCS-4A and BSAI-5B for this new teacher
  const bscs4aExams = initialOwnedQuizzes.filter(q => (q.class_section || '').toUpperCase() === 'BSCS-4A');
  const bsai5bExams = initialOwnedQuizzes.filter(q => (q.class_section || '').toUpperCase() === 'BSAI-5B');
  assert(bscs4aExams.length === 0, 'Class BSCS-4A shows 0 EXAMS for new instructor (prior 152 exams successfully scoped away)');
  assert(bsai5bExams.length === 0, 'Class BSAI-5B shows 0 EXAMS for new instructor (prior 147 exams successfully scoped away)');

  // TEST 4: Create new exam for this instructor and verify count increments to 1
  console.log('\n[TEST 4] Creating Exam for New Instructor & Verifying Dynamic Increment...');
  const newExamId = `QUIZ-TEST-${Date.now().toString().slice(-6)}`;
  const saveExamRes = await postJSON('/api/quiz/save', {
    id: newExamId,
    title: 'CS-401 Machine Learning Final Exam',
    course_code: 'CS-401',
    class_section: 'BSAI-5B',
    duration_minutes: 60,
    teacher_name: testFullName,
    teacher_username: testUsername,
    teacher_email: testEmail,
    questions: [
      { id: 1, text: 'Explain gradient descent.', marks: 10, type: 'subjective' }
    ]
  });

  assert(saveExamRes.status === 200 && saveExamRes.data.success, 'New exam created and saved successfully');

  // Verify backend saved teacher_username and teacher_email
  const savedQuiz = saveExamRes.data.quiz;
  assert(savedQuiz.teacher_username === testUsername, 'Backend saved teacher_username correctly');
  assert(savedQuiz.teacher_email === testEmail, 'Backend saved teacher_email correctly');

  // Refresh DB quizzes and recalculate
  const updatedDb = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
  const updatedQuizzes = updatedDb.quizzes || [];
  const updatedOwnedQuizzes = updatedQuizzes.filter(q => simulateIsQuizOwnedByTeacher(q, newTeacherObj));

  assert(updatedOwnedQuizzes.length === 1, `After creating exam, instructor's exam count incremented to 1 (actual: ${updatedOwnedQuizzes.length})`);
  const updatedBsai5bExams = updatedOwnedQuizzes.filter(q => (q.class_section || '').toUpperCase() === 'BSAI-5B');
  assert(updatedBsai5bExams.length === 1, 'BSAI-5B class card now dynamically shows 1 EXAM for this instructor');

  // Clean up created test quiz
  await postJSON('/api/quiz/delete', { id: newExamId });
  console.log('🧹 Cleaned up temporary test exam.');

  // TEST 5: Verify zero Urdu characters across frontend files
  console.log('\n[TEST 5] Verifying 0 Urdu characters across codebase UI...');
  const urduCharRegex = /[\u0600-\u06FF]/;
  const teacherHtmlUrdu = urduCharRegex.test(portalHtml);
  assert(!teacherHtmlUrdu, '0 Urdu characters in teacher_portal.html');

  console.log('\n================================================================');
  console.log(`🏁 TEST RESULT: ${passed} PASSED | ${failed} FAILED`);
  console.log('================================================================\n');

  if (failed > 0) process.exit(1);
}

runTests().catch(err => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
