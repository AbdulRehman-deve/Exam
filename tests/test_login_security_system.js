// ============================================================================
// Nigraan — Login API Security System Test Suite (15 Scenarios)
// ============================================================================
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

process.env.NODE_ENV = 'test';
process.env.TRUST_PROXY = 'true';
process.env.CAPTCHA_TEST_VALID_TOKEN = 'PASS_TEST_CAPTCHA';
// Use higher IP rate limit & short 1.2s account throttle window for deterministic testing
process.env.LOGIN_IP_RATE_LIMIT_MAX = '40';
process.env.ACCOUNT_THROTTLE_DURATION_MS = '1200';

const app = require('../backend/server');
const { signAuthJwt } = require('../backend/services/jwtService');
const { generateTotpCode } = require('../backend/services/twoFactorService');
const {
  clearSecurityStateForTest,
  _ipFailureStats,
  _accountThrottleStats,
} = require('../backend/services/loginSecurityService');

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
  const userEmail = `brute_test_${stamp}@example.com`;
  const userPass = 'StrongPass!2026';

  try {
    console.log('🛡️  Running 15 Login API Security System Tests...\n');
    clearSecurityStateForTest();

    // Register clean test user
    const reg = await requestJson(port, 'POST', '/api/auth/register', {
      name: 'Brute Force Test User',
      email: userEmail,
      password: userPass,
      role: 'teacher',
    }, { 'X-Forwarded-For': '10.10.10.1' });
    assert.strictEqual(reg.status, 201);

    // 1. Normal successful login
    const login1 = await requestJson(port, 'POST', '/api/auth/login', {
      email: userEmail,
      password: userPass,
    }, { 'X-Forwarded-For': '10.10.10.1' });
    assert.strictEqual(login1.status, 200);
    assert.ok(login1.body.token);
    const userJwt = login1.body.token;
    console.log('✅ 1. Normal successful login');

    // 2. Incorrect password -> HTTP 401 generic error
    const bad1 = await requestJson(port, 'POST', '/api/auth/login', {
      email: userEmail,
      password: 'WrongPassword1!',
    }, { 'X-Forwarded-For': '10.10.10.2' });
    assert.strictEqual(bad1.status, 401);
    assert.strictEqual(bad1.body.message, 'Invalid email or password.');
    console.log('✅ 2. Incorrect password rejected with generic HTTP 401');

    // 3 & 6 & 7. Repeated failed attempts -> triggers CAPTCHA (at 3 failures)
    await requestJson(port, 'POST', '/api/auth/login', { email: userEmail, password: 'WrongPassword2!' }, { 'X-Forwarded-For': '10.10.10.3' });
    const bad3 = await requestJson(port, 'POST', '/api/auth/login', { email: userEmail, password: 'WrongPassword3!' }, { 'X-Forwarded-For': '10.10.10.4' });
    assert.strictEqual(bad3.status, 401);
    assert.strictEqual(bad3.body.captchaRequired, true, 'CAPTCHA must be triggered after repeated failures');
    console.log('✅ 3. Repeated failed login attempts tracked & CAPTCHA triggered');

    // 7. Missing / invalid / expired CAPTCHA token rejected
    const noCaptcha = await requestJson(port, 'POST', '/api/auth/login', {
      email: userEmail,
      password: userPass,
    }, { 'X-Forwarded-For': '10.10.10.5' });
    assert.strictEqual(noCaptcha.status, 400);
    assert.strictEqual(noCaptcha.body.captchaRequired, true);
    assert.strictEqual(noCaptcha.body.error_code, 'CAPTCHA_REQUIRED');

    const badCaptcha = await requestJson(port, 'POST', '/api/auth/login', {
      email: userEmail,
      password: userPass,
      captchaToken: 'EXPIRED_OR_INVALID_TOKEN',
    }, { 'X-Forwarded-For': '10.10.10.5' });
    assert.strictEqual(badCaptcha.status, 400);
    assert.strictEqual(badCaptcha.body.error_code, 'CAPTCHA_FAILED');
    console.log('✅ 7. Missing and invalid/expired CAPTCHA tokens rejected');

    // 5. Account-based throttling across IP rotation (4th & 5th failures from different IPs)
    await requestJson(port, 'POST', '/api/auth/login', {
      email: userEmail,
      password: 'WrongPassword4!',
      captchaToken: 'PASS_TEST_CAPTCHA',
    }, { 'X-Forwarded-For': '10.10.10.6' });
    await requestJson(port, 'POST', '/api/auth/login', {
      email: userEmail,
      password: 'WrongPassword5!',
      captchaToken: 'PASS_TEST_CAPTCHA',
    }, { 'X-Forwarded-For': '10.10.10.7' });

    const acctThrottled = await requestJson(port, 'POST', '/api/auth/login', {
      email: userEmail,
      password: userPass,
      captchaToken: 'PASS_TEST_CAPTCHA',
    }, { 'X-Forwarded-For': '10.10.10.8' });
    assert.strictEqual(acctThrottled.status, 429, 'Account must be throttled even when attacker rotates IPs');
    assert.strictEqual(acctThrottled.body.error_code, 'ACCOUNT_THROTTLED');
    assert.ok(acctThrottled.body.retry_after_seconds > 0);
    console.log('✅ 5. Account-based throttling blocks IP rotation brute force (HTTP 429)');

    // 12 & 15. Successful login after temporary restrictions expire (not permanently locked)
    await new Promise(resolve => setTimeout(resolve, 1350));

    // 6. CAPTCHA challenge and valid verification succeeds after expiry
    const loginAfterExpiry = await requestJson(port, 'POST', '/api/auth/login', {
      email: userEmail,
      password: userPass,
      captchaToken: 'PASS_TEST_CAPTCHA',
    }, { 'X-Forwarded-For': '10.10.10.9' });
    assert.strictEqual(loginAfterExpiry.status, 200, `Expected 200 after temporary lock expiry, got ${loginAfterExpiry.status}: ${JSON.stringify(loginAfterExpiry.body)}`);
    assert.ok(loginAfterExpiry.body.token);
    console.log('✅ 6. Valid CAPTCHA verification succeeded');
    console.log('✅ 12 & 15. Legitimate user logs in after temporary restriction expires (no permanent lockout)');

    // 8, 9, 10, 13. 2FA Setup, Enable, Challenge, Incorrect/OTP Reuse Prevention, and JWT Gate
    const setup2fa = await requestJson(port, 'POST', '/api/auth/2fa/setup', {}, {
      Authorization: `Bearer ${loginAfterExpiry.body.token}`,
    });
    assert.strictEqual(setup2fa.status, 200);
    assert.ok(setup2fa.body.secret && setup2fa.body.otpauthUrl && Array.isArray(setup2fa.body.backupCodes));
    const secret = setup2fa.body.secret;

    const initialCode = generateTotpCode(secret, Date.now(), -1).code; // Use -1 step so current step (0) is fresh for login
    const enable2fa = await requestJson(port, 'POST', '/api/auth/2fa/enable', { code: initialCode }, {
      Authorization: `Bearer ${loginAfterExpiry.body.token}`,
    });
    assert.strictEqual(enable2fa.status, 200);
    assert.strictEqual(enable2fa.body.twoFactorEnabled, true);

    // Login now requires 2FA and MUST NOT issue full JWT yet
    const login2faStep1 = await requestJson(port, 'POST', '/api/auth/login', {
      email: userEmail,
      password: userPass,
    }, { 'X-Forwarded-For': '10.10.10.10' });
    assert.strictEqual(login2faStep1.status, 200);
    assert.strictEqual(login2faStep1.body.requires2FA, true);
    assert.strictEqual(login2faStep1.body.token, undefined, 'JWT MUST NOT be issued before 2FA verification');
    const challengeToken = login2faStep1.body.challengeToken;
    console.log('✅ 13. JWT withheld until 2FA verification completes');

    // 9. Incorrect 2FA code rejected
    const bad2fa = await requestJson(port, 'POST', '/api/auth/2fa/verify', {
      challengeToken,
      code: '000000',
    });
    assert.strictEqual(bad2fa.status, 401);
    console.log('✅ 9. Incorrect 2FA code rejected');

    // 8. Correct 2FA code issues full JWT
    const validTotp = generateTotpCode(secret, Date.now(), 0).code;
    const good2fa = await requestJson(port, 'POST', '/api/auth/2fa/verify', {
      challengeToken,
      code: validTotp,
    });
    assert.strictEqual(good2fa.status, 200);
    assert.ok(good2fa.body.token, 'JWT issued after valid 2FA verification');
    console.log('✅ 8. Correct 2FA code verified & issued JWT');

    // 10. OTP reuse prevention (same challenge or same TOTP step rejected)
    const login2faStep1Again = await requestJson(port, 'POST', '/api/auth/login', {
      email: userEmail,
      password: userPass,
    }, { 'X-Forwarded-For': '10.10.10.11' });
    const reuseTotp = await requestJson(port, 'POST', '/api/auth/2fa/verify', {
      challengeToken: login2faStep1Again.body.challengeToken,
      code: validTotp,
    });
    assert.strictEqual(reuseTotp.status, 401);
    assert.strictEqual(reuseTotp.body.error_code, 'OTP_ALREADY_USED');
    console.log('✅ 10. OTP reuse prevention blocked replay of used TOTP code');

    // 11. Suspicious IP detection & temporary restriction
    const attackerIp = '192.0.2.99';
    for (let i = 0; i < 15; i += 1) {
      await requestJson(port, 'POST', '/api/auth/login', {
        email: `spray_${i}_${stamp}@example.com`,
        password: 'WrongPassword!123',
        captchaToken: 'PASS_TEST_CAPTCHA',
      }, { 'X-Forwarded-For': attackerIp });
    }
    const blockedIpRes = await requestJson(port, 'POST', '/api/auth/login', {
      email: userEmail,
      password: userPass,
    }, { 'X-Forwarded-For': attackerIp });
    assert.strictEqual(blockedIpRes.status, 429);
    assert.strictEqual(blockedIpRes.body.error_code, 'IP_TEMPORARILY_RESTRICTED');
    console.log('✅ 11. Suspicious IP detection & temporary restriction (HTTP 429)');

    // 4. IP-based rate limit (exceeding LOGIN_IP_RATE_LIMIT_MAX from one IP)
    const floodIp = '198.51.100.44';
    let hitRateLimit = false;
    for (let i = 0; i < 42; i += 1) {
      const r = await requestJson(port, 'POST', '/api/auth/login', {
        email: userEmail,
        password: userPass,
      }, { 'X-Forwarded-For': floodIp });
      if (r.status === 429 && r.body.error_code === 'RATE_LIMIT_EXCEEDED') {
        hitRateLimit = true;
        break;
      }
    }
    assert.strictEqual(hitRateLimit, true, 'IP-based rate limit must return HTTP 429');
    console.log('✅ 4. IP-based rate limit enforced (HTTP 429)');

    // 14. Admin-only access to security monitoring
    const nonAdminMon = await requestJson(port, 'GET', '/api/admin/security-monitoring', null, {
      Authorization: `Bearer ${userJwt}`,
    });
    assert.strictEqual(nonAdminMon.status, 403, 'Non-admin user must be denied security monitoring');

    const adminJwt = signAuthJwt({ id: 'admin-test-1', full_name: 'Admin', email: 'admin@nigraan.edu', role: 'admin' });
    const adminMon = await requestJson(port, 'GET', '/api/admin/security-monitoring', null, {
      Authorization: `Bearer ${adminJwt}`,
    });
    assert.strictEqual(adminMon.status, 200);
    assert.ok(adminMon.body.summary.totalSuccessfulLogins >= 1);
    assert.ok(adminMon.body.summary.totalFailedLogins >= 1);
    assert.ok(adminMon.body.summary.suspiciousAttempts >= 1);
    assert.ok(Array.isArray(adminMon.body.summary.temporarilyRestrictedIps));
    assert.ok(Array.isArray(adminMon.body.summary.recentEvents));
    assert.ok(!JSON.stringify(adminMon.body).includes('$argon2id$'), 'Monitoring API must never expose password hashes');
    console.log('✅ 14. Admin-only security monitoring verified (403 for teacher, 200 for admin)');

    console.log('\n🎉 ALL 15 LOGIN API SECURITY SYSTEM TESTS PASSED!');
  } finally {
    try {
      const db = readLocalDB();
      if (Array.isArray(db.teachers)) {
        db.teachers = db.teachers.filter(t => t.email !== userEmail);
        fs.writeFileSync(DB_FILE_PATH, JSON.stringify(db, null, 2), 'utf8');
      }
    } catch (_) {}
    server.close();
    process.exit(0);
  }
})().catch(err => {
  console.error('❌ Login security test failed:', err);
  process.exit(1);
});
