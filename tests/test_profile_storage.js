// ============================================================================
// Nigraan — Profile Storage & Backend Organization Automated Test Suite
// ============================================================================
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const BASE_URL = 'http://localhost:3000';

// 1x1 transparent GIF/PNG base64 test image
const SAMPLE_BASE64_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const SAMPLE_BASE64_JPG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

function getDiskPath(...parts) {
  const candidates = [
    path.join(__dirname, '..', 'backend', ...parts),
    path.join(__dirname, ...parts),
    path.join(process.cwd(), 'backend', ...parts),
    path.join(process.cwd(), ...parts)
  ];
  return candidates.find(p => fs.existsSync(p)) || candidates[0];
}

async function runTests() {
  console.log('================================================================================');
  console.log('📁 STARTING PROFILE STORAGE & BACKEND ORGANIZATION TEST SUITE');
  console.log('================================================================================\n');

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

  const testStudentId = 'FA22-BCS-9999001';
  const testTeacherUser = 'prof_test_proctor';

  // TEST 1: Upload Student Profile Picture via API
  let studentPhotoUrl = '';
  await test('Upload student photo linked with Roll Number (FA22-BCS-9999001)', async () => {
    const res = await fetch(`${BASE_URL}/api/upload/profile-picture`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_type: 'student',
        user_id: testStudentId,
        roll_number: testStudentId,
        image: SAMPLE_BASE64_PNG
      })
    });
    assert.strictEqual(res.status, 200, 'HTTP status should be 200');
    const data = await res.json();
    assert.strictEqual(data.success, true, 'Upload should succeed');
    assert(data.url.includes('/uploads/profiles/students/FA22-BCS-9999001.png'), `URL must be organized under /uploads/profiles/students/: ${data.url}`);
    studentPhotoUrl = data.url;

    // Verify physical file on disk
    const diskPath = getDiskPath('uploads', 'profiles', 'students', 'FA22-BCS-9999001.png');
    assert(fs.existsSync(diskPath), `Physical file must exist on disk at: ${diskPath}`);
    const stat = fs.statSync(diskPath);
    assert(stat.size > 0, 'File must not be empty');
  });

  // TEST 2: Static HTTP Delivery of Student Photo
  await test('Deliver student photo via static Express endpoint (/uploads/profiles/students/...)', async () => {
    const res = await fetch(`${BASE_URL}${studentPhotoUrl}`);
    assert.strictEqual(res.status, 200, 'Static image should return 200 OK');
    const contentType = res.headers.get('content-type') || '';
    assert(contentType.includes('image/png'), `Content-Type should be image/png, got: ${contentType}`);
  });

  // TEST 3: Student Profile Query returns backend stored photo
  await test('GET /api/student/profile returns persistent backend photo URL', async () => {
    const res = await fetch(`${BASE_URL}/api/student/profile?student_id=${testStudentId}`);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.student.avatar, studentPhotoUrl, 'Avatar should match stored file URL');
    assert.strictEqual(data.student.profile_picture, studentPhotoUrl, 'profile_picture should match stored file URL');
  });

  // TEST 4: Upload Teacher Profile Picture to separate folder
  let teacherPhotoUrl = '';
  await test('Upload teacher photo to dedicated faculty folder (uploads/profiles/teachers/)', async () => {
    const res = await fetch(`${BASE_URL}/api/upload/profile-picture`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_type: 'teacher',
        user_id: testTeacherUser,
        username: testTeacherUser,
        image: SAMPLE_BASE64_JPG
      })
    });
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert(data.url.includes(`/uploads/profiles/teachers/${testTeacherUser}.jpg`), `Teacher photo must be in /uploads/profiles/teachers/: ${data.url}`);
    teacherPhotoUrl = data.url;

    const diskPath = getDiskPath('uploads', 'profiles', 'teachers', `${testTeacherUser}.jpg`);
    assert(fs.existsSync(diskPath), `Physical teacher file must exist on disk at: ${diskPath}`);
  });

  // TEST 5: Verify Isolation between Students and Teachers folders
  await test('Strict Isolation: Student and Teacher photos stored in separated directories', async () => {
    const studentDiskPath = getDiskPath('uploads', 'profiles', 'students', 'FA22-BCS-9999001.png');
    const teacherDiskPath = getDiskPath('uploads', 'profiles', 'teachers', `${testTeacherUser}.jpg`);

    assert(fs.existsSync(studentDiskPath), 'Student file exists in students/ folder');
    assert(fs.existsSync(teacherDiskPath), 'Teacher file exists in teachers/ folder');

    // Cross-check: student file must NOT be in teachers folder, and vice versa
    const studentInTeacherDir = getDiskPath('uploads', 'profiles', 'teachers', 'FA22-BCS-9999001.png');
    const teacherInStudentDir = getDiskPath('uploads', 'profiles', 'students', `${testTeacherUser}.jpg`);

    assert(!fs.existsSync(studentInTeacherDir), 'Student file must not leak into teachers directory');
    assert(!fs.existsSync(teacherInStudentDir), 'Teacher file must not leak into students directory');
  });

  // TEST 6: Profile update via /api/student/profile/update automatically routes through backend storage
  await test('POST /api/student/profile/update saves photo to backend disk without raw base64 bloat', async () => {
    const testRoll2 = 'FA22-BCS-9999002';
    const res = await fetch(`${BASE_URL}/api/student/profile/update`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        student_id: testRoll2,
        full_name: 'Test Student Two',
        email: 'student2@university.edu.pk',
        avatar: SAMPLE_BASE64_PNG
      })
    });
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert(data.student.avatar.startsWith('/uploads/profiles/students/FA22-BCS-9999002'), `Saved URL should be relative path: ${data.student.avatar}`);
    assert(!data.student.avatar.startsWith('data:image'), 'Must NOT save raw base64 data to MongoDB');

    const diskPath = getDiskPath('uploads', 'profiles', 'students', 'FA22-BCS-9999002.png');
    assert(fs.existsSync(diskPath), 'Photo file must exist on backend disk');
  });

  // TEST 7: Replace / Re-upload cleans up previous file extension
  await test('Re-upload photo with different extension replaces old file (no duplicates)', async () => {
    // Current file is .png. Now upload as .jpg
    const res = await fetch(`${BASE_URL}/api/upload/profile-picture`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_type: 'student',
        user_id: testStudentId,
        image: SAMPLE_BASE64_JPG
      })
    });
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert(data.url.endsWith('.jpg'), `New file should be .jpg: ${data.url}`);

    const oldPngPath = getDiskPath('uploads', 'profiles', 'students', `${testStudentId}.png`);
    const newJpgPath = getDiskPath('uploads', 'profiles', `${data.url.replace('/uploads/profiles/', '')}`);

    assert(fs.existsSync(newJpgPath), 'New JPG file must exist');
    assert(!fs.existsSync(oldPngPath), 'Old PNG file should have been cleaned up automatically');
  });

  // TEST 8: Delete Profile Picture removes file from backend disk & clears database
  await test('DELETE /api/upload/profile-picture deletes file from disk and clears database', async () => {
    const res = await fetch(`${BASE_URL}/api/upload/profile-picture`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_type: 'student',
        user_id: testStudentId
      })
    });
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);

    // Verify file deleted from disk
    const jpgPath = getDiskPath('uploads', 'profiles', 'students', `${testStudentId}.jpg`);
    assert(!fs.existsSync(jpgPath), 'File must be deleted from backend disk');

    // Verify database record has cleared avatar
    const checkRes = await fetch(`${BASE_URL}/api/student/profile?student_id=${testStudentId}`);
    const checkData = await checkRes.json();
    assert.strictEqual(checkData.student.avatar, '', 'Avatar field must be cleared in database');
  });

  // Clean up student 2 and teacher test files
  try {
    fs.unlinkSync(getDiskPath('uploads', 'profiles', 'students', 'FA22-BCS-9999002.png'));
  } catch (e) { }
  try {
    fs.unlinkSync(getDiskPath('uploads', 'profiles', 'teachers', `${testTeacherUser}.jpg`));
  } catch (e) { }

  console.log('\n================================================================================');
  console.log(`🏁 PROFILE STORAGE TEST SUITE: ${passed} / ${total} TESTS PASSED (${Math.round((passed / total) * 100)}%)`);
  console.log('================================================================================\n');

  if (passed !== total) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});

