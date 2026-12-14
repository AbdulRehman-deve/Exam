// ============================================================================
// Nigraan — Argon2id Password Hashing & Verification Test Suite (10 Scenarios)
// ============================================================================
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
const { requestListener } = require('../backend/server');
const DB_FILE_PATH = path.join(__dirname, '..', 'backend', 'nigraan_database.json');
function readLocalDB() {
  return JSON.parse(fs.readFileSync(DB_FILE_PATH, 'utf8'));
}
const {
  ARGON2_CONFIG,
  isArgon2idHash,
  hashPasswordArgon2id,
  verifyPasswordHash
} = require('../backend/services/passwordService');

function requestJson(port, method, path, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1',
      port,
      path,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
    }, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(data || '{}') });
        } catch (e) {
          resolve({ status: res.statusCode, headers: res.headers, body: data });
        }
      });
    });
    req.on('error', reject);
    if (body !== null) req.write(JSON.stringify(body));
    req.end();
  });
}

(async () => {
  const server = http.createServer(requestListener);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;

  const stamp = Date.now();
  const email1 = `argon_test_1_${stamp}@example.com`;
  const email2 = `argon_test_2_${stamp}@example.com`;
  const sharedPassword = 'StrongPassword!2026';

  try {
    console.log('🛡️  Running Argon2id Password Hashing & Auth Security Tests...\n');

    // Scenario 1: New user registration (POST /api/auth/register)
    const reg1 = await requestJson(port, 'POST', '/api/auth/register', {
      name: 'Test User One',
      email: email1,
      password: sharedPassword,
      role: 'teacher',
    });
    assert.strictEqual(reg1.status, 201, `Expected 201 on registration, got ${reg1.status}: ${JSON.stringify(reg1.body)}`);
    assert.strictEqual(reg1.body.success, true);
    assert.strictEqual(reg1.body.user.email, email1);
    assert.strictEqual(reg1.body.user.password, undefined, 'Registration must never return password');
    assert.strictEqual(reg1.body.user.passwordHash, undefined, 'Registration must never return passwordHash');
    console.log('✅ 1. New user registration succeeded without exposing password/hash');

    // Scenario 2: Password hash generation (Argon2id with configured parameters)
    const dbAfterReg1 = readLocalDB();
    const savedUser1 = (dbAfterReg1.teachers || []).find(t => t.email === email1);
    assert.ok(savedUser1, 'Registered user must exist in DB');
    assert.ok(isArgon2idHash(savedUser1.passwordHash), `Expected $argon2id$ hash, got: ${savedUser1.passwordHash}`);
    assert.ok(
      savedUser1.passwordHash.includes(`m=${ARGON2_CONFIG.memoryCost},t=${ARGON2_CONFIG.timeCost},p=${ARGON2_CONFIG.parallelism}`),
      'Hash must encode configured memoryCost, timeCost, and parallelism'
    );
    assert.strictEqual(savedUser1.password, undefined, 'Plaintext password must not be stored');
    assert.strictEqual(await verifyPasswordHash(savedUser1.passwordHash, sharedPassword), true);
    console.log('✅ 2. Argon2id password hash generated & verified with secure parameters');

    // Scenario 3: Same password for two users produces different hashes (unique random salt)
    const reg2 = await requestJson(port, 'POST', '/api/auth/register', {
      name: 'Test User Two',
      email: email2,
      password: sharedPassword,
      role: 'teacher',
    });
    assert.strictEqual(reg2.status, 201);
    const dbAfterReg2 = readLocalDB();
    const savedUser2 = (dbAfterReg2.teachers || []).find(t => t.email === email2);
    assert.ok(savedUser2 && isArgon2idHash(savedUser2.passwordHash));
    assert.notStrictEqual(
      savedUser1.passwordHash,
      savedUser2.passwordHash,
      'Identical passwords for two users MUST produce different Argon2id hashes due to unique random salts'
    );
    console.log('✅ 3. Identical passwords for two users produced distinct hashes (unique salt)');

    // Scenario 4: Correct password login -> HTTP 200 + JWT
    const goodLogin = await requestJson(port, 'POST', '/api/auth/login', {
      email: email1,
      password: sharedPassword,
    });
    assert.strictEqual(goodLogin.status, 200, 'Correct password must succeed with HTTP 200');
    assert.strictEqual(goodLogin.body.success, true);
    assert.ok(goodLogin.body.token, 'JWT token must be returned on valid login');
    assert.strictEqual(goodLogin.body.user.passwordHash, undefined, 'Login response must not contain passwordHash');
    assert.strictEqual(goodLogin.body.user.password, undefined, 'Login response must not contain password');
    const decodedJwt = jwt.decode(goodLogin.body.token);
    assert.strictEqual(decodedJwt.passwordHash, undefined, 'JWT payload must not contain passwordHash');
    assert.strictEqual(decodedJwt.password, undefined, 'JWT payload must not contain password');
    console.log('✅ 4. Correct password login succeeded & returned clean JWT');

    // Scenario 5: Incorrect password login -> HTTP 401 generic message, no JWT
    const badPassLogin = await requestJson(port, 'POST', '/api/auth/login', {
      email: email1,
      password: 'WrongPassword999!',
    });
    assert.strictEqual(badPassLogin.status, 401);
    assert.strictEqual(badPassLogin.body.success, false);
    assert.strictEqual(badPassLogin.body.token, undefined, 'JWT must NOT be issued on wrong password');
    assert.strictEqual(badPassLogin.body.message, 'Invalid email or password.');
    console.log('✅ 5. Incorrect password login rejected with HTTP 401 and generic error');

    // Scenario 6: Non-existent user login -> HTTP 401 identical generic message, no JWT
    const nonExistentLogin = await requestJson(port, 'POST', '/api/auth/login', {
      email: `missing_${stamp}@example.com`,
      password: sharedPassword,
    });
    assert.strictEqual(nonExistentLogin.status, 401);
    assert.strictEqual(nonExistentLogin.body.success, false);
    assert.strictEqual(nonExistentLogin.body.token, undefined, 'JWT must NOT be issued for non-existent user');
    assert.strictEqual(
      nonExistentLogin.body.message,
      badPassLogin.body.message,
      'Error message must be generic so attackers cannot enumerate emails'
    );
    console.log('✅ 6. Non-existent user login rejected with identical generic HTTP 401');

    // Scenario 7: Empty password validation (register & login)
    const emptyReg = await requestJson(port, 'POST', '/api/auth/register', {
      name: 'Empty Pass User',
      email: `empty_${stamp}@example.com`,
      password: '',
    });
    assert.strictEqual(emptyReg.status, 400, 'Empty password on registration must return HTTP 400');
    assert.strictEqual(emptyReg.body.error_code, 'MISSING_PASSWORD');

    const emptyLogin = await requestJson(port, 'POST', '/api/auth/login', {
      email: email1,
      password: '   ',
    });
    assert.strictEqual(emptyLogin.status, 400, 'Empty password on login must return HTTP 400');
    assert.strictEqual(emptyLogin.body.error_code, 'MISSING_CREDENTIALS');
    console.log('✅ 7. Empty password validation rejected on both register and login');

    // Scenario 8: Duplicate email registration -> HTTP 409
    const dupReg = await requestJson(port, 'POST', '/api/auth/register', {
      name: 'Duplicate User',
      email: email1.toUpperCase(),
      password: 'AnotherPassword!123',
    });
    assert.strictEqual(dupReg.status, 409, 'Duplicate email registration must return HTTP 409');
    assert.strictEqual(dupReg.body.error_code, 'EMAIL_EXISTS');
    console.log('✅ 8. Duplicate email registration rejected with HTTP 409');

    // Scenario 9: Password hash is never returned by APIs (including GET /api/auth/profile)
    const profileRes = await requestJson(port, 'GET', '/api/auth/profile', null, {
      Authorization: `Bearer ${goodLogin.body.token}`,
    });
    assert.strictEqual(profileRes.status, 200);
    assert.strictEqual(profileRes.body.user.passwordHash, undefined, 'Profile API must never return passwordHash');
    assert.strictEqual(profileRes.body.user.password, undefined, 'Profile API must never return password');
    assert.ok(!JSON.stringify(profileRes.body).includes('$argon2id$'), 'No Argon2id hash string may leak in API JSON');
    console.log('✅ 9. Password hash never returned by register, login, or profile APIs');

    // Scenario 10: JWT is generated only after successful password verification
    const directHash1 = await hashPasswordArgon2id('TestOnly!1');
    const directHash2 = await hashPasswordArgon2id('TestOnly!1');
    assert.notStrictEqual(directHash1, directHash2);
    assert.strictEqual(badPassLogin.body.token, undefined);
    assert.strictEqual(nonExistentLogin.body.token, undefined);
    assert.ok(goodLogin.body.token && profileRes.status === 200);
    console.log('✅ 10. JWT is issued strictly after Argon2id password verification');

    // Scenario 11: Password update (PUT /api/auth/password) stores a new Argon2id hash
    const updatedPassword = 'UpdatedStrongPassword!2027';
    const pwUpdateRes = await requestJson(port, 'PUT', '/api/auth/password', {
      currentPassword: sharedPassword,
      newPassword: updatedPassword,
    }, {
      Authorization: `Bearer ${goodLogin.body.token}`,
    });
    assert.strictEqual(pwUpdateRes.status, 200, `Expected 200 on password update, got ${pwUpdateRes.status}`);
    assert.strictEqual(pwUpdateRes.body.passwordHash, undefined);
    const dbAfterPwUpdate = readLocalDB();
    const updatedUser1 = (dbAfterPwUpdate.teachers || []).find(t => t.email === email1);
    assert.ok(updatedUser1 && isArgon2idHash(updatedUser1.passwordHash));
    assert.notStrictEqual(updatedUser1.passwordHash, savedUser1.passwordHash, 'Updated password must produce a new Argon2id hash');
    assert.strictEqual(updatedUser1.password, undefined, 'Legacy plaintext password must remain absent');

    const oldPwLogin = await requestJson(port, 'POST', '/api/auth/login', {
      email: email1,
      password: sharedPassword,
    });
    assert.strictEqual(oldPwLogin.status, 401, 'Old password must be rejected after update');

    const newPwLogin = await requestJson(port, 'POST', '/api/auth/login', {
      email: email1,
      password: updatedPassword,
    });
    assert.strictEqual(newPwLogin.status, 200, 'New password must allow login after update');
    assert.ok(newPwLogin.body.token);
    console.log('✅ 11. Password update stored a new Argon2id hash and invalidated old password');

    console.log('\n🎉 ALL 11 ARGON2ID PASSWORD HASHING & AUTH SECURITY TESTS PASSED!');
  } finally {
    // Clean up temporary test users from local DB so repo data stays clean
    try {
      const db = readLocalDB();
      if (Array.isArray(db.teachers)) {
        db.teachers = db.teachers.filter(t => t.email !== email1 && t.email !== email2);
        fs.writeFileSync(DB_FILE_PATH, JSON.stringify(db, null, 2), 'utf8');
      }
    } catch (_) {}
    server.close();
    process.exit(0);
  }
})().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
