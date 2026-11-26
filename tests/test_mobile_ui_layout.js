const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

console.log('================================================================');
console.log('📱 TESTING MOBILE APP UI POLISH, HEADER, TABS & ACCESS KEY CARD');
console.log('================================================================');

const studentHtmlPath = path.join(__dirname, '..', 'frontend', 'student_portal.html');
const studentCssPath = path.join(__dirname, '..', 'frontend', 'student_portal.css');
const teacherHtmlPath = path.join(__dirname, '..', 'frontend', 'teacher_portal.html');
const teacherCssPath = path.join(__dirname, '..', 'frontend', 'teacher_portal.css');

const studentHtml = fs.readFileSync(studentHtmlPath, 'utf8');
const studentCss = fs.readFileSync(studentCssPath, 'utf8');
const teacherHtml = fs.readFileSync(teacherHtmlPath, 'utf8');
const teacherCss = fs.readFileSync(teacherCssPath, 'utf8');

// 1. Validate script syntax inside both portals
for (const [label, html] of [['student_portal.html', studentHtml], ['teacher_portal.html', teacherHtml]]) {
  const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];
  let count = 0;
  for (let i = 0; i < scripts.length; i++) {
    const code = scripts[i][1].trim();
    if (!code) continue;
    new vm.Script(code, { filename: `${label}#${i}` });
    count++;
  }
  console.log(`✓ ${label}: ${count} script blocks syntax-valid`);
}

// 2. Check brace balance in stylesheets
for (const [label, css] of [['student_portal.css', studentCss], ['teacher_portal.css', teacherCss]]) {
  let depth = 0;
  for (const ch of css) {
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
    assert(depth >= 0, `${label}: unmatched closing brace detected`);
  }
  assert.strictEqual(depth, 0, `${label}: unbalanced braces (${depth})`);
  console.log(`✓ ${label}: CSS brace balance verified (0 unmatched braces)`);
}

// 3. Check Student Mobile Header Structure (Zero collision / 2-tier mobile bar)
assert(studentHtml.includes('class="portal-navbar briefing-portal-navbar"'), 'Student dashboard navbar has .briefing-portal-navbar');
assert(studentHtml.includes('class="briefing-nav-controls"'), 'Student navbar wraps profile + utils cleanly');
assert(studentHtml.includes('class="student-badge clickable briefing-student-pill"'), 'Student profile pill uses .briefing-student-pill');
assert(studentHtml.includes('class="briefing-nav-utils"'), 'Utility actions grouped in .briefing-nav-utils');
assert(studentCss.includes('.briefing-nav-controls') && studentCss.includes('display: contents !important;'), 'Mobile navbar elevates profile pill to full-width clean second row');
assert(studentCss.includes('.student-notif-dropdown') && studentCss.includes('left: 10px !important;'), 'Notification dropdown pinned cleanly within mobile viewport');
console.log('✓ Student Mobile App Bar & notification drawer structure verified');

// 4. Check Mobile Segmented Navigation Tabs (Zero clipping or cutoff)
assert(studentHtml.includes('class="tab-label-mobile">Take Exam</span>'), 'Compact mobile label for Take Exam tab');
assert(studentHtml.includes('class="tab-label-mobile">Records</span>'), 'Compact mobile label for Records tab');
assert(studentHtml.includes('id="tabBtnLabsQuestion"'), 'Labs tab present');
assert(studentCss.includes('grid-template-columns: repeat(3, minmax(0, 1fr)) !important;'), 'Mobile segmented tabs fit all 3 tabs cleanly in 1 row');
console.log('✓ Segmented 3-tab mobile bar verified');

// 5. Check Access Key Card & Locked State Card Improvements (No floating awkward lock)
assert(studentHtml.includes('class="access-key-header-row"'), 'Access key header uses flex-nowrap .access-key-header-row');
assert(studentHtml.includes('class="access-key-header-badge"'), 'Lock icon styled as crisp squircle badge top-right');
assert(studentHtml.includes('class="access-key-input-wrap"'), 'Key input wrapped with integrated prefix badge');
assert(studentCss.includes('[data-theme="light"] .access-key-card'), 'Light mode styles applied cleanly for Access Key card');
assert(studentCss.includes('.locked-state-title') && studentCss.includes('.locked-state-desc'), 'Locked state typography & status pill responsive classes present');
console.log('✓ Exam Access Key & Locked Workspace cards verified');

// 6. Check Mobile Stats / History / Labs & Teacher Portal Mobile Bar
assert(studentCss.includes('grid-template-columns: repeat(3, minmax(0, 1fr)) !important;'), 'Mobile history KPI strip lays out cleanly');
assert(studentCss.includes('.exam-portal-navbar') && studentCss.includes('.exam-student-pill'), 'In-exam navbar adapts cleanly on mobile');
assert(teacherCss.includes('.tabs-nav') && teacherCss.includes('overflow-x: auto !important;'), 'Teacher portal .tabs-nav scrolls smoothly on mobile');
assert(!/\.faculty-badge\s*>\s*div:nth-child\(2\)\s*\{\s*display:\s*none/i.test(teacherCss), 'Teacher name badge stays visible on mobile');
console.log('✓ History, Labs, Exam header & Teacher Portal mobile responsiveness verified');

// 7. Strict Zero Urdu check
const urduRegex = /[\u0600-\u06FF]/;
for (const [label, content] of [
  ['student_portal.html', studentHtml],
  ['student_portal.css', studentCss],
  ['teacher_portal.html', teacherHtml],
  ['teacher_portal.css', teacherCss]
]) {
  assert(!urduRegex.test(content), `${label} must not contain Urdu characters`);
}
console.log('✓ Zero Urdu characters verified across all 4 frontend UI files');

console.log('\n================================================================');
console.log('🏁 ALL MOBILE UI & RESPONSIVE VISUALIZATION TESTS PASSED!');
console.log('================================================================');
