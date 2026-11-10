const { readAsset, findAsset } = require('./test_helper');
const http = require('http');
const assert = require('assert');
const fs = require('fs');

function request(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request({
      hostname: 'localhost',
      port: 3000,
      path: path,
      method: method,
      headers: {
        'Content-Type': 'application/json',
        ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {})
      }
    }, res => {
      let raw = '';
      res.on('data', chunk => raw += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(raw) });
        } catch (e) {
          resolve({ status: res.statusCode, raw });
        }
      });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

async function runTests() {
  console.log('🧪 Starting Academic Topics & Folder Counts Verification Tests...');

  // 1. Fetch Question Bank for CS-401 / BSAI-5B
  const cs401Res = await request('GET', '/api/question-bank?course_code=CS-401&class_section=BSAI-5B');
  assert.strictEqual(cs401Res.status, 200);
  assert.strictEqual(cs401Res.body.success, true);

  const cs401Questions = cs401Res.body.questions || [];
  const cs401Topics = cs401Res.body.topics || [];
  console.log(`✓ CS-401 has ${cs401Questions.length} questions across ${cs401Topics.length} distinct topics:`, cs401Topics);
  // Compute topic breakdown dynamically based on actual database contents
  const topicCounts = {};
  cs401Questions.forEach(q => {
    const t = q.topic || 'General Topics';
    topicCounts[t] = (topicCounts[t] || 0) + 1;
  });
  console.log('✓ CS-401 Folder Counts:', topicCounts);
  assert.strictEqual(cs401Topics.length, Object.keys(topicCounts).length, 'Folder count must match distinct topics');

  // 2. Test teacher_portal.html logic for Academic Topics dropdown for CS-401
  const tp = readAsset('teacher_portal.html');

  // Verify functions exist
  assert.ok(tp.includes('function updateImportModalTopicFilter(selectedCourse = null)'), 'updateImportModalTopicFilter must exist');
  assert.ok(tp.includes('function onImportCourseFilterChange()'), 'onImportCourseFilterChange must exist');
  assert.ok(tp.includes('onchange="onImportCourseFilterChange()"'), 'qbImportFilterCourse must trigger onImportCourseFilterChange');
  assert.ok(tp.includes('All Academic Topics (${classQbData.length} Questions • ${distinctFolderCount} Folders)'), 'classQbFilterTopic must show question and folder counts');

  // Simulate updateImportModalTopicFilter logic for CS-401
  const allQuestions = (await request('GET', '/api/question-bank?limit=all')).body.questions;
  const cUpper = 'CS-401';
  const matched = allQuestions.filter(q => {
    const qCourse = (q.course_code || '').toUpperCase().trim();
    return qCourse === cUpper || qCourse.includes(cUpper);
  });
  assert.strictEqual(matched.length, cs401Questions.length, 'Matched questions for CS-401 must match DB count');

  const simTopicCounts = {};
  matched.forEach(q => {
    const t = (q.topic || 'General Topics').trim();
    simTopicCounts[t] = (simTopicCounts[t] || 0) + 1;
  });

  const folderCount = Object.keys(simTopicCounts).length;
  assert.strictEqual(folderCount, cs401Topics.length, 'Folder count for CS-401 must match distinct topic count');
  console.log(`✓ Verified CS-401 dynamic topic options: ${matched.length} Questions across ${folderCount} Folders`);

  // Simulate when Course is changed to 'all'
  const matchedAll = allQuestions;
  const simAllCounts = {};
  matchedAll.forEach(q => {
    const t = (q.topic || 'General Topics').trim();
    simAllCounts[t] = (simAllCounts[t] || 0) + 1;
  });
  console.log(`✓ Verified All Courses dynamic topic options: ${matchedAll.length} Questions across ${Object.keys(simAllCounts).length} Folders`);
  assert.ok(matchedAll.length >= 1);
  assert.ok(Object.keys(simAllCounts).length >= 1);

  console.log('\n🎉 ALL ACADEMIC TOPICS & FOLDER COUNTS TESTS PASSED SUCCESSFULLY! 🚀');
}

runTests().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});

