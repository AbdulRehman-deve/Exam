const assert = require('assert');
const http = require('http');

console.log('================================================================');
console.log('🧪 TESTING PASSWORD RESET, IMMEDIATE LOGIN & CREDENTIAL SYNC');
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
    const testEmail = 'abdulrehmanhamid107@gmail.com';
    const newPass = 'Pakistan2026!Secure';

    // 1. Request password reset code
    console.log(`\n[TEST 1] Requesting password reset OTP for ${testEmail}...`);
    const forgotRes = await postJSON('/api/auth/forgot-password', {
      email: testEmail,
      role: 'teacher'
    });
    console.log('  Status:', forgotRes.status, 'Response:', forgotRes.json?.message);
    assert.strictEqual(forgotRes.status, 200);
    assert.strictEqual(forgotRes.json?.success, true);
    const simulatedCode = forgotRes.json?.simulated_code;
    assert.ok(simulatedCode, 'Missing simulated reset code');
    console.log(`✅ TEST 1 PASSED: Password reset code generated: [${simulatedCode}]`);

    // 2. Submit password reset with new password
    console.log(`\n[TEST 2] Submitting reset code and setting new password...`);
    const resetRes = await postJSON('/api/auth/reset-password', {
      email: testEmail,
      reset_code: simulatedCode,
      new_password: newPass,
      role: 'teacher'
    });
    console.log('  Status:', resetRes.status, 'Response:', resetRes.json?.message);
    assert.strictEqual(resetRes.status, 200);
    assert.strictEqual(resetRes.json?.success, true);
    assert.ok(resetRes.json?.teacher, 'Response must include teacher profile for immediate auto-login');
    assert.strictEqual(resetRes.json?.teacher?.email, testEmail);
    console.log('✅ TEST 2 PASSED: Password reset successful and returned teacher auth dossier!');

    // 3. Login with newly reset password
    console.log(`\n[TEST 3] Logging in with newly established password: "${newPass}"...`);
    const loginRes = await postJSON('/api/teacher/login', {
      email: testEmail,
      password: newPass
    });
    console.log('  Status:', loginRes.status, 'Response:', loginRes.json?.message);
    assert.strictEqual(loginRes.status, 200, 'Login with new reset password must succeed');
    assert.strictEqual(loginRes.json?.success, true);
    assert.strictEqual(loginRes.json?.teacher?.email, testEmail);
    console.log('✅ TEST 3 PASSED: Login with newly reset password confirmed successful!');

    // 4. Verify wrong password still rejects with 401
    console.log(`\n[TEST 4] Testing intentional wrong password rejection...`);
    const badLoginRes = await postJSON('/api/teacher/login', {
      email: testEmail,
      password: 'DefinitelyWrongPassword999'
    });
    console.log('  Status:', badLoginRes.status, 'Response:', badLoginRes.json?.message);
    assert.strictEqual(badLoginRes.status, 401);
    assert.strictEqual(badLoginRes.json?.success, false);
    console.log('✅ TEST 4 PASSED: Wrong password strictly rejected!');

    console.log('\n================================================================');
    console.log('🎉 ALL RESET & LOGIN VERIFICATION TESTS PASSED (100%)');
    console.log('================================================================');
    process.exit(0);
  } catch (err) {
    console.error('❌ TEST FAILED:', err.message);
    process.exit(1);
  }
})();
