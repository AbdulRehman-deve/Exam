const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

console.log('================================================================');
console.log('🧪 TESTING ROSTER COUNT CONSISTENCY (NO 9 vs 10 FLICKERING)');
console.log('================================================================');

const PORT = 3097;
const DB_PATH = path.join(__dirname, '..', 'backend', 'nigraan_database.json');
const FRONTEND_DB_PATH = path.join(__dirname, '..', 'frontend', 'backend', 'nigraan_database.json');

function request(method, reqPath, body) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request({
      hostname: '127.0.0.1',
      port: PORT,
      path: reqPath,
      method,
      headers: {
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
          resolve({ status: res.statusCode, json: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, raw: data });
        }
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

(async () => {
  const backupMain = fs.existsSync(DB_PATH) ? fs.readFileSync(DB_PATH, 'utf8') : null;
  const backupFrontend = fs.existsSync(FRONTEND_DB_PATH) ? fs.readFileSync(FRONTEND_DB_PATH, 'utf8') : null;

  const { app } = require('../backend/server');
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
  console.log(`✓ Isolated test server listening on port ${PORT}`);

  try {
    const uid = Date.now();
    const className = `BSCS-ROST-${String(uid).slice(-4)}`;
    const classId = `CLS-${className}`;

    // 1. Auto-initialize or enroll 10 students, remove 1 -> expect 9 consistently across backend endpoints
    const ids = [];
    for (let i = 1; i <= 10; i++) {
      const sid = `ROST-${uid}-${i}`;
      ids.push(sid);
      const enr = await request('POST', '/api/lab-classes/students/enroll', {
        student_id: sid,
        full_name: `Roster Student ${i}`,
        email: `rost_${uid}_${i}@university.edu.pk`,
        section: className,
        class_id: classId
      });
      assert.strictEqual(enr.status, 200);
    }

    const r1 = await request('GET', `/api/lab-classes/students?class_name=${encodeURIComponent(className)}&class_id=${encodeURIComponent(classId)}`);
    assert.strictEqual(r1.status, 200);
    assert.strictEqual(r1.json.count, 10);
    assert.strictEqual(r1.json.students.length, 10);

    // 2. Remove student #10 -> count must drop to 9 cleanly
    const remRes = await request('POST', '/api/lab-classes/students/remove', {
      student_ids: [ids[9]],
      class_name: className,
      class_id: classId,
      section: className
    });
    assert.strictEqual(remRes.status, 200);

    const r2 = await request('GET', `/api/lab-classes/students?class_name=${encodeURIComponent(className)}&class_id=${encodeURIComponent(classId)}`);
    assert.strictEqual(r2.json.students.length, 9, 'After removing 1 student, roster length must stay 9');
    assert.strictEqual(r2.json.count, 9, 'count field must match students.length === 9');

    // 3. Even if an un-synced container still returned 10, excluded_ids + /api/teacher/sync-state keeps it 9
    const r3 = await request('GET', `/api/lab-classes/students?class_name=${encodeURIComponent(className)}&class_id=${encodeURIComponent(classId)}&excluded_ids=${encodeURIComponent(ids[8])}`);
    assert.strictEqual(r3.json.students.length, 8, 'excluded_ids param must consistently filter un-synced removals');

    const syncRes = await request('POST', '/api/teacher/sync-state', {
      excluded_students: [ids[9]]
    });
    assert.strictEqual(syncRes.status, 200);
    assert(Array.isArray(syncRes.json.deleted_students), 'sync-state must return deleted_students');
    assert(syncRes.json.deleted_students.includes(ids[9].toUpperCase()), 'sync-state must preserve removed student tombstone');

    // 4. Re-enrolling a previously deleted student must clear deleted_students so they reappear immediately
    const reEnr = await request('POST', '/api/lab-classes/students/enroll', {
      student_id: ids[9],
      full_name: 'Roster Student 10 Rejoined',
      email: `rost_${uid}_10@university.edu.pk`,
      section: className,
      class_id: classId
    });
    assert.strictEqual(reEnr.status, 200);
    const r4 = await request('GET', `/api/lab-classes/students?class_name=${encodeURIComponent(className)}&class_id=${encodeURIComponent(classId)}`);
    assert.strictEqual(r4.json.students.length, 10, 'Re-enrolled student must be cleared from deleted_students and visible');

    console.log('✓ Backend API verified: roster count is strictly deterministic (no 9 vs 10 drift)');

    // 5. Verify frontend teacher_portal.html atomic counter synchronization & exclusion normalization
    const tpHtml = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'teacher_portal.html'), 'utf8');
    const scripts = tpHtml.match(/<script>([\s\S]*?)<\/script>/g) || [];
    const mainScript = scripts.map(b => b.replace(/^<script>|<\/script>$/g, '')).join('\n');

    const elements = {
      classHubStudentsCount: { innerText: '0 Students' },
      enrolledStudentsCountBadge: { innerText: '0 Students Enrolled' },
      classStudentsStatusPillsContainer: { innerHTML: '' },
      classStudentsTableContainer: { innerHTML: '' },
      classStudentsSummaryText: { innerHTML: '' },
      classStudentsPaginationContainer: { innerHTML: '', style: {} },
      classStudentsActiveLabSubtitle: { innerHTML: '' },
      classStudentsSubjClassBadge: { innerText: '' },
      selectAllRosterCheckbox: { checked: false },
      rosterBulkActionBar: { style: {} },
      rosterSelectedCountText: { innerText: '' }
    };

    const storage = {
      nigraan_excluded_students: JSON.stringify([ids[9]])
    };

    const simulated10WithDuplicateAndExcluded = [
      ...r4.json.students,
      { ...r4.json.students[0] } // Duplicate student_id + 1 locally excluded student (ids[9])
    ];

    const sandbox = {
      console,
      Date,
      Math,
      Number,
      String,
      Boolean,
      Array,
      Map,
      Set,
      JSON,
      encodeURIComponent,
      localStorage: {
        getItem: (k) => storage[k] || null,
        setItem: (k, v) => { storage[k] = String(v); }
      },
      document: {
        getElementById: (id) => elements[id] || null,
        querySelectorAll: () => []
      },
      currentLabClass: { id: classId, name: className, session: 'Fall' },
      currentLabSubject: { id: 'SUBJ-1', code: 'COC-31', name: 'Data Structures' },
      currentClassStudents: [],
      currentLabSubmissions: [],
      labsList: [],
      activeLabId: null,
      classStudentSearchQuery: '',
      classStudentStatusFilter: 'ALL',
      classStudentsCurrentPage: 1,
      CLASS_STUDENTS_PER_PAGE: 10,
      selectedRosterStudentIds: new Set(),
      escapeHtml: (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
      updateLabsRosterBadges: () => {},
      clearRosterSelection: () => {},
      updateRosterSelectionUI: () => {},
      fetch: async () => ({
        ok: true,
        json: async () => ({
          success: true,
          students: simulated10WithDuplicateAndExcluded,
          submissions: []
        })
      })
    };

    const startHelpers = mainScript.indexOf('let latestClassRosterReqSeq = 0;');
    const renderStart = mainScript.indexOf('function renderClassStudents()');
    const renderEnd = mainScript.indexOf('function scrollToClassStudents()');
    assert(startHelpers > 0 && renderStart > 0 && renderEnd > renderStart, 'Could not locate roster helpers block');

    // Also include refreshClassStudentsCount
    const refreshStart = mainScript.indexOf('async function refreshClassStudentsCount()');
    const refreshEnd = mainScript.indexOf('async function renderClassQuestionBank(');
    assert(refreshStart > 0 && refreshEnd > refreshStart, 'Could not locate refreshClassStudentsCount');

    const slice = [
      'let latestClassRosterReqSeq = 0;',
      'let lastStudentRosterMutationTs = 0;',
      mainScript.slice(mainScript.indexOf('function getLocalExcludedStudentIds()'), mainScript.indexOf('function renderClassStudentsPagination(')),
      'function renderClassStudentsPagination() {}',
      mainScript.slice(renderStart, renderEnd),
      mainScript.slice(refreshStart, refreshEnd)
    ].join('\n');

    vm.runInNewContext(slice, sandbox, { filename: 'roster-counters.js' });

    // Even when backend returns 11 rows (10 unique + 1 duplicate + 1 excluded), ALL THREE UI counters MUST agree on 9!
    await sandbox.loadClassStudents(true);
    assert.strictEqual(elements.classHubStudentsCount.innerText, '9 Students', 'Hub card badge must say 9 Students');
    assert.strictEqual(elements.enrolledStudentsCountBadge.innerText, '9 Students Enrolled', 'Header pill must say 9');
    assert(elements.classStudentsStatusPillsContainer.innerHTML.includes('All (9)'), 'Filter pill must say All (9)');
    assert(elements.classStudentsSummaryText.innerHTML.includes('of <strong>9</strong> candidates'), 'Summary must say of 9 candidates');

    // Simulate background 4-second poll calling refreshClassStudentsCount() AFTER 1.5s
    sandbox.lastStudentRosterMutationTs = 0;
    await sandbox.refreshClassStudentsCount();
    assert.strictEqual(elements.classHubStudentsCount.innerText, '9 Students', 'After refresh poll, hub card badge must STILL say 9 Students (never flip back to 10!)');
    assert.strictEqual(elements.enrolledStudentsCountBadge.innerText, '9 Students Enrolled', 'After refresh poll, header pill must STILL say 9 Students Enrolled');
    assert(elements.classStudentsStatusPillsContainer.innerHTML.includes('All (9)'), 'After refresh poll, filter pill must STILL say All (9)');

    console.log('✓ Frontend UI verified: Tab badge, Header pill, All(N) pill & summary ALWAYS match identically (9 === 9 === 9)');
    console.log('🎉 ALL ROSTER COUNT CONSISTENCY TESTS PASSED!');
  } finally {
    server.close();
    if (backupMain !== null) fs.writeFileSync(DB_PATH, backupMain, 'utf8');
    if (backupFrontend !== null && fs.existsSync(FRONTEND_DB_PATH)) fs.writeFileSync(FRONTEND_DB_PATH, backupFrontend, 'utf8');
  }
})().then(() => {
  process.exit(0);
}).catch(err => {
  console.error('❌ TEST FAILED:', err);
  process.exit(1);
});
