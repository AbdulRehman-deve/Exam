const fs = require('fs');
const assert = require('assert');

// 1. Verify CSS rules exist in teacher_portal.css
const css = fs.readFileSync('d:/Antigravity Tasks/teacher_portal.css', 'utf8');

assert.ok(css.includes('#qbImportModalContent'), 'Modal content CSS must exist');
assert.ok(css.includes('.qb-import-scrollable-list'), 'Scrollable list CSS must exist');
assert.ok(css.includes('overflow-y: scroll !important'), 'List must have forced vertical scroll');
assert.ok(css.includes('display: block !important'), 'List must use block layout to prevent squashing');
assert.ok(css.includes('.qb-import-folder-card'), 'Folder card CSS must exist');
assert.ok(css.includes('min-height: 52px !important'), 'Folder header must have min-height 52px');
assert.ok(css.includes('.qb-import-folder-body'), 'Folder body CSS must exist');
assert.ok(css.includes('.qb-import-question-card'), 'Question card CSS must exist');
assert.ok(css.includes('scrollbar-color: #6366f1'), 'Firefox scrollbar color must be configured');
assert.ok(css.includes('.qb-import-scrollable-list::-webkit-scrollbar'), 'Webkit scrollbar must be configured');

console.log('✅ CSS structure verified: block layout, fixed min-heights, forced scrolling, custom scrollbar.');

// 2. Verify HTML template
const html = fs.readFileSync('d:/Antigravity Tasks/teacher_portal.html', 'utf8');
assert.ok(html.includes('id="qbImportQuestionsListContainer" class="qb-import-scrollable-list"'), 'List container in HTML must match');
assert.ok(html.includes('class="qb-import-folder-card'), 'Folder card must be rendered in HTML');
assert.ok(html.includes('class="qb-import-folder-body"'), 'Folder body class must be present');
assert.ok(html.includes('toggleImportFolder'), 'toggleImportFolder function must be present');
assert.ok(html.includes('toggleAllImportFolders'), 'toggleAllImportFolders function must be present');

console.log('✅ HTML structure verified.');
console.log('🎉 ALL MODAL RENDER TESTS PASSED!');

