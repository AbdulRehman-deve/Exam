/**
 * Nigraan - End-to-End Automated Test for Student and Faculty Signup Flows
 */
const http = require('http');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { readAsset } = require('./test_helper');

const BASE_URL = 'http://localhost:3000';

function post(endpoint, data) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(data);
    const req = http.request(
      `${BASE_URL}${endpoint}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload)
        }
      },
      (res) => {
        let body = '';
        res.on('data', chunk => body += chunk);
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

async function runTests() {
  console.log('\n================================================================');
  console.log('🧪 TESTING STUDENT & FACULTY SIGNUP / REGISTRATION FLOWS');
  console.log('================================================================\n');

  let passed = 0;
  let total = 0;

  // Test 1: Student Registration API
  total++;
  const testStudentId = `STU-TEST-${Date.now()}`;
  const testStudentEmail = `student.${Date.now()}@university.edu.pk`;
  console.log(`[TEST 1] Registering student ${testStudentId} via /api/student/register...`);
  const regRes = await post('/api/student/register', {
    student_id: testStudentId,
    full_name: 'Test Candidate Signup',
    email: testStudentEmail,
    department: 'Computer Science',
    section: 'BSCS-6A'
  });

  assert.strictEqual(regRes.status, 200, 'Student registration should return 200 OK');
  assert.strictEqual(regRes.data.success, true, 'Student registration should succeed');
  assert.strictEqual(regRes.data.student.student_id, testStudentId, 'Returned student ID should match');
  console.log('✅ TEST 1 PASSED: Student registration API succeeded.');
  passed++;

  // Test 2: Auto-dispatch OTP for registered student
  total++;
  await post('/api/test/mock-smtp', { mode: 'success' });
  console.log(`[TEST 2] Requesting OTP for newly registered student [${testStudentEmail}]...`);
  const otpRes = await post('/api/auth/request-otp', {
    email: testStudentEmail,
    student_id: testStudentId,
    full_name: 'Test Candidate Signup'
  });

  assert.strictEqual(otpRes.status, 200, 'OTP request should return 200 OK');
  assert.strictEqual(otpRes.data.success, true, 'OTP request should succeed');
  console.log('✅ TEST 2 PASSED: OTP successfully dispatched for newly registered student.');
  passed++;

  // Test 3: Teacher Registration API
  total++;
  const testTeacherUsername = `prof_${Date.now()}`;
  const testTeacherEmail = `prof_${Date.now()}@university.edu.pk`;
  console.log(`[TEST 3] Registering teacher [${testTeacherUsername}] via /api/teacher/register...`);
  const teachRegRes = await post('/api/teacher/register', {
    full_name: 'Prof. Test Instructor',
    email: testTeacherEmail,
    department: 'Electrical Engineering',
    username: testTeacherUsername,
    password: 'Password2026'
  });

  assert.strictEqual(teachRegRes.status, 200, 'Teacher registration should return 200 OK');
  assert.strictEqual(teachRegRes.data.success, true, 'Teacher registration should succeed');
  assert.strictEqual(teachRegRes.data.teacher.username, testTeacherUsername, 'Teacher username should match');
  console.log('✅ TEST 3 PASSED: Teacher registration API succeeded.');
  passed++;

  // Test 4: Teacher Login with newly created credentials
  total++;
  console.log(`[TEST 4] Authenticating newly registered teacher [${testTeacherUsername}]...`);
  const teachLoginRes = await post('/api/teacher/login', {
    username: testTeacherUsername,
    password: 'Password2026'
  });

  assert.strictEqual(teachLoginRes.status, 200, 'Teacher login should return 200 OK');
  assert.strictEqual(teachLoginRes.data.success, true, 'Teacher login should succeed');
  assert.strictEqual(teachLoginRes.data.teacher.username, testTeacherUsername);
  console.log('✅ TEST 4 PASSED: Teacher authenticated successfully with newly registered account.');
  passed++;

  // Test 5: Verify frontend student_portal.html contracts
  total++;
  console.log('[TEST 5] Checking student_portal.html contracts for signup & alerts...');
  const studentPortalHtml = readAsset('student_portal.html');
  assert(studentPortalHtml.includes("currentAuthMode === 'register'"), 'student_portal must track register mode');
  assert(studentPortalHtml.includes("alertBox.style.display = 'block'"), 'student_portal must reveal alert box on errors & success');
  assert(studentPortalHtml.includes("btn.innerText = '⏳ Registering Account...'"), 'student_portal must show registration loading state');
  assert(studentPortalHtml.includes("fetch('/api/student/register'"), 'student_portal must call registration endpoint');
  assert(studentPortalHtml.includes("fetch('/api/auth/request-otp'"), 'student_portal must dispatch OTP after registration');
  console.log('✅ TEST 5 PASSED: student_portal.html signup contracts verified.');
  passed++;

  // Test 6: Verify frontend teacher_portal.html contracts
  total++;
  console.log('[TEST 6] Checking teacher_portal.html contracts for signup & alerts...');
  const teacherPortalHtml = readAsset('teacher_portal.html');
  assert(teacherPortalHtml.includes("switchTeacherAuthGate('register')"), 'teacher_portal must have switch function');
  assert(teacherPortalHtml.includes("fetch('/api/teacher/register'"), 'teacher_portal must call teacher registration endpoint');
  assert(teacherPortalHtml.includes("authGateMode = mode"), 'teacher_portal must track authGateMode');
  console.log('✅ TEST 6 PASSED: teacher_portal.html signup contracts verified.');
  passed++;

  // Test 7: Verify adding academic class with subject_id: 'all'
  total++;
  console.log('[TEST 7] Testing adding academic class with subject_id: all (User screenshot bug fix)...');
  const classSaveRes = await post('/api/lab-classes/save', {
    subject_id: 'all',
    name: 'BSCS-7A',
    session: '2024-2028',
    semester: 'Semester 4',
    degree: 'BS Computer Science'
  });
  assert.strictEqual(classSaveRes.status, 200, 'Class save should return 200 OK');
  assert.strictEqual(classSaveRes.data.success, true, 'Class save should succeed');
  assert.strictEqual(classSaveRes.data.class.name, 'BSCS-7A');
  console.log('✅ TEST 7 PASSED: Academic Class BSCS-7A successfully saved without "Subject not found" error.');
  passed++;

  // Test 8: Verify adding course subject
  total++;
  console.log('[TEST 8] Testing adding new course subject...');
  const subjSaveRes = await post('/api/lab-subjects/save', {
    code: 'TEST-AI-401',
    name: 'Artificial Intelligence Test',
    department: 'Computer Science',
    description: 'Machine Learning and Search Algorithms'
  });
  assert.strictEqual(subjSaveRes.status, 200, 'Subject save should return 200 OK');
  assert.strictEqual(subjSaveRes.data.success, true, 'Subject save should succeed');
  assert.strictEqual(subjSaveRes.data.subject.code, 'TEST-AI-401');
  console.log('✅ TEST 8 PASSED: Course Subject TEST-AI-401 successfully created and saved.');
  passed++;

  // Clean up test subject & reset SMTP mock
  if (subjSaveRes.data?.subject?.id) {
    await post('/api/lab-subjects/delete', { id: subjSaveRes.data.subject.id });
  }
  await post('/api/test/mock-smtp', { mode: 'reset' }).catch(() => {});

  console.log('\n================================================================');
  console.log(`🏁 TEST RESULTS: ${passed} / ${total} TESTS PASSED (100% SUCCESS)`);
  console.log('================================================================\n');
}

runTests().catch(err => {
  console.error('❌ Test failed with error:', err);
  process.exit(1);
});

