const { readAsset, findAsset } = require('./test_helper');
// ============================================================================
// VERIFICATION TEST SUITE: TEACHER PROFILE EDITING & PHOTO UPLOAD
// ============================================================================

const fs = require('fs');
const path = require('path');
const http = require('http');

console.log('================================================================');
console.log('🧪 TESTING TEACHER PROFILE EDITING & PHOTO UPLOAD CAPABILITIES');
console.log('================================================================\n');

let allPassed = true;
function assert(condition, message) {
  if (!condition) {
    console.error('❌ FAILED: ' + message);
    allPassed = false;
  } else {
    console.log('✅ PASSED: ' + message);
  }
}

function makeRequest(method, pathUrl, body = null) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request({
      hostname: 'localhost',
      port: 3000,
      path: pathUrl,
      method: method,
      headers: {
        'Content-Type': 'application/json',
        ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {})
      }
    }, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, headers: res.headers, data: data ? JSON.parse(data) : null, raw: data });
        } catch (e) {
          resolve({ status: res.statusCode, headers: res.headers, raw: data });
        }
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function run() {
  try {
    // ------------------------------------------------------------------------
    // TEST 1: Check teacher_portal.html structure & elements
    // ------------------------------------------------------------------------
    console.log('[TEST 1] Verifying Modal Elements & Tab Structure in teacher_portal.html...');
    const teacherHtml = readAsset('teacher_portal.html');

    assert(teacherHtml.includes('id="tabBtnTeacherOverview"'), 'Overview tab button present');
    assert(teacherHtml.includes('id="tabBtnTeacherEdit"'), 'Edit Profile & Photo tab button present');
    assert(teacherHtml.includes('id="tabContentTeacherOverview"'), 'Overview tab content container present');
    assert(teacherHtml.includes('id="tabContentTeacherEdit"'), 'Edit tab content container present');
    assert(teacherHtml.includes('id="editTeacherPhotoInput"'), 'Photo file input present');
    assert(teacherHtml.includes('id="editTeacherAvatarPreview"'), 'Avatar preview container present');
    assert(teacherHtml.includes('id="editTeacherFullName"'), 'Full Name input present');
    assert(teacherHtml.includes('id="editTeacherEmail"'), 'Email input present');
    assert(teacherHtml.includes('id="editTeacherDept"'), 'Department input present');
    assert(teacherHtml.includes('handleTeacherPhotoSelect('), 'handleTeacherPhotoSelect() hooked to file change');
    assert(teacherHtml.includes('handleTeacherEdit('), 'handleTeacherEdit() hooked to form submit');

    // ------------------------------------------------------------------------
    // TEST 2: GET /api/teacher/profile returns profile_picture field
    // ------------------------------------------------------------------------
    console.log('\n[TEST 2] Verifying GET /api/teacher/profile API response...');
    const getRes = await makeRequest('GET', '/api/teacher/profile?username=admin');
    assert(getRes.status === 200, 'GET /api/teacher/profile returned 200 OK');
    assert(getRes.data && getRes.data.success === true, 'Response marked success');
    assert(getRes.data.teacher && 'profile_picture' in getRes.data.teacher, 'Teacher object includes profile_picture');
    assert(getRes.data.teacher && 'full_name' in getRes.data.teacher, 'Teacher object includes full_name');
    assert(getRes.data.teacher && 'department' in getRes.data.teacher, 'Teacher object includes department');

    // ------------------------------------------------------------------------
    // TEST 3: POST /api/teacher/profile/update updates name & dept
    // ------------------------------------------------------------------------
    console.log('\n[TEST 3] Verifying POST /api/teacher/profile/update text fields...');
    const originalName = getRes.data.teacher.full_name || 'Abdul Rehman';
    const originalDept = getRes.data.teacher.department || 'Computer Science & Engineering';

    const updateRes = await makeRequest('POST', '/api/teacher/profile/update', {
      username: 'admin',
      full_name: 'Prof. Abdul Rehman',
      email: 'abdulrehmanhamid107@gmail.com',
      department: 'Faculty of Computing',
      designation: 'Lead Proctor & Examiner'
    });

    assert(updateRes.status === 200, 'POST /api/teacher/profile/update returned 200 OK');
    assert(updateRes.data && updateRes.data.success === true, 'Profile update marked success');
    assert(updateRes.data.teacher.full_name === 'Prof. Abdul Rehman', 'Updated full_name reflected in response');
    assert(updateRes.data.teacher.department === 'Faculty of Computing', 'Updated department reflected in response');

    // ------------------------------------------------------------------------
    // TEST 4: POST /api/teacher/profile/update saves base64 image to disk
    // ------------------------------------------------------------------------
    console.log('\n[TEST 4] Verifying Photo Upload & Storage Engine...');
    // 1x1 transparent PNG data URL
    const samplePng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

    const photoRes = await makeRequest('POST', '/api/teacher/profile/update', {
      username: 'admin',
      full_name: 'Prof. Abdul Rehman',
      email: 'abdulrehmanhamid107@gmail.com',
      department: 'Faculty of Computing',
      profile_picture: samplePng
    });

    assert(photoRes.status === 200, 'Photo update returned 200 OK');
    assert(photoRes.data.success === true, 'Photo update marked success');
    const returnedPhoto = photoRes.data.teacher.profile_picture;
    assert(returnedPhoto && (returnedPhoto.startsWith('/uploads/profiles/teachers/') || returnedPhoto.startsWith('data:image/')), 'Teacher profile picture stored as URL or data URL: ' + returnedPhoto);

    // Verify file exists if relative URL was generated
    if (returnedPhoto && returnedPhoto.startsWith('/uploads/')) {
      const cand1 = path.join(__dirname, '..', 'backend', returnedPhoto.replace(/^\//, ''));
      const cand2 = path.join(__dirname, '..', returnedPhoto.replace(/^\//, ''));
      const existsOnDisk = fs.existsSync(cand1) || fs.existsSync(cand2);
      assert(existsOnDisk, 'Image file exists on disk at ' + (fs.existsSync(cand1) ? cand1 : cand2));
    }

    // Restore original profile details
    await makeRequest('POST', '/api/teacher/profile/update', {
      username: 'admin',
      full_name: originalName,
      email: 'abdulrehmanhamid107@gmail.com',
      department: originalDept
    });

    // ------------------------------------------------------------------------
    // TEST 5: Verify zero Urdu characters in portals
    // ------------------------------------------------------------------------
    console.log('\n[TEST 5] Checking Strict 100% English UI in portals...');
    const urduRegex = /[\u0600-\u06FF]/;
    assert(!urduRegex.test(teacherHtml), 'teacher_portal.html has 0 Urdu characters');

    console.log('\n================================================================');
    if (allPassed) {
      console.log('🏁 ALL TEACHER PROFILE & PHOTO UPLOAD TESTS PASSED (100% SUCCESS)');
      console.log('================================================================');
      process.exit(0);
    } else {
      console.error('💥 SOME TESTS FAILED');
      console.log('================================================================');
      process.exit(1);
    }
  } catch (err) {
    console.error('Test error:', err);
    process.exit(1);
  }
}

run();

