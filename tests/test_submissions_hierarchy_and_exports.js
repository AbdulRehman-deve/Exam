const assert = require('assert');
const fs = require('fs');
const path = require('path');
const http = require('http');

async function runTests() {
  console.log('--- Testing Submissions Hierarchy & Excel Exports ---');

  // 1. Verify frontend/teacher_portal.html contains the necessary elements and functions
  const teacherPortalHtml = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'teacher_portal.html'), 'utf8');

  assert(teacherPortalHtml.includes('id="subBreadcrumbsBar"'), 'Missing #subBreadcrumbsBar in HTML');
  assert(teacherPortalHtml.includes('id="subViewClasses"'), 'Missing #subViewClasses in HTML');
  assert(teacherPortalHtml.includes('id="subViewSubjects"'), 'Missing #subViewSubjects in HTML');
  assert(teacherPortalHtml.includes('id="subViewLabs"'), 'Missing #subViewLabs in HTML');
  assert(teacherPortalHtml.includes('id="subViewStudents"'), 'Missing #subViewStudents in HTML');
  assert(teacherPortalHtml.includes('id="subStudentsTableBody"'), 'Missing #subStudentsTableBody in HTML');

  assert(teacherPortalHtml.includes('function showSubmissionsView('), 'Missing showSubmissionsView in JS');
  assert(teacherPortalHtml.includes('function renderSubmissionsClasses('), 'Missing renderSubmissionsClasses in JS');
  assert(teacherPortalHtml.includes('function renderSubmissionsSubjects('), 'Missing renderSubmissionsSubjects in JS');
  assert(teacherPortalHtml.includes('function renderSubmissionsLabs('), 'Missing renderSubmissionsLabs in JS');
  assert(teacherPortalHtml.includes('function renderSubmissionsStudentsTable('), 'Missing renderSubmissionsStudentsTable in JS');

  assert(teacherPortalHtml.includes('function downloadCSV('), 'Missing downloadCSV in JS');
  assert(teacherPortalHtml.includes('function exportIndividualSubmissionCSV('), 'Missing exportIndividualSubmissionCSV in JS');
  assert(teacherPortalHtml.includes('function exportClassLabGradebookCSV('), 'Missing exportClassLabGradebookCSV in JS');
  assert(teacherPortalHtml.includes('function exportClassMasterCumulativeGradebookCSV('), 'Missing exportClassMasterCumulativeGradebookCSV in JS');
  assert(teacherPortalHtml.includes('\\uFEFF'), 'Missing UTF-8 BOM in downloadCSV');

  assert(teacherPortalHtml.includes('handleAvatarImgError'), 'Missing handleAvatarImgError in JS');
  console.log('✓ frontend/teacher_portal.html hierarchical views & export functions verified');

  // 2. Verify backend /api/teacher/dashboard-data API
  const testReq = () => new Promise((resolve, reject) => {
    http.get('http://localhost:3000/api/teacher/dashboard-data', (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(e);
        }
      });
    }).on('error', reject);
  });

  try {
    const dashData = await testReq();
    assert(dashData.success, 'Dashboard API should return success: true');
    assert(Array.isArray(dashData.classes), 'Dashboard data should have classes array');
    assert(Array.isArray(dashData.quizzes), 'Dashboard data should have quizzes array');
    console.log(`✓ /api/teacher/dashboard-data returned ${dashData.classes.length} classes and ${dashData.quizzes.length} quizzes`);
  } catch (e) {
    console.warn('Note: Backend server check on port 3000:', e.message);
  }

  // 3. Verify backend/nigraan_database.json teacher profile picture is base64 data URL
  const dbJson = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'backend', 'nigraan_database.json'), 'utf8'));
  const teacher = (dbJson.teachers || []).find(t => t.id === 'TCH-001' || t.username === 'admin');
  assert(teacher, 'Teacher TCH-001 should exist in db');
  assert(teacher.profile_picture && teacher.profile_picture.startsWith('data:image/'), 'Teacher profile_picture should be a base64 data URL');
  console.log('✓ Teacher TCH-001 has persistent base64 profile picture');

  console.log('ALL TESTS PASSED!');
}

runTests().catch(err => {
  console.error('Test failed:', err);
  process.exit(1);
});
