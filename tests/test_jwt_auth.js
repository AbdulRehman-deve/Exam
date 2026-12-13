// ============================================================================
// Nigraan — JWT Authentication & Token Tampering Verification Suite
// ============================================================================
const http = require('http');
const assert = require('assert');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
const { requestListener } = require('../backend/server');
const { getJwtSecret } = require('../backend/services/jwtService');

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

  try {
    console.log('🔐 Running JWT Authentication & Token Tampering Tests...\n');

    // 1. Login with invalid credentials -> HTTP 401
    const badLogin = await requestJson(port, 'POST', '/api/auth/login', {
      email: 'abdulrehmanhamid107@gmail.com',
      password: 'WrongPassword999!',
    });
    assert.strictEqual(badLogin.status, 401, 'Invalid credentials must return HTTP 401');
    assert.strictEqual(badLogin.body.success, false);
    console.log('✅ PASSED: Invalid login rejected with HTTP 401');

    // 2. Login with valid credentials -> HTTP 200 + 3-part HS256 JWT
    const goodLogin = await requestJson(port, 'POST', '/api/auth/login', {
      email: 'abdulrehmanhamid107@gmail.com',
      password: 'Pakistan2026!Secure',
    });
    assert.strictEqual(goodLogin.status, 200, 'Valid login must return HTTP 200');
    assert.strictEqual(goodLogin.body.success, true);
    assert.ok(goodLogin.body.token, 'JWT token must be returned');

    const parts = goodLogin.body.token.split('.');
    assert.strictEqual(parts.length, 3, 'JWT must have 3 Base64URL parts: Header.Payload.Signature');
    const decodedHeader = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    const decodedPayload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    assert.strictEqual(decodedHeader.alg, 'HS256', 'JWT alg must be HS256');
    assert.strictEqual(decodedHeader.typ, 'JWT', 'JWT typ must be JWT');
    assert.ok(decodedPayload.sub, 'Payload must include sub');
    assert.ok(decodedPayload.name, 'Payload must include name');
    assert.strictEqual(decodedPayload.email, 'abdulrehmanhamid107@gmail.com', 'Payload must include email');
    assert.ok(decodedPayload.role, 'Payload must include role');
    assert.strictEqual(typeof decodedPayload.iat, 'number', 'iat must be numeric');
    assert.strictEqual(typeof decodedPayload.exp, 'number', 'exp must be numeric');
    assert.ok(decodedPayload.exp > decodedPayload.iat, 'exp must be greater than iat');
    assert.strictEqual(decodedPayload.password, undefined, 'Password must never be stored in JWT payload');
    console.log('✅ PASSED: POST /api/auth/login returned valid 3-part HS256 JWT with standard claims');

    // 3. Valid token on GET /api/auth/profile -> HTTP 200
    const validProfile = await requestJson(port, 'GET', '/api/auth/profile', null, {
      Authorization: `Bearer ${goodLogin.body.token}`,
    });
    assert.strictEqual(validProfile.status, 200, 'Valid token must access /api/auth/profile');
    assert.strictEqual(validProfile.body.success, true);
    assert.strictEqual(validProfile.body.user.email, 'abdulrehmanhamid107@gmail.com');
    assert.strictEqual(validProfile.body.user.password, undefined, 'Profile must not leak password');
    console.log('✅ PASSED: Valid token succeeded on GET /api/auth/profile');

    // 4. Missing token -> HTTP 401
    const missingToken = await requestJson(port, 'GET', '/api/auth/profile');
    assert.strictEqual(missingToken.status, 401, 'Missing token must return HTTP 401');
    console.log('✅ PASSED: Missing token rejected with HTTP 401');

    // 5. Modified payload -> HTTP 401
    const tamperedPayloadObj = { ...decodedPayload, role: 'superadmin' };
    const tamperedPayloadB64 = Buffer.from(JSON.stringify(tamperedPayloadObj)).toString('base64url');
    const tamperedToken = `${parts[0]}.${tamperedPayloadB64}.${parts[2]}`;
    const modifiedPayloadRes = await requestJson(port, 'GET', '/api/auth/profile', null, {
      Authorization: `Bearer ${tamperedToken}`,
    });
    assert.strictEqual(modifiedPayloadRes.status, 401, 'Modified payload token must return HTTP 401');
    console.log('✅ PASSED: Modified payload rejected with HTTP 401');

    // 6. Invalid signature -> HTTP 401
    const wrongSecretToken = jwt.sign(
      { sub: decodedPayload.sub, name: decodedPayload.name, email: decodedPayload.email, role: decodedPayload.role },
      'wrong-secret-key',
      { algorithm: 'HS256', expiresIn: '1h' }
    );
    const invalidSigRes = await requestJson(port, 'GET', '/api/auth/profile', null, {
      Authorization: `Bearer ${wrongSecretToken}`,
    });
    assert.strictEqual(invalidSigRes.status, 401, 'Invalid signature token must return HTTP 401');
    console.log('✅ PASSED: Invalid signature rejected with HTTP 401');

    // 7. Expired token -> HTTP 401
    const expiredToken = jwt.sign(
      { sub: decodedPayload.sub, name: decodedPayload.name, email: decodedPayload.email, role: decodedPayload.role },
      getJwtSecret(),
      { algorithm: 'HS256', expiresIn: -10 }
    );
    const expiredRes = await requestJson(port, 'GET', '/api/auth/profile', null, {
      Authorization: `Bearer ${expiredToken}`,
    });
    assert.strictEqual(expiredRes.status, 401, 'Expired token must return HTTP 401');
    console.log('✅ PASSED: Expired token rejected with HTTP 401');

    console.log('\n🎉 ALL 7 JWT AUTHENTICATION & TAMPERING TESTS PASSED!');
  } finally {
    server.close();
  }
})().catch(err => {
  console.error('❌ JWT TEST FAILED:', err);
  process.exit(1);
});
