const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');

console.log('================================================================');
console.log('🎨 TESTING GATEWAY LANDING UI, VECTOR ICONS, THEME & ROUTES');
console.log('================================================================');

const PORT = 3096;
const INDEX_HTML_PATH = path.join(__dirname, '..', 'frontend', 'index.html');
const INDEX_CSS_PATH = path.join(__dirname, '..', 'frontend', 'index.css');

function fetchLocal(reqPath) {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port: PORT, path: reqPath, method: 'GET' }, res => {
      let body = '';
      res.on('data', c => body += c);
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

(async () => {
  const html = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
  const css = fs.readFileSync(INDEX_CSS_PATH, 'utf8');

  // 1. Validate gateway hero, graphic previews, vector SVG balance & zero raw emojis in gateway cards
  const openSvgs = (html.match(/<svg\b/g) || []).length;
  const closeSvgs = (html.match(/<\/svg>/g) || []).length;
  assert.strictEqual(openSvgs, closeSvgs, 'All <svg> elements must be closed cleanly');
  assert(openSvgs >= 10, `Expected crisp inline SVGs for landing icons, found ${openSvgs}`);

  const gatewayMatch = html.match(/<header class="spa-header"[\s\S]*?<\/section>/);
  assert(gatewayMatch, 'Must contain header and portal gateway section');
  const gatewaySection = gatewayMatch[0];

  const legacyEmojis = ['🎓', '👨‍🏫', '🔒', '💻', '⏱️', '📊', '📝', '🔓', '🚀', '🛡️', '🌓'];
  legacyEmojis.forEach(em => {
    assert(!gatewaySection.includes(em), `Gateway header/hero/cards should use SVG icons instead of raw emoji: ${em}`);
  });

  [
    'portalGatewaySection',
    'telemetryGatewayStatus',
    'btnThemeToggle',
    'themeIconSun',
    'themeIconMoon',
    'themeBtnLabel',
    'visual-preview-box',
    'surveillance-spark-svg',
    'gateway-card--student',
    'gateway-card--teacher',
    'href="/student_portal"',
    'href="/teacher_portal"',
    'src="/favicon.png"',
    'class="brand-logo-img"'
  ].forEach(marker => {
    assert(html.includes(marker), `index.html missing expected UI marker: ${marker}`);
  });
  assert(!html.includes('gatewayHealthPill'), 'gatewayHealthPill header badge should be removed');
  assert(!html.includes('Gateway Online'), 'Gateway Online header text should be removed');
  assert(!html.includes('Assessment Cloud'), 'Assessment Cloud header subtitle should be removed');

  // 2. Validate CSS brace balance and gateway rules
  assert.strictEqual((css.match(/\{/g) || []).length, (css.match(/\}/g) || []).length, 'index.css must have balanced braces');
  [
    '.gateway-stage',
    '.gateway-aurora',
    '.gateway-grid-overlay',
    '.telemetry-strip',
    '.gateway-cards-grid',
    '.gateway-card--student',
    '.gateway-card--teacher',
    '.visual-preview-box',
    '.portal-cta--student',
    '.portal-cta--teacher',
    '.theme-switch-btn',
    '[data-theme="light"] .hero-title'
  ].forEach(rule => {
    assert(css.includes(rule), `index.css missing gateway style: ${rule}`);
  });

  // 3. Validate script syntax and zero Urdu characters
  const scripts = [...html.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi)];
  assert(scripts.length >= 1, 'Expected inline script block');
  scripts.forEach((m, i) => {
    new Function(m[1]);
    assert.strictEqual(/[\u0600-\u06FF]/.test(m[1]), false, `Zero Urdu characters in script #${i}`);
  });
  assert.strictEqual(/[\u0600-\u06FF]/.test(html), false, 'Zero Urdu characters in frontend/index.html');
  assert.strictEqual(/[\u0600-\u06FF]/.test(css), false, 'Zero Urdu characters in frontend/index.css');
  console.log('✅ TEST 1 PASSED: Vector SVG icons, dual theme rules, JS syntax & clean markup verified.');

  // 4. Execute actual Dark <-> Light theme functions extracted from frontend/index.html
  let currentTheme = 'dark';
  const elements = {
    themeIconSun: { style: { display: 'inline-block' } },
    themeIconMoon: { style: { display: 'none' } },
    themeBtnLabel: { textContent: '' }
  };
  const storage = {};
  const scriptSrc = scripts[0][1];
  const fnSliceMatch = scriptSrc.match(/function updateThemeToggleUI[\s\S]*?localStorage\.setItem\('nigraan_theme', next\);\s*updateThemeToggleUI\(next\);\s*\}/);
  assert(fnSliceMatch, 'Could not locate real updateThemeToggleUI and toggleTheme functions in index.html');
  const extractThemeFns = new Function(
    'document',
    'localStorage',
    `${fnSliceMatch[0]}; return { toggleTheme, updateThemeToggleUI };`
  );
  const { toggleTheme, updateThemeToggleUI } = extractThemeFns(
    {
      documentElement: {
        getAttribute: () => currentTheme,
        setAttribute: (_k, v) => { currentTheme = v; }
      },
      getElementById: (id) => elements[id] || null
    },
    {
      setItem: (k, v) => { storage[k] = v; }
    }
  );
  updateThemeToggleUI(currentTheme);
  assert.strictEqual(elements.themeIconSun.style.display, 'inline-block');
  assert.strictEqual(elements.themeIconMoon.style.display, 'none');
  assert.strictEqual(elements.themeBtnLabel.textContent, 'Light Mode');
  toggleTheme();
  assert.strictEqual(currentTheme, 'light');
  assert.strictEqual(storage.nigraan_theme, 'light');
  assert.strictEqual(elements.themeIconSun.style.display, 'none');
  assert.strictEqual(elements.themeIconMoon.style.display, 'inline-block');
  assert.strictEqual(elements.themeBtnLabel.textContent, 'Dark Mode');
  toggleTheme();
  assert.strictEqual(currentTheme, 'dark');
  assert.strictEqual(elements.themeIconSun.style.display, 'inline-block');
  assert.strictEqual(elements.themeIconMoon.style.display, 'none');
  assert.strictEqual(elements.themeBtnLabel.textContent, 'Light Mode');
  console.log('✅ TEST 2 PASSED: Real index.html theme switcher toggles Dark/Light icons and labels accurately.');

  // 5. Boot isolated backend server and verify HTTP routes & assets work cleanly
  const { requestListener } = require('../backend/server');
  const server = http.createServer(requestListener);
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));

  try {
    const [home, cssRes, faviconRes, studentRes, teacherRes, healthRes] = await Promise.all([
      fetchLocal('/'),
      fetchLocal('/index.css'),
      fetchLocal('/favicon.png'),
      fetchLocal('/student_portal'),
      fetchLocal('/teacher_portal'),
      fetchLocal('/api/health')
    ]);

    assert.strictEqual(home.status, 200);
    assert(home.body.includes('gateway-cards-grid'), 'GET / must serve redesigned landing page');
    assert.strictEqual(cssRes.status, 200);
    assert(cssRes.body.includes('.gateway-stage'), 'GET /index.css must serve new gateway styles');
    assert.strictEqual(faviconRes.status, 200);
    assert(String(faviconRes.headers['content-type']).startsWith('image/'), 'GET /favicon.png must serve image');
    assert.strictEqual(studentRes.status, 200);
    assert(studentRes.body.toLowerCase().includes('student'), 'GET /student_portal must load Student Portal');
    assert.strictEqual(teacherRes.status, 200);
    assert(teacherRes.body.toLowerCase().includes('teacher'), 'GET /teacher_portal must load Teacher Portal');
    assert.strictEqual(healthRes.status, 200);
    const healthJson = JSON.parse(healthRes.body);
    assert.strictEqual(healthJson.status, 'online', '/api/health must return status: online');
    console.log('✅ TEST 3 PASSED: Live routes (/, /index.css, /favicon.png, /student_portal, /teacher_portal, /api/health) all return 200 OK.');
  } finally {
    if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
    server.close();
    try { await require('mongoose').disconnect(); } catch (e) {}
  }

  console.log('\n================================================================');
  console.log('🏁 ALL GATEWAY LANDING UI & ICON VERIFICATION TESTS PASSED!');
  console.log('================================================================');
  process.exit(0);
})().catch(err => {
  console.error('❌ GATEWAY UI TEST FAILED:', err);
  process.exit(1);
});
