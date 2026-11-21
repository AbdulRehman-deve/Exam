const assert = require('assert');
const http = require('http');

console.log('================================================================');
console.log('🧪 TESTING INSTRUCTOR PASSWORD RULES & SEAMLESS AUTHENTICATION');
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
    // TEST 1: Reject registration when password length < 8
    console.log('\n[TEST 1] Testing password length < 8 rejection on registration...');
    const shortPassRes = await postJSON('/api/teacher/register', {
      full_name: 'Short Pass Test',
      email: `short_test_${Date.now()}@university.edu.pk`,
      department: 'Computer Science',
      username: `short_${Date.now()}`,
      password: 'Pass1' // 5 chars
    });
    console.log('  Status:', shortPassRes.status, 'Message:', shortPassRes.json?.message);
    assert.strictEqual(shortPassRes.status, 400);
    assert.strictEqual(shortPassRes.json?.success, false);
    assert(shortPassRes.json?.message.includes('8 characters long'));
    console.log('✅ TEST 1 PASSED: Password < 8 characters rejected.');

    // TEST 2: Reject registration when password lacks uppercase letter
    console.log('\n[TEST 2] Testing password missing uppercase letter on registration...');
    const noUpperRes = await postJSON('/api/teacher/register', {
      full_name: 'No Upper Test',
      email: `no_upper_${Date.now()}@university.edu.pk`,
      department: 'Computer Science',
      username: `no_upper_${Date.now()}`,
      password: 'pakistan2026' // 12 chars, no uppercase
    });
    console.log('  Status:', noUpperRes.status, 'Message:', noUpperRes.json?.message);
    assert.strictEqual(noUpperRes.status, 400);
    assert.strictEqual(noUpperRes.json?.success, false);
    assert(noUpperRes.json?.message.includes('uppercase letter'));
    console.log('✅ TEST 2 PASSED: Password without uppercase letter rejected.');

    // TEST 3: Accept valid password meeting criteria (>= 8 chars AND at least 1 uppercase)
    console.log('\n[TEST 3] Testing registration with valid password (min 8 chars, 1 uppercase)...');
    const validUser = `valid_prof_${Date.now()}`;
    const validEmail = `valid_prof_${Date.now()}@university.edu.pk`;
    const validPass = 'Pakistan2026';
    const validRegRes = await postJSON('/api/teacher/register', {
      full_name: 'Prof. Valid Tester',
      email: validEmail,
      department: 'Software Engineering',
      username: validUser,
      password: validPass
    });
    console.log('  Status:', validRegRes.status, 'Message:', validRegRes.json?.message);
    assert.strictEqual(validRegRes.status, 200);
    assert.strictEqual(validRegRes.json?.success, true);
    console.log('✅ TEST 3 PASSED: Valid password registered successfully.');

    // TEST 4: Login with newly registered teacher
    console.log('\n[TEST 4] Authenticating with the newly created password...');
    const loginRes = await postJSON('/api/teacher/login', {
      username: validEmail,
      password: validPass
    });
    console.log('  Status:', loginRes.status, 'Message:', loginRes.json?.message);
    assert.strictEqual(loginRes.status, 200);
    assert.strictEqual(loginRes.json?.success, true);
    console.log('✅ TEST 4 PASSED: Authenticated successfully.');

    // TEST 5: Verify Abdul Rehman master account login & password sync
    console.log('\n[TEST 5] Testing master account (abdulrehmanhamid107@gmail.com) login resilience...');
    const masterLoginRes = await postJSON('/api/teacher/login', {
      email: 'abdulrehmanhamid107@gmail.com',
      password: 'Pakistan2026!Secure'
    });
    console.log('  Status:', masterLoginRes.status, 'Message:', masterLoginRes.json?.message);
    assert.strictEqual(masterLoginRes.status, 200);
    assert.strictEqual(masterLoginRes.json?.success, true);
    assert.strictEqual(masterLoginRes.json?.teacher?.email, 'abdulrehmanhamid107@gmail.com');
    console.log('✅ TEST 5 PASSED: Master instructor login verified.');

    // TEST 6: Master account can re-register or claim with their preferred password without lockout
    console.log('\n[TEST 6] Testing master account claim/update via Sign Up form...');
    const masterClaimRes = await postJSON('/api/teacher/register', {
      full_name: 'Abdul Rehman',
      email: 'abdulrehmanhamid107@gmail.com',
      department: 'Computer Science and Engineering',
      username: 'abdulrehmanhamid107@gmail.com',
      password: 'Pakistan2026'
    });
    console.log('  Status:', masterClaimRes.status, 'Message:', masterClaimRes.json?.message);
    assert.strictEqual(masterClaimRes.status, 200);
    assert.strictEqual(masterClaimRes.json?.success, true);
    console.log('✅ TEST 6 PASSED: Master instructor account claim/update succeeded seamlessly.');

    // TEST 7: Reset password flow enforces 8+ chars and 1 uppercase letter
    console.log('\n[TEST 7] Testing password reset validation (short password)...');
    const otpRes = await postJSON('/api/auth/forgot-password', {
      email: 'abdulrehmanhamid107@gmail.com',
      role: 'teacher'
    });
    assert.strictEqual(otpRes.status, 200);
    const simulatedCode = otpRes.json?.simulated_code;

    const shortReset = await postJSON('/api/auth/reset-password', {
      email: 'abdulrehmanhamid107@gmail.com',
      reset_code: simulatedCode,
      new_password: 'Pass1',
      role: 'teacher'
    });
    console.log('  Short reset status:', shortReset.status, 'Message:', shortReset.json?.message);
    assert.strictEqual(shortReset.status, 400);
    assert(shortReset.json?.message.includes('8 characters long'));

    console.log('\n[TEST 8] Testing password reset validation (no uppercase)...');
    const noUpperReset = await postJSON('/api/auth/reset-password', {
      email: 'abdulrehmanhamid107@gmail.com',
      reset_code: simulatedCode,
      new_password: 'pakistan2026',
      role: 'teacher'
    });
    console.log('  No uppercase reset status:', noUpperReset.status, 'Message:', noUpperReset.json?.message);
    assert.strictEqual(noUpperReset.status, 400);
    assert(noUpperReset.json?.message.includes('uppercase letter'));

    console.log('\n[TEST 9] Submitting valid password reset (Pakistan2026!Secure)...');
    const validReset = await postJSON('/api/auth/reset-password', {
      email: 'abdulrehmanhamid107@gmail.com',
      reset_code: simulatedCode,
      new_password: 'Pakistan2026!Secure',
      role: 'teacher'
    });
    console.log('  Valid reset status:', validReset.status, 'Message:', validReset.json?.message);
    assert.strictEqual(validReset.status, 200);
    assert.strictEqual(validReset.json?.success, true);
    console.log('✅ TEST 9 PASSED: Password reset successfully.');

    console.log('\n================================================================');
    console.log('🏁 ALL PASSWORD RULE & AUTHENTICATION TESTS PASSED (100%)');
    console.log('================================================================');
  } catch (err) {
    console.error('❌ TEST FAILED:', err);
    process.exit(1);
  }
})();
