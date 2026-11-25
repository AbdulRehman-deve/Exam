const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

console.log('================================================================');
console.log('🧪 TESTING STUDENT PORTAL SUBJECT-WISE EXAM & LAB HISTORY');
console.log('================================================================');

const PORT = 3098;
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
  console.log(`✓ Test server listening on port ${PORT}`);

  try {
    const uid = Date.now();
    const studentId = `FA25-BCS-${String(uid).slice(-5)}`;
    const studentEmail = `hist_subj_${uid}@university.edu.pk`;
    const section = 'BSCS-3A';

    // 1. Register test student in BSCS-3A
    const regRes = await request('POST', '/api/student/register', {
      student_id: studentId,
      full_name: 'Subject History Student',
      email: studentEmail,
      department: 'Computer Science',
      section
    });
    assert.strictEqual(regRes.status, 200);
    assert.strictEqual(regRes.json.success, true);

    // 2. Create two subjects in BSCS-3A (Data Structures & Object-Oriented Programming) + unrelated BSAI-5B subject
    const subjDsRes = await request('POST', '/api/lab-subjects/save', {
      code: 'COC-31',
      name: 'Data Structures (DS)',
      department: 'Computer Science',
      icon: '🌳',
      class_name: section
    });
    assert.strictEqual(subjDsRes.status, 200);

    const subjOopRes = await request('POST', '/api/lab-subjects/save', {
      code: 'CS-201',
      name: 'Object-Oriented Programming (OOP)',
      department: 'Computer Science',
      icon: '🧱',
      class_name: section
    });
    assert.strictEqual(subjOopRes.status, 200);

    const subjOtherRes = await request('POST', '/api/lab-subjects/save', {
      code: 'AI-505',
      name: 'Other Section Neural Nets',
      department: 'Artificial Intelligence',
      icon: '🧠',
      class_name: 'BSAI-9Z'
    });
    assert.strictEqual(subjOtherRes.status, 200);

    // 3. Create 2 DS Quizzes ("COC-31 (BSCS-3A)"), 1 OOP Quiz ("CS-201"), and 1 DS Practical Lab
    const dsQuiz1Id = `QUIZ-DS1-${uid}`;
    const dsQuiz2Id = `QUIZ-DS2-${uid}`;
    const oopQuiz1Id = `QUIZ-OOP1-${uid}`;
    const dsLab1Id = `LAB-DS1-${uid}`;

    const q1Res = await request('POST', '/api/quiz/save', {
      id: dsQuiz1Id,
      title: 'DS Quiz 1 - Arrays & Linked Lists',
      course_code: 'COC-31 (BSCS-3A)',
      class_section: section,
      teacher_name: 'Dr. Raza',
      duration_minutes: 30,
      questions: [{ id: 'q1', text: 'Define stack', marks: 10 }]
    });
    assert.strictEqual(q1Res.status, 200);

    const q2Res = await request('POST', '/api/quiz/save', {
      id: dsQuiz2Id,
      title: 'DS Quiz 2 - Trees & Graphs',
      course_code: 'COC-31 (BSCS-3A)',
      class_section: section,
      teacher_name: 'Dr. Raza',
      duration_minutes: 30,
      questions: [{ id: 'q2', text: 'Define BST', marks: 15 }]
    });
    assert.strictEqual(q2Res.status, 200);

    const q3Res = await request('POST', '/api/quiz/save', {
      id: oopQuiz1Id,
      title: 'OOP Quiz 1 - Inheritance & Polymorphism',
      course_code: 'CS-201',
      class_section: section,
      teacher_name: 'Prof. Sana',
      duration_minutes: 30,
      questions: [{ id: 'q3', text: 'Explain virtual functions', marks: 20 }]
    });
    assert.strictEqual(q3Res.status, 200);

    const labSaveRes = await request('POST', '/api/labs/save', {
      id: dsLab1Id,
      subject_id: subjDsRes.json.subject ? subjDsRes.json.subject.id : undefined,
      course_code: 'COC-31',
      class_section: section,
      lab_number: 'Lab 1',
      title: 'DS Lab 1: Doubly Linked List',
      teacher_name: 'Dr. Raza',
      total_marks: 10,
      questions: [{ id: 'lq1', statement: 'Implement insertHead()', marks: 10 }]
    });
    assert.strictEqual(labSaveRes.status, 200);

    // 4. Submit all assessments for the test student
    const sub1 = await request('POST', '/api/exam/submit', {
      student_id: studentId,
      student_email: studentEmail,
      student_name: 'Subject History Student',
      class_section: section,
      quiz_id: dsQuiz1Id,
      elapsed_seconds: 120,
      duration_seconds: 1800,
      answers: { q1: 'LIFO structure' }
    });
    assert.strictEqual(sub1.status, 200);

    const sub2 = await request('POST', '/api/exam/submit', {
      student_id: studentId,
      student_email: studentEmail,
      student_name: 'Subject History Student',
      class_section: section,
      quiz_id: dsQuiz2Id,
      elapsed_seconds: 150,
      duration_seconds: 1800,
      answers: { q2: 'Binary Search Tree' }
    });
    assert.strictEqual(sub2.status, 200);

    const sub3 = await request('POST', '/api/exam/submit', {
      student_id: studentId,
      student_email: studentEmail,
      student_name: 'Subject History Student',
      class_section: section,
      quiz_id: oopQuiz1Id,
      elapsed_seconds: 140,
      duration_seconds: 1800,
      answers: { q3: 'Dynamic dispatch' }
    });
    assert.strictEqual(sub3.status, 200);

    const labSub = await request('POST', '/api/labs/submit', {
      lab_id: dsLab1Id,
      student_id: studentId,
      student_email: studentEmail,
      student_name: 'Subject History Student',
      class_section: section,
      questions_progress: { lq1: { code: 'int main(){}', saved: true } }
    });
    assert.strictEqual(labSub.status, 200);

    // 5. Query /api/student/history and assert clean per-subject separation & normalization
    const histRes = await request('GET', `/api/student/history?student_id=${encodeURIComponent(studentId)}&email=${encodeURIComponent(studentEmail)}`);
    assert.strictEqual(histRes.status, 200);
    assert.strictEqual(histRes.json.success, true);

    const summaries = histRes.json.subject_summaries;
    assert(Array.isArray(summaries), 'subject_summaries must be an array');

    const dsSummary = summaries.find(s => s.code === 'COC-31');
    const oopSummary = summaries.find(s => s.code === 'CS-201');
    const leakedSummary = summaries.find(s => s.code === 'AI-505');

    assert(dsSummary, 'DS (COC-31) summary must exist with normalized base course code');
    assert(oopSummary, 'OOP (CS-201) summary must exist');
    assert.strictEqual(leakedSummary, undefined, 'Unrelated BSAI-9Z subject AI-505 must NOT leak into BSCS-3A student history');

    assert.strictEqual(dsSummary.name, 'Data Structures (DS)');
    assert.strictEqual(dsSummary.student_quizzes_completed, 2, 'DS must report exactly 2 quizzes completed');
    assert.strictEqual(dsSummary.student_labs_completed, 1, 'DS must report exactly 1 lab completed');
    assert.strictEqual(dsSummary.quizzes.length, 2, 'DS summary must list both DS quizzes');
    assert.strictEqual(dsSummary.labs.length, 1, 'DS summary must list the DS lab');

    assert.strictEqual(oopSummary.name, 'Object-Oriented Programming (OOP)');
    assert.strictEqual(oopSummary.student_quizzes_completed, 1, 'OOP must report exactly 1 quiz completed');
    assert.strictEqual(oopSummary.student_labs_completed, 0, 'OOP must report 0 labs completed');
    assert.strictEqual(oopSummary.quizzes.length, 1, 'OOP summary must list only the OOP quiz');

    console.log('✓ Backend API verified: COC-31 (2 quizzes, 1 lab) & CS-201 (1 quiz, 0 labs) cleanly separated!');

    // 6. Verify frontend student_portal.html logic inside lightweight DOM sandbox
    const html = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'student_portal.html'), 'utf8');
    assert(html.includes('id="studentHistoryGroupedContainer"'), 'Missing #studentHistoryGroupedContainer');
    assert(html.includes('id="historyActiveSubjectBanner"'), 'Missing #historyActiveSubjectBanner');
    assert(html.includes('id="btnHistAllSubjectsTop"'), 'Missing #btnHistAllSubjectsTop');

    const scriptBlocks = html.match(/<script>([\s\S]*?)<\/script>/g) || [];
    const mainScript = scriptBlocks.map(b => b.replace(/^<script>|<\/script>$/g, '')).join('\n');

    // Extract functions from mainScript around student history safely
    const elements = {};
    const makeEl = (id) => ({
      id,
      innerHTML: '',
      innerText: '',
      value: '',
      style: {},
      classList: {
        classes: new Set(),
        toggle(c, force) {
          if (force === undefined) {
            if (this.classes.has(c)) this.classes.delete(c); else this.classes.add(c);
          } else if (force) {
            this.classes.add(c);
          } else {
            this.classes.delete(c);
          }
        },
        contains(c) { return this.classes.has(c); }
      },
      scrollIntoView() {}
    });

    [
      'historySubjectsGrid',
      'studentHistorySubjectCountBadge',
      'btnHistAllSubjectsTop',
      'gateSubjectCardsRow',
      'historySubjectChips',
      'studentHistoryContainer',
      'studentHistoryTableBody',
      'studentHistoryGroupedContainer',
      'historyActiveSubjectBanner',
      'studentHistoryEmptyState',
      'historyEmptyTitle',
      'historyEmptyDesc',
      'historyRecordsAnchor',
      'btnHistType_all',
      'btnHistType_quiz',
      'btnHistType_lab',
      'historyBadgeCount',
      'statHistoryTotal',
      'statHistoryQuizzes',
      'statHistoryLabs',
      'statHistoryAvg',
      'statHistoryIntegrity'
    ].forEach(id => { elements[id] = makeEl(id); });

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
      isNaN,
      encodeURIComponent,
      studentSession: { student_id: studentId, email: studentEmail },
      studentHistoryRecords: histRes.json.history,
      currentQuiz: null,
      escapeHtml: (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
      document: {
        getElementById: (id) => elements[id] || null
      },
      switchBriefingTab: () => {}
    };

    const startIdx = mainScript.indexOf('let studentSubjectSummaries = [];');
    const endIdx = mainScript.indexOf('let currentViewedSubmission = null;');
    assert(startIdx > 0 && endIdx > startIdx, 'Could not locate history JS block in student_portal.html');
    const historyJsSlice = mainScript.slice(startIdx, endIdx);

    vm.runInNewContext(historyJsSlice, sandbox, { filename: 'history-block.js' });

    // Initialize in "All Subjects" mode
    vm.runInNewContext(`
      studentSubjectSummaries = ${JSON.stringify(histRes.json.subject_summaries)};
      renderHistoryStats(${JSON.stringify(histRes.json.stats)}, studentHistoryRecords);
      renderHistorySubjectCards(studentSubjectSummaries);
      renderHistorySubjectFilterChips(studentSubjectSummaries);
      filterAndRenderHistoryRecords();
    `, sandbox);

    // Check All Subjects mode displays subject-wise grouped containers with both subjects separately
    assert.strictEqual(elements.studentHistoryGroupedContainer.style.display, 'flex', 'All Subjects mode must show grouped subject container');
    assert.strictEqual(elements.studentHistoryContainer.style.display, 'none', 'All Subjects mode must hide flat single table');
    assert(elements.studentHistoryGroupedContainer.innerHTML.includes('Data Structures (DS)'), 'Grouped view missing DS section');
    assert(elements.studentHistoryGroupedContainer.innerHTML.includes('Object-Oriented Programming (OOP)'), 'Grouped view missing OOP section');
    assert(elements.studentHistoryGroupedContainer.innerHTML.includes('DS Quiz 1 - Arrays &amp; Linked Lists'), 'Grouped DS missing Quiz 1');
    assert(elements.studentHistoryGroupedContainer.innerHTML.includes('OOP Quiz 1 - Inheritance &amp; Polymorphism'), 'Grouped OOP missing OOP Quiz 1');
    assert(elements.historySubjectsGrid.innerHTML.includes('All Subjects (Subject-Wise View)'), 'Grid missing All Subjects top overview card');

    // Click DS ("COC-31") -> single-subject table & DS banner
    vm.runInNewContext(`setHistorySubjectFilter('COC-31', true);`, sandbox);
    assert.strictEqual(elements.studentHistoryGroupedContainer.style.display, 'none', 'Single subject mode must hide grouped container');
    assert.strictEqual(elements.studentHistoryContainer.style.display, 'block', 'Single subject mode must show dedicated table');
    assert(elements.historyActiveSubjectBanner.innerHTML.includes('2 Quizzes Given'), 'DS banner must show 2 Quizzes Given');
    assert(elements.historyActiveSubjectBanner.innerHTML.includes('1 Lab Evaluation'), 'DS banner must show 1 Lab Evaluation');
    assert(elements.studentHistoryTableBody.innerHTML.includes('DS Quiz 1'), 'DS table missing DS Quiz 1');
    assert(elements.studentHistoryTableBody.innerHTML.includes('DS Quiz 2'), 'DS table missing DS Quiz 2');
    assert(!elements.studentHistoryTableBody.innerHTML.includes('OOP Quiz 1'), 'DS table must NOT contain OOP quiz');

    // Click All Subjects again -> returns cleanly to subject-wise grouped view
    vm.runInNewContext(`setHistorySubjectFilter('all', true);`, sandbox);
    assert.strictEqual(elements.studentHistoryGroupedContainer.style.display, 'flex');
    assert.strictEqual(elements.studentHistoryContainer.style.display, 'none');

    // 7. Cleanup API assets so live MongoDB sync never retains test fixtures
    await request('POST', '/api/quiz/delete', { id: dsQuiz1Id }).catch(() => {});
    await request('POST', '/api/quiz/delete', { id: dsQuiz2Id }).catch(() => {});
    await request('POST', '/api/quiz/delete', { id: oopQuiz1Id }).catch(() => {});
    await request('POST', '/api/labs/delete', { id: dsLab1Id }).catch(() => {});

    console.log('✓ Frontend verified: Subject-wise grouped view + single-subject drilldown work cleanly!');
    console.log('🎉 ALL STUDENT SUBJECT HISTORY TESTS PASSED!');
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
