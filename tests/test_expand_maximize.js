const { readAsset, findAsset } = require('./test_helper');
const fs = require('fs');
const assert = require('assert');

console.log('--- RUNNING EXPAND / MAXIMIZE VERIFICATION TESTS ---');

const css = readAsset('student_portal.css');
const html = readAsset('student_portal.html');

// Test 1: CSS Grid Traps Removed
console.log('Test 1: Verify 0px 1fr track is completely eliminated from CSS...');
assert.strictEqual(/0px\s+1fr/.test(css), false, 'CSS still contains forbidden "0px 1fr" pattern!');
console.log('✓ PASS: No 0px 1fr grid track in student_portal.css');

// Test 2: .tools-maximized has robust flex definitions
console.log('Test 2: Verify .exam-workspace.tools-maximized uses flex...');
assert.ok(css.includes('.exam-workspace.tools-maximized {'), 'Missing .exam-workspace.tools-maximized rule');
assert.ok(css.includes('display: flex !important;'), 'Missing display: flex !important in CSS');
assert.ok(css.includes('flex: 1 1 100% !important;'), 'Missing flex: 1 1 100% !important for toolsPane in CSS');
console.log('✓ PASS: .tools-maximized flex layout correctly configured in student_portal.css');

// Test 3: JavaScript function identifiers and error safeguards
console.log('Test 3: Verify toggleToolsMaximize implementation and pptRenderDeck call...');
assert.ok(!html.includes('renderPptDeck()'), 'Found non-existent renderPptDeck() call!');
assert.ok(html.includes('pptRenderDeck()'), 'Missing pptRenderDeck() call!');
assert.ok(html.includes('function toggleToolsMaximize()'), 'Missing toggleToolsMaximize function');
assert.ok(html.includes('toolsPane.style.display = \'flex\';'), 'toggleToolsMaximize must set toolsPane flex');
assert.ok(html.includes('toolsPane.style.width = \'100%\';'), 'toggleToolsMaximize must set toolsPane width 100%');
console.log('✓ PASS: toggleToolsMaximize correctly written with zero undefined function errors');

// Test 4: Workspace reset on quiz launch
console.log('Test 4: Verify launchQuiz and toggleToolsPane cleanly reset layout states...');
assert.ok(html.includes("workspace.classList.remove('tools-maximized');"), 'Must reset tools-maximized on launch and close');
assert.ok(html.includes("maxBtn.innerHTML = '⛶ Expand';"), 'Must reset expand button text on launch/close');
console.log('✓ PASS: Workspace states reset properly');

// Test 5: Verify all 5 tool view containers exist and have proper class
console.log('Test 5: Verify all 5 tool views exist in HTML...');
['ide', 'word', 'excel', 'powerpoint', 'visio'].forEach(tool => {
  assert.ok(html.includes(`id="toolView_${tool}"`), `Missing tool view container for ${tool}`);
});
console.log('✓ PASS: All 5 tool view containers are present');

// Test 6: Verify Urdu characters are absent from portal files
console.log('Test 6: Verify 0 Urdu characters in portal files...');
const urduRegex = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;
assert.ok(!urduRegex.test(css), 'student_portal.css contains Urdu characters!');
assert.ok(!urduRegex.test(html), 'student_portal.html contains Urdu characters!');
console.log('✓ PASS: 0 Urdu characters detected in student_portal files');

console.log('--- ALL EXPAND / MAXIMIZE TESTS PASSED (6/6) ---');

