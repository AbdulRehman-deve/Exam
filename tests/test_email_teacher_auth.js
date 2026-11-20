const assert = require('assert');
const http = require('http');

console.log('================================================================');
console.log('🧪 TESTING PURE EMAIL-BASED TEACHER REGISTRATION & LOGIN');
console.log('================================================================');

function postJSON(path, body) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(body);
    const req = http.request({
      hostname: 'localhost',
      port: 3000,
      path: path,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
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
    req.write(payload);
    req.end();
  });
}

(async () => {
  try {
    // 1. Login with Abdul Rehman's email
    console.log('\n[TEST 1] Logging in with email: abdulrehmanhamid107@gmail.com...');
    const login1 = await postJSON('/api/teacher/login', {
      email: 'abdulrehmanhamid107@gmail.com',
      password: 'admin'
    });
    console.log('  Status:', login1.status, 'Response:', login1.json?.message);
    assert.strictEqual(login1.status, 200, 'Login with email failed');
    assert.strictEqual(login1.json?.success, true);
    assert.strictEqual(login1.json?.teacher?.email, 'abdulrehmanhamid107@gmail.com');
    console.log('✅ TEST 1 PASSED: Email login successful!');

    // 2. Register with Abdul Rehman's email (Idempotent / account update with same or updated password)
    console.log('\n[TEST 2] Registering with existing email: abdulrehmanhamid107@gmail.com...');
    const reg1 = await postJSON('/api/teacher/register', {
      full_name: 'Abdul Rehman',
      email: 'abdulrehmanhamid107@gmail.com',
      department: 'Computer Science and Engineering',
      password: 'admin'
    });
    console.log('  Status:', reg1.status, 'Response:', reg1.json?.message);
    assert.strictEqual(reg1.status, 200, 'Register with existing credentials should authenticate cleanly');
    assert.strictEqual(reg1.json?.success, true);
    assert.ok(!reg1.json?.message?.toLowerCase().includes('username'), 'Message must not mention username');
    console.log('✅ TEST 2 PASSED: Idempotent registration with email succeeded!');

    // 3. Register brand new instructor with email only
    const newEmail = `instructor_${Date.now()}@university.edu.pk`;
    console.log(`\n[TEST 3] Registering brand new instructor: ${newEmail}...`);
    const reg2 = await postJSON('/api/teacher/register', {
      full_name: 'Dr. Test Instructor',
      email: newEmail,
      department: 'Software Engineering',
      password: 'SecretPassword123'
    });
    console.log('  Status:', reg2.status, 'Response:', reg2.json?.message);
    assert.strictEqual(reg2.status, 200, 'New instructor registration failed');
    assert.strictEqual(reg2.json?.success, true);
    assert.strictEqual(reg2.json?.teacher?.email, newEmail);
    console.log('✅ TEST 3 PASSED: New instructor registered via email!');

    // 4. Login new instructor using only email
    console.log(`\n[TEST 4] Logging in new instructor with email: ${newEmail}...`);
    const login2 = await postJSON('/api/teacher/login', {
      email: newEmail,
      password: 'SecretPassword123'
    });
    console.log('  Status:', login2.status, 'Response:', login2.json?.message);
    assert.strictEqual(login2.status, 200, 'New instructor email login failed');
    assert.strictEqual(login2.json?.success, true);
    assert.strictEqual(login2.json?.teacher?.email, newEmail);
    console.log('✅ TEST 4 PASSED: New instructor email login verified!');

    // 5. Try registering with wrong password on existing account
    console.log(`\n[TEST 5] Attempting duplicate registration with different password...`);
    const dupReg = await postJSON('/api/teacher/register', {
      full_name: 'Imposter',
      email: newEmail,
      department: 'Software Engineering',
      password: 'WrongPassword999'
    });
    console.log('  Status:', dupReg.status, 'Response:', dupReg.json?.message);
    assert.strictEqual(dupReg.status, 400, 'Should reject duplicate registration with different password');
    assert.strictEqual(dupReg.json?.email_exists, true);
    assert.ok(dupReg.json?.message?.includes('already registered with an instructor account'), 'Must state email is already registered');
    assert.ok(!dupReg.json?.message?.toLowerCase().includes('username'), 'Must NEVER mention username');
    console.log('✅ TEST 5 PASSED: Clear email duplicate error message with ZERO username mentions!');

    console.log('\n================================================================');
    console.log('🎉 ALL PURE EMAIL TEACHER AUTH TESTS PASSED (100%)');
    console.log('================================================================');
    process.exit(0);
  } catch (err) {
    console.error('❌ TEST FAILED:', err.message);
    process.exit(1);
  }
})();
