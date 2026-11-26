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
  'btnClassSubViewHub',
  'btnClassSubViewLabs',
  'btnClassSubViewQB',
  'btnClassSubViewStudents',
  'classWorkspaceHubView',
  'classHubLabsCount',
  'classHubQBCount',
  'classHubStudentsCount',
  'classSubViewLabs',
  'classSubViewQB',
  'classSubViewStudents',
  'btnWorkflowSendLab',
  'btnBackToClassHub'
];
requiredIds.forEach(id => {
  assert(html.includes(`id="${id}"`), `Missing element id="${id}" in teacher_portal.html`);
});

assert(css.includes('.class-workspace-hub-grid'), 'Missing .class-workspace-hub-grid in teacher_portal.css');
assert(css.includes('.class-module-card'), 'Missing .class-module-card in teacher_portal.css');
assert(css.includes('.lab-workflow-stepper'), 'Missing .lab-workflow-stepper in teacher_portal.css');
assert(css.includes('[data-theme="light"] .class-qb-hero-card'), 'Missing Light theme QB hero card rule');
assert(css.includes('[data-theme="light"] .roster-bulk-bar'), 'Missing Light theme roster bulk bar rule');

// Ensure #btnClassSubViewQB does not have stale inline purple highlight override
assert(
  !html.includes('id="btnClassSubViewQB" onclick="switchClassSubView(\'questionBank\')" style="background:'),
  'Question Bank button should not carry hardcoded active purple inline background'
);

// Parse all scripts and verify switchClassSubView + hub transitions in sandbox
const scripts = html.match(/<script>([\s\S]*?)<\/script>/g) || [];
scripts.forEach(s => new vm.Script(s.replace(/^<script>|<\/script>$/g, '')));
const mainScript = scripts.map(b => b.replace(/^<script>|<\/script>$/g, '')).join('\n');

// Verify selectClassSubject opens the 3-option Hub view
const selectStart = mainScript.indexOf('function selectClassSubject(subjId)');
const selectEnd = mainScript.indexOf('function filterSubjects(', selectStart);
const selectBody = mainScript.slice(selectStart, selectEnd);
assert(selectBody.includes("switchClassSubView('hub')"), 'selectClassSubject must land on the 3-option workspace hub');

// Verify switchClassSubView('hub' -> 'labs' -> 'questionBank' -> 'students')
const ids = [
  'classWorkspaceHubView',
  'classSubViewLabs',
  'classSubViewQB',
  'classSubViewStudents',
  'btnClassSubViewHub',
  'btnClassSubViewLabs',
  'btnClassSubViewQB',
  'btnClassSubViewStudents',
  'btnBackToClassHub',
  'classSubViewQuickAction',
  'classSubTabQBCount',
  'classHubQBCount'
];
const els = {};
ids.forEach(id => {
  els[id] = {
    style: {},
    innerHTML: '',
    innerText: '',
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
  currentLabClass: { name: 'BSCS-3A', id: 'CLS-1' },
  currentLabSubject: { code: 'COC-31', name: 'Data Structures' },
  escapeHtml: s => String(s || ''),
  document: { getElementById: id => els[id] || null },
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
assert.strictEqual(els.classSubViewLabs.style.display, 'none');
assert.strictEqual(els.classSubViewQB.style.display, 'none');
assert.strictEqual(els.classSubViewStudents.style.display, 'none');
assert.strictEqual(els.btnBackToClassHub.style.display, 'none');
assert(els.btnClassSubViewHub.classList.classes.has('active'));

sb.switchClassSubView('labs');
assert.strictEqual(els.classWorkspaceHubView.style.display, 'none');
assert.strictEqual(els.classSubViewLabs.style.display, 'block', 'Clicking Practical Labs opens dedicated Labs create/send window');
assert.strictEqual(els.btnBackToClassHub.style.display, 'inline-flex');
assert(els.classSubViewQuickAction.innerHTML.includes('Create New Lab'));
assert(els.btnClassSubViewLabs.classList.classes.has('active'));

sb.switchClassSubView('questionBank');
assert.strictEqual(els.classSubViewQB.style.display, 'block', 'Clicking Class Question Bank opens QB window');
assert.strictEqual(qbRendered, 1);
assert(els.btnClassSubViewQB.classList.classes.has('active'));
assert(!els.btnClassSubViewLabs.classList.classes.has('active'));

sb.switchClassSubView('students');
assert.strictEqual(els.classSubViewStudents.style.display, 'block', 'Clicking Enrolled Students opens Students roster window');
assert.strictEqual(stuRendered, 1);
assert(els.classSubViewQuickAction.innerHTML.includes('Enroll Student'));
assert(els.btnClassSubViewStudents.classList.classes.has('active'));

assert.strictEqual(/[\u0600-\u06FF]/.test(html), false, 'Zero Urdu chars allowed in teacher_portal.html');

console.log('✓ 3-Option Class Workspace Hub, ordered navigation, workflow UI, Light/Dark CSS, and zero Urdu verified!');
console.log('🎉 ALL CLASS WORKSPACE HUB TESTS PASSED!');
