// ============================================================================
// Nigraan — NoSQL Injection, Input Validation & Security Middleware Test Suite
// ============================================================================
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

process.env.NODE_ENV = 'test';
const app = require('../backend/server');
const DB_FILE_PATH = path.join(__dirname, '..', 'backend', 'nigraan_database.json');

function readLocalDB() {
  return JSON.parse(fs.readFileSync(DB_FILE_PATH, 'utf8'));
}

function requestJson(port, method, reqPath, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1',
      port,
      path: reqPath,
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
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;

  const stamp = Date.now();
  const testEmail = `sec_test_${stamp}@example.com`;
  const testPassword = 'SecurePass!2026';

  try {
    console.log('🛡️  Running 12 NoSQL Injection & Security Validation Tests...\n');

    // 12. Normal registration functionality
    const regOk = await requestJson(port, 'POST', '/api/auth/register', {
      name: 'Security Tester',
      email: testEmail,
      password: testPassword,
      department: 'Computer Science',
    });
    assert.strictEqual(regOk.status, 201, `Expected 201 on normal registration, got ${regOk.status}`);
    assert.strictEqual(regOk.body.success, true);
    assert.strictEqual(regOk.body.user.role, 'user', 'Default role must be server-controlled "user"');
    assert.strictEqual(regOk.body.user.passwordHash, undefined);
    // Verify Helmet headers on Express app
    assert.strictEqual(regOk.headers['x-content-type-options'], 'nosniff', 'Helmet X-Content-Type-Options must be set');
    assert.strictEqual(regOk.headers['x-powered-by'], undefined, 'X-Powered-By must be disabled');
    console.log('✅ 12. Normal registration functionality & Helmet headers verified');

    // 1. Normal user login
    const loginOk = await requestJson(port, 'POST', '/api/auth/login', {
      email: testEmail,
      password: testPassword,
    });
    assert.strictEqual(loginOk.status, 200);
    assert.ok(loginOk.body.token, 'JWT token must be issued on normal login');
    const authToken = loginOk.body.token;
    console.log('✅ 1. Normal user login succeeded');

    // 2. Incorrect password
    const loginWrong = await requestJson(port, 'POST', '/api/auth/login', {
      email: testEmail,
      password: 'WrongPassword!999',
    });
    assert.strictEqual(loginWrong.status, 401);
    assert.strictEqual(loginWrong.body.message, 'Invalid email or password.');
    console.log('✅ 2. Incorrect password rejected with generic HTTP 401');

    // 3. Invalid email input
    const badEmailLogin = await requestJson(port, 'POST', '/api/auth/login', {
      email: 'not-a-valid-email',
      password: testPassword,
    });
    assert.strictEqual(badEmailLogin.status, 400);
    assert.strictEqual(badEmailLogin.body.error_code, 'INVALID_EMAIL');

    const badEmailReg = await requestJson(port, 'POST', '/api/auth/register', {
      name: 'Bad Email',
      email: 'invalid@@email',
      password: testPassword,
    });
    assert.strictEqual(badEmailReg.status, 400);
    assert.strictEqual(badEmailReg.body.error_code, 'INVALID_EMAIL');
    console.log('✅ 3. Invalid email input rejected with HTTP 400');

    // 4. Object instead of email string (NoSQL $ne / plain object injection)
    const objEmail = await requestJson(port, 'POST', '/api/auth/login', {
      email: { $ne: '' },
      password: { $gt: '' },
    });
    assert.strictEqual(objEmail.status, 400);
    assert.strictEqual(objEmail.body.error_code, 'NOSQL_OPERATOR_REJECTED');

    const plainObjEmail = await requestJson(port, 'POST', '/api/auth/login', {
      email: { value: testEmail },
      password: testPassword,
    });
    assert.strictEqual(plainObjEmail.status, 400);
    assert.strictEqual(plainObjEmail.body.error_code, 'INVALID_INPUT_TYPE');
    console.log('✅ 4. Object instead of email string rejected with HTTP 400');

    // 5. Array instead of email string
    const arrEmail = await requestJson(port, 'POST', '/api/auth/login', {
      email: [testEmail],
      password: testPassword,
    });
    assert.strictEqual(arrEmail.status, 400);
    assert.strictEqual(arrEmail.body.error_code, 'INVALID_INPUT_TYPE');
    console.log('✅ 5. Array instead of email string rejected with HTTP 400');

    // 6. Unexpected MongoDB operators in body and query string
    const opInQuery = await requestJson(port, 'GET', '/api/question-bank?email[$ne]=admin');
    assert.strictEqual(opInQuery.status, 400);
    assert.strictEqual(opInQuery.body.error_code, 'NOSQL_OPERATOR_REJECTED');

    const opInBody = await requestJson(port, 'POST', '/api/auth/register', {
      name: 'Hacker',
      email: `op_${stamp}@example.com`,
      password: testPassword,
      extra: { $where: '1==1' },
    });
    assert.strictEqual(opInBody.status, 400);
    assert.strictEqual(opInBody.body.error_code, 'NOSQL_OPERATOR_REJECTED');
    console.log('✅ 6. Unexpected MongoDB operators in body & query rejected with HTTP 400');

    // 7. Malicious search filters (invalid sortBy / pagination / operator in search)
    const badSort = await requestJson(port, 'GET', '/api/question-bank?sortBy=__proto__&sortOrder=asc');
    assert.strictEqual(badSort.status, 400);
    assert.strictEqual(badSort.body.error_code, 'INVALID_SORT_FIELD');

    const badLimit = await requestJson(port, 'GET', '/api/question-bank?limit=-5');
    assert.strictEqual(badLimit.status, 400);
    assert.strictEqual(badLimit.body.error_code, 'INVALID_PAGINATION');
    console.log('✅ 7. Malicious search/sort/pagination filters rejected with HTTP 400');

    // 8. Invalid MongoDB ObjectIds
    const badOid1 = await requestJson(port, 'GET', '/api/auth/user/not-a-valid-oid', null, {
      Authorization: `Bearer ${authToken}`,
    });
    assert.strictEqual(badOid1.status, 400);
    assert.strictEqual(badOid1.body.error_code, 'INVALID_OBJECT_ID');

    const badOid2 = await requestJson(port, 'GET', '/api/auth/user/123456789012', null, {
      Authorization: `Bearer ${authToken}`,
    });
    assert.strictEqual(badOid2.status, 400);
    assert.strictEqual(badOid2.body.error_code, 'INVALID_OBJECT_ID');
    console.log('✅ 8. Invalid MongoDB ObjectIds rejected with HTTP 400');

    // 9. Unauthorized role modification (register as admin + profile PUT role escalation)
    const adminReg = await requestJson(port, 'POST', '/api/auth/register', {
      name: 'Wannabe Admin',
      email: `admin_try_${stamp}@example.com`,
      password: testPassword,
      role: 'admin',
    });
    assert.strictEqual(adminReg.status, 403);
    assert.strictEqual(adminReg.body.error_code, 'FORBIDDEN_ROLE_ASSIGNMENT');

    const roleUpdate = await requestJson(port, 'PUT', '/api/auth/profile', {
      role: 'admin',
      name: 'Security Tester',
    }, {
      Authorization: `Bearer ${authToken}`,
    });
    assert.strictEqual(roleUpdate.status, 403);
    assert.strictEqual(roleUpdate.body.error_code, 'PROTECTED_FIELD_MODIFICATION');
    console.log('✅ 9. Unauthorized role modification blocked with HTTP 403');

    // 10. Unsafe update attempts (passwordHash/permissions blocked; safe update succeeds)
    const hashTamper = await requestJson(port, 'PUT', '/api/auth/profile', {
      passwordHash: '$argon2id$tampered',
      permissions: ['superuser'],
    }, {
      Authorization: `Bearer ${authToken}`,
    });
    assert.strictEqual(hashTamper.status, 403);
    assert.strictEqual(hashTamper.body.error_code, 'PROTECTED_FIELD_MODIFICATION');

    const safeUpdate = await requestJson(port, 'PUT', '/api/auth/profile', {
      department: 'Software Engineering',
    }, {
      Authorization: `Bearer ${authToken}`,
    });
    assert.strictEqual(safeUpdate.status, 200);
    assert.strictEqual(safeUpdate.body.user.department, 'Software Engineering');
    console.log('✅ 10. Unsafe update attempts blocked & safe profile update succeeded');

    // 11. Normal search functionality
    const searchOk = await requestJson(port, 'GET', '/api/question-bank?search=array&page=1&limit=10&sortBy=title&sortOrder=asc');
    assert.strictEqual(searchOk.status, 200);
    assert.strictEqual(searchOk.body.success, true);
    console.log('✅ 11. Normal search functionality with pagination & sorting succeeded');

    // 13. Internal config & database JSON files blocked from static serving
    for (const blockedPath of ['/nigraan_database.json', '/package.json', '/backend/server.js', '/.env']) {
      const resBlocked = await requestJson(port, 'GET', blockedPath);
      assert.strictEqual(resBlocked.status, 403, `Expected 403 for ${blockedPath}, got ${resBlocked.status}`);
    }
    console.log('✅ 13. Internal database JSON, package.json, .env, and backend source files blocked (HTTP 403)');

    console.log('\n🎉 ALL 12 NOSQL INJECTION & SECURITY VALIDATION TESTS PASSED!');
  } finally {
    try {
      const db = readLocalDB();
      if (Array.isArray(db.teachers)) {
        db.teachers = db.teachers.filter(t => t.email !== testEmail);
        fs.writeFileSync(DB_FILE_PATH, JSON.stringify(db, null, 2), 'utf8');
      }
    } catch (_) {}
    server.close();
    process.exit(0);
  }
})().catch(err => {
  console.error('❌ Security test failed:', err);
  process.exit(1);
});
