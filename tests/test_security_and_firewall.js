const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');

console.log('================================================================');
console.log('🛡️  TESTING FIREWALL, SCANNER BLOCKER, HEADERS & AUTH RATE LIMIT');
console.log('================================================================');

const PORT = 3098;
const ROOT_VERCEL_PATH = path.join(__dirname, '..', 'vercel.json');
const FRONTEND_VERCEL_PATH = path.join(__dirname, '..', 'frontend', 'vercel.json');
const ROBOTS_PATH = path.join(__dirname, '..', 'frontend', 'robots.txt');

function request(method, reqPath, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request({
      hostname: '127.0.0.1',
      port: PORT,
      path: reqPath,
      method,
      headers: {
        ...headers,
        ...(payload ? {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload)
        } : {})
      }
    }, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, headers: res.headers, json: JSON.parse(data) });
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

(async () => {
  // 1. Validate vercel.json security headers & no deprecated routes/rewrites conflict
  for (const cfgPath of [ROOT_VERCEL_PATH, FRONTEND_VERCEL_PATH]) {
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    assert(Array.isArray(cfg.rewrites), `${cfgPath} must keep rewrites array`);
    assert(Array.isArray(cfg.headers) && cfg.headers.length > 0, `${cfgPath} must include security headers`);
    assert(!cfg.routes, `${cfgPath} must NOT mix legacy routes with rewrites/headers`);
    const hdrKeys = cfg.headers[0].headers.map(h => h.key.toLowerCase());
    assert(hdrKeys.includes('x-content-type-options'), 'Missing X-Content-Type-Options');
    assert(hdrKeys.includes('x-frame-options'), 'Missing X-Frame-Options');
    assert(hdrKeys.includes('x-robots-tag'), 'Missing X-Robots-Tag');
  }
  const robotsTxt = fs.readFileSync(ROBOTS_PATH, 'utf8');
  assert(robotsTxt.includes('Disallow: /') && robotsTxt.includes('GPTBot'), 'robots.txt must disallow crawlers & AI bots');
  console.log('✅ TEST 1 PASSED: vercel.json security headers & robots.txt verified.');

  const { app } = require('../backend/server');
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
  console.log(`✓ Isolated security test server listening on port ${PORT}`);

  try {
    // 2. Verify scanner paths & AI scraper UAs return 403 cleanly
    for (const probe of ['/.env', '/.git/config', '/wp-login.php', '/phpmyadmin']) {
      const res = await request('GET', probe);
      assert.strictEqual(res.status, 403, `Scanner probe ${probe} must return 403`);
      assert.strictEqual(res.json.error_code, 'BLOCKED_SCANNER_PATH');
    }
    const aiRes = await request('GET', '/api/health', null, { 'User-Agent': 'GPTBot/1.0' });
    assert.strictEqual(aiRes.status, 403, 'Explicit AI scraper UA must be rejected with 403');
    assert.strictEqual(aiRes.json.error_code, 'BLOCKED_SCRAPER');
    console.log('✅ TEST 2 PASSED: Scanner paths & AI scraper user-agents blocked cleanly (403).');

    // 3. Verify security response headers & production debug lockdown
    const healthRes = await request('GET', '/api/health');
    assert.strictEqual(healthRes.status, 200);
    assert.strictEqual(healthRes.headers['x-content-type-options'], 'nosniff');
    assert.strictEqual(healthRes.headers['x-frame-options'], 'SAMEORIGIN');

    const prevVercel = process.env.VERCEL;
    process.env.VERCEL = '1';
    const debugProd = await request('GET', '/api/debug');
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
    assert.strictEqual(debugProd.status, 404, '/api/debug must return 404 in Vercel production');
    console.log('✅ TEST 3 PASSED: Security response headers & production /api/debug guard verified.');

    // 4. Verify Auth Rate Limiting returns 429 after 30 bursts while Exam Heartbeat stays unthrottled
    const testIp = '203.0.113.99';
    let hit429 = false;
    for (let i = 1; i <= 32; i++) {
      const r = await request('POST', '/api/teacher/login', {}, { 'X-Forwarded-For': testIp });
      if (r.status === 429) {
        hit429 = true;
        assert.strictEqual(r.json.error_code, 'RATE_LIMIT_EXCEEDED');
        break;
      }
    }
    assert(hit429, 'Auth endpoint must return 429 Too Many Requests after burst limit');

    // Verify exam heartbeat / save endpoints are NOT throttled from same IP
    const hbRes = await request('POST', '/api/exam/save-progress', {}, { 'X-Forwarded-For': testIp });
    assert.notStrictEqual(hbRes.status, 429, 'Exam save-progress must remain exempt from IP auth rate limits');
    console.log('✅ TEST 4 PASSED: Auth rate limiting enforces 429 on bursts while keeping exam saves unblocked.');

    console.log('\n================================================================');
    console.log('🏁 ALL FIREWALL, RATE LIMIT & SECURITY HEADER TESTS PASSED!');
    console.log('================================================================');
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
  process.exit(0);
})().catch(err => {
  console.error('💥 TEST FAILED:', err);
  process.exit(1);
});
