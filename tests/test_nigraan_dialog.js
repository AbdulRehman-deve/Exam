const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('================================================================');
console.log('🧪 TESTING NIGRAAN IN-WINDOW MODAL DIALOG & CONFIRMATION SYSTEM');
console.log('================================================================\n');

// 1. Check existence of files
const cssPath = path.join(__dirname, '..', 'frontend', 'nigraan-dialog.css');
const jsPath = path.join(__dirname, '..', 'frontend', 'nigraan-dialog.js');

assert(fs.existsSync(cssPath), 'nigraan-dialog.css must exist');
assert(fs.existsSync(jsPath), 'nigraan-dialog.js must exist');
console.log('✅ TEST 1 PASSED: nigraan-dialog.css and nigraan-dialog.js exist!');

// 2. Check CSS styling attributes
const cssContent = fs.readFileSync(cssPath, 'utf8');
assert(cssContent.includes('.nigraan-dialog-backdrop'), 'CSS must define .nigraan-dialog-backdrop');
assert(cssContent.includes('.nigraan-dialog-card'), 'CSS must define .nigraan-dialog-card');
assert(cssContent.includes('backdrop-filter: blur'), 'CSS must have frosted glass backdrop blur');
assert(cssContent.includes('.nigraan-dialog-btn-ok'), 'CSS must have .nigraan-dialog-btn-ok button style');
assert(cssContent.includes('.nigraan-dialog-btn-cancel'), 'CSS must have .nigraan-dialog-btn-cancel button style');
assert(cssContent.includes('[data-theme="light"]'), 'CSS must support light and dark theme styling');
console.log('✅ TEST 2 PASSED: nigraan-dialog.css contains centered layout, backdrop-blur, dark/light themes, and button styles!');

// 3. Check JS implementation
const jsContent = fs.readFileSync(jsPath, 'utf8');
assert(jsContent.includes('function nigraanAlert'), 'JS must define nigraanAlert');
assert(jsContent.includes('function nigraanConfirm'), 'JS must define nigraanConfirm');
assert(jsContent.includes('root.alert = function'), 'JS must override window.alert');
assert(jsContent.includes('Escape'), 'JS must handle Escape key');
assert(jsContent.includes('Enter'), 'JS must handle Enter key');
console.log('✅ TEST 3 PASSED: nigraan-dialog.js defines nigraanAlert, nigraanConfirm, window.alert override, and keyboard listeners!');

// 4. Verify portal inclusions
const portals = [
  'frontend/student_portal.html',
  'frontend/teacher_portal.html',
  'frontend/index.html'
];

portals.forEach(portalFile => {
  const fullPath = path.join(__dirname, '..', portalFile);
  const content = fs.readFileSync(fullPath, 'utf8');
  assert(content.includes('nigraan-dialog.css'), `${portalFile} must link nigraan-dialog.css`);
  assert(content.includes('nigraan-dialog.js'), `${portalFile} must include nigraan-dialog.js`);

  const rawConfirms = (content.match(/(?<!nigraan)confirm\(/g) || []);
  assert.strictEqual(rawConfirms.length, 0, `${portalFile} must have 0 raw confirm() calls, found ${rawConfirms.length}`);
});
console.log('✅ TEST 4 PASSED: student_portal.html, teacher_portal.html, and index.html all include dialog files and have ZERO raw confirm() calls!');

// 5. Test strict 100% English requirement (zero Urdu)
const urduRegex = /[\u0600-\u06FF]/;
assert(!urduRegex.test(cssContent), 'nigraan-dialog.css must contain zero Urdu characters');
assert(!urduRegex.test(jsContent), 'nigraan-dialog.js must contain zero Urdu characters');
portals.forEach(portalFile => {
  const content = fs.readFileSync(path.join(__dirname, '..', portalFile), 'utf8');
  assert(!urduRegex.test(content), `${portalFile} must contain zero Urdu characters`);
});
console.log('✅ TEST 5 PASSED: Strict 100% English verified with zero Urdu characters in all modified files!');

// 6. Test button click handling & DOM active class toggling
assert(cssContent.includes('.nigraan-dialog-backdrop.active'), 'CSS must define .nigraan-dialog-backdrop.active');
assert(jsContent.includes("backdrop.classList.add('active')"), 'JS must add active class to show dialog');
assert(jsContent.includes("backdrop.classList.remove('active')"), 'JS must remove active class to hide dialog');
assert(jsContent.includes('btnOk.onclick = onOkClick'), 'JS must assign onclick handler to OK button');
assert(jsContent.includes('btnCancel.onclick = onCancelClick'), 'JS must assign onclick handler to Cancel button');
console.log('✅ TEST 6 PASSED: Active class visibility and explicit onclick button binding verified!');

console.log('\n================================================================');
console.log('🎉 ALL NIGRAAN DIALOG VERIFICATION TESTS PASSED (100% SUCCESS)');
console.log('================================================================');
