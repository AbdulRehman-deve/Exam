const assert = require('assert');
const http = require('http');

console.log('================================================================');
console.log('🧪 TESTING PERMANENT TEACHER PROFILE PICTURE PERSISTENCE & SYNC');
console.log('================================================================');

function request(method, path, body) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request({
      hostname: 'localhost',
      port: 3000,
      path: path,
      method: method,
      headers: {
        ...(payload ? {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload)
        } : {})
      }
    }, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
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
  try {
    const testEmail = 'abdulrehmanhamid107@gmail.com';
    const testUsername = 'admin';
    const dummyBase64 = 'data:image/jpeg;base64,' + Buffer.from('test-image-data-permanent').toString('base64');

    // TEST 1: Update teacher profile with profile picture
    console.log('\n[TEST 1] Uploading permanent profile picture via /api/teacher/profile/update...');
    const updateRes = await request('POST', '/api/teacher/profile/update', {
      username: testUsername,
      email: testEmail,
      full_name: 'Abdul Rehman',
      department: 'Computer Science and Engineering',
      designation: 'Lead Proctor & Examiner',
      profile_picture: dummyBase64
    });
    console.log('  Status:', updateRes.status, 'Message:', updateRes.json?.message);
    assert.strictEqual(updateRes.status, 200);
    assert.strictEqual(updateRes.json?.success, true);
    assert(updateRes.json?.teacher?.profile_picture, 'profile_picture should be returned in update');
    assert.strictEqual(updateRes.json?.teacher?.profile_picture, dummyBase64);
    console.log('✅ TEST 1 PASSED: Profile picture successfully saved to database!');

    // TEST 2: GET /api/teacher/profile returns the saved profile picture
    console.log('\n[TEST 2] Verifying GET /api/teacher/profile returns saved profile picture...');
    const getRes = await request('GET', `/api/teacher/profile?email=${encodeURIComponent(testEmail)}`);
    console.log('  Status:', getRes.status, 'Profile Picture length:', getRes.json?.teacher?.profile_picture?.length);
    assert.strictEqual(getRes.status, 200);
    assert.strictEqual(getRes.json?.teacher?.profile_picture, dummyBase64);
    console.log('✅ TEST 2 PASSED: GET profile endpoint preserved profile picture!');

    // TEST 3: Login via /api/teacher/login returns the profile picture
    console.log('\n[TEST 3] Verifying POST /api/teacher/login returns profile picture...');
    const loginRes = await request('POST', '/api/teacher/login', {
      email: testEmail,
      password: 'Pakistan2026!Secure'
    });
    console.log('  Status:', loginRes.status, 'Login profile_picture:', loginRes.json?.teacher?.profile_picture ? 'Present' : 'Missing');
    assert.strictEqual(loginRes.status, 200);
    assert.strictEqual(loginRes.json?.teacher?.profile_picture, dummyBase64, 'Login must include profile_picture');
    console.log('✅ TEST 3 PASSED: Login endpoint preserved and returned profile picture!');

    // TEST 4: Register/Claim via /api/teacher/register returns profile picture
    console.log('\n[TEST 4] Verifying POST /api/teacher/register returns profile picture...');
    const regRes = await request('POST', '/api/teacher/register', {
      full_name: 'Abdul Rehman',
      email: testEmail,
      department: 'Computer Science and Engineering',
      username: testUsername,
      password: 'Pakistan2026!Secure'
    });
    console.log('  Status:', regRes.status, 'Register profile_picture:', regRes.json?.teacher?.profile_picture ? 'Present' : 'Missing');
    assert.strictEqual(regRes.status, 200);
    assert.strictEqual(regRes.json?.teacher?.profile_picture, dummyBase64, 'Register must preserve profile_picture');
    console.log('✅ TEST 4 PASSED: Register endpoint preserved and returned profile picture!');

    // TEST 5: Subsequent GET after login still returns permanent profile picture
    console.log('\n[TEST 5] Confirming profile picture remains intact without disappearing...');
    const checkRes = await request('GET', `/api/teacher/profile?username=${encodeURIComponent(testUsername)}`);
    assert.strictEqual(checkRes.status, 200);
    assert.strictEqual(checkRes.json?.teacher?.profile_picture, dummyBase64);
    console.log('✅ TEST 5 PASSED: Profile picture is 100% permanent and immutable across operations!');

    console.log('\n================================================================');
    console.log('🏁 ALL TEACHER PROFILE PICTURE TESTS PASSED (100% SUCCESS)');
    console.log('================================================================');
  } catch (err) {
    console.error('❌ TEST FAILED:', err);
    process.exit(1);
  }
})();
