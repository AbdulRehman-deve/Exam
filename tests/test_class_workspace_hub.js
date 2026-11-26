const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

console.log('================================================================');
console.log('🧪 TESTING CLASS WORKSPACE 3-MODULE HUB & ORDERED WORKFLOW UI');
console.log('================================================================');

const html = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'teacher_portal.html'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'teacher_portal.css'), 'utf8');

const requiredIds = [
  'labWorkspaceHeaderCard',
  'classWorkspaceHubView',
  'cardClassModuleLabs',
  'cardClassModuleQB',
  'cardClassModuleStudents',
  'classHubLabsCount',
  'classHubQBCount',
  'classHubStudentsCount',
  'classSubViewLabs',
  'classSubViewQB',
  'classSubViewStudents',
  'classSubpageHeaderLabs',
  'btnBackFromLabsPage',
  'btnBackFromQbPage',
  'btnBackFromStudentsPage',
  'crumbSep3',
  'crumbSubModule',
  'crumbSubModuleLabel',
  'btnWorkflowSendLab'
];
requiredIds.forEach(id => {
  assert(html.includes(`id="${id}"`), `Missing element id="${id}" in teacher_portal.html`);
});

// Ensure removed subnav strip and All 3 Class Options button stay absent cleanly
assert(!html.includes('id="classSubnavBar"'), 'Subnav strip #classSubnavBar must be removed cleanly');
assert(!html.includes('id="btnClassSubViewHub"'), 'Subnav All Options button must be removed cleanly');
assert(!html.includes('id="btnBackToClassHub"') && !html.includes('All 3 Class Options'), 'All 3 Class Options button must be removed cleanly');

assert(css.includes('.class-workspace-hub-grid'), 'Missing .class-workspace-hub-grid in teacher_portal.css');
assert(css.includes('.class-module-card.active'), 'Missing .class-module-card.active in teacher_portal.css');
assert(css.includes('.lab-workflow-stepper'), 'Missing .lab-workflow-stepper in teacher_portal.css');
assert(css.includes('[data-theme="light"] .class-qb-hero-card'), 'Missing Light theme QB hero card rule');
assert(css.includes('[data-theme="light"] .roster-bulk-bar'), 'Missing Light theme roster bulk bar rule');

// Parse all scripts and verify switchClassSubView + hub transitions in sandbox
const scripts = html.match(/<script>([\s\S]*?)<\/script>/g) || [];
scripts.forEach(s => new vm.Script(s.replace(/^<script>|<\/script>$/g, '')));
const mainScript = scripts.map(b => b.replace(/^<script>|<\/script>$/g, '')).join('\n');

// Verify selectClassSubject opens the 3-option Hub view
const selectStart = mainScript.indexOf('function selectClassSubject(subjId)');
const selectEnd = mainScript.indexOf('function filterSubjects(', selectStart);
const selectBody = mainScript.slice(selectStart, selectEnd);
assert(selectBody.includes("switchClassSubView('hub')"), 'selectClassSubject must land on the 3-option workspace hub');

// Verify switchClassSubView('hub' -> 'labs' -> 'questionBank' -> 'students' -> 'hub')
const ids = [
  'labWorkspaceHeaderCard',
  'classWorkspaceHubView',
  'cardClassModuleLabs',
  'cardClassModuleQB',
  'cardClassModuleStudents',
  'classSubViewLabs',
  'classSubViewQB',
  'classSubViewStudents',
  'crumbWorkspace',
  'crumbSep3',
  'crumbSubModule',
  'crumbSubModuleLabel',
  'labsPageContextBadge',
  'classHubQBCount'
];
const els = {};
ids.forEach(id => {
  els[id] = {
    style: {},
    innerHTML: '',
    innerText: '',
    scrollIntoView() {},
    classList: {
      classes: new Set(),
      toggle(c, f) {
        if (f) this.classes.add(c);
        else this.classes.delete(c);
      }
    }
  };
});

let qbRendered = 0;
let stuRendered = 0;
const sb = {
  console,
  encodeURIComponent,
  currentLabClass: { name: 'BSCS-3A', id: 'CLS-1', session: '2024-2028' },
  currentLabSubject: { code: 'COC-31', name: 'Data Structures' },
  escapeHtml: s => String(s || ''),
  document: { getElementById: id => els[id] || null },
  window: { scrollTo() {} },
  renderClassQuestionBank: () => { qbRendered++; },
  renderClassStudents: () => { stuRendered++; },
  fetch: async () => ({ ok: false })
};

const sliceStart = mainScript.indexOf("let currentClassSubView = 'hub';");
const sliceEnd = mainScript.indexOf('async function renderClassQuestionBank(');
assert(sliceStart > 0 && sliceEnd > sliceStart, 'Could not locate switchClassSubView block');

vm.runInNewContext(mainScript.slice(sliceStart, sliceEnd), sb);

sb.switchClassSubView('hub');
assert.strictEqual(els.classWorkspaceHubView.style.display, 'block', 'Hub cards must be visible on initial class open');
assert.strictEqual(els.labWorkspaceHeaderCard.style.display, 'block', 'Hub header card visible on hub page');
assert.strictEqual(els.classSubViewLabs.style.display, 'none');
assert.strictEqual(els.classSubViewQB.style.display, 'none');
assert.strictEqual(els.classSubViewStudents.style.display, 'none');
assert.strictEqual(els.crumbSubModule.style.display, 'none');

sb.switchClassSubView('labs');
assert.strictEqual(els.classWorkspaceHubView.style.display, 'none', 'Hub cards hide so Practical Labs opens on its own next page');
assert.strictEqual(els.labWorkspaceHeaderCard.style.display, 'none', 'Hub header hides on dedicated subpage');
assert.strictEqual(els.classSubViewLabs.style.display, 'block', 'Clicking Practical Labs opens dedicated Labs create/send page');
assert.strictEqual(els.classSubViewQB.style.display, 'none');
assert.strictEqual(els.classSubViewStudents.style.display, 'none');
assert.strictEqual(els.crumbSubModule.style.display, 'inline-flex');
assert.strictEqual(els.crumbSubModuleLabel.innerText, '🧪 Practical Labs');
assert(els.labsPageContextBadge.innerText.includes('COC-31') && els.labsPageContextBadge.innerText.includes('BSCS-3A'));

sb.switchClassSubView('questionBank');
assert.strictEqual(els.classWorkspaceHubView.style.display, 'none', 'Hub cards hide so Class Question Bank opens on its own next page');
assert.strictEqual(els.classSubViewLabs.style.display, 'none');
assert.strictEqual(els.classSubViewQB.style.display, 'block', 'Clicking Class Question Bank opens dedicated QB page');
assert.strictEqual(els.classSubViewStudents.style.display, 'none');
assert.strictEqual(els.crumbSubModuleLabel.innerText, '📚 Class Question Bank');
assert.strictEqual(qbRendered, 1);

sb.switchClassSubView('students');
assert.strictEqual(els.classWorkspaceHubView.style.display, 'none', 'Hub cards hide so Enrolled Students opens on its own next page');
assert.strictEqual(els.classSubViewLabs.style.display, 'none');
assert.strictEqual(els.classSubViewQB.style.display, 'none');
assert.strictEqual(els.classSubViewStudents.style.display, 'block', 'Clicking Enrolled Students opens dedicated Students page');
assert.strictEqual(els.crumbSubModuleLabel.innerText, '👥 Enrolled Students');
assert.strictEqual(stuRendered, 1);

sb.switchClassSubView('hub');
assert.strictEqual(els.classWorkspaceHubView.style.display, 'block', 'Back button returns cleanly to 3-option Hub page');
assert.strictEqual(els.labWorkspaceHeaderCard.style.display, 'block');
assert.strictEqual(els.classSubViewLabs.style.display, 'none');
assert.strictEqual(els.crumbSubModule.style.display, 'none');

assert.strictEqual(/[\u0600-\u06FF]/.test(html), false, 'Zero Urdu chars allowed in teacher_portal.html');

console.log('✓ 3-Option Class Workspace Hub, ordered navigation, workflow UI, Light/Dark CSS, and zero Urdu verified!');
console.log('🎉 ALL CLASS WORKSPACE HUB TESTS PASSED!');
