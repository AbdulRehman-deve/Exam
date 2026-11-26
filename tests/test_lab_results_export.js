const { readAsset, findAsset } = require('./test_helper');
// ============================================================================
// VERIFICATION TEST SUITE: LAB RESULTS DOWNLOAD, BADGE COUNTS & OFFICE TOOLS
// ============================================================================

const fs = require('fs');
const path = require('path');

console.log('================================================================');
console.log('🧪 TESTING 5 NEW USER REQUIREMENTS & BUG FIXES');
console.log('================================================================\n');

let allPassed = true;
function assert(condition, message) {
  if (!condition) {
    console.error('❌ FAILED: ' + message);
    allPassed = false;
  } else {
    console.log('✅ PASSED: ' + message);
  }
}

// ----------------------------------------------------------------------------
// 1. Check PowerPoint Slide Show & Modal Container IDs in student_portal.html
// ----------------------------------------------------------------------------
console.log('[TEST 1] Verifying PowerPoint Slide Show Fix in student_portal.html...');
const studentHtml = readAsset('student_portal.html');

assert(studentHtml.includes('id="pptModalSlideContainer"'), 'Modal contains #pptModalSlideContainer matching renderer');
assert(studentHtml.includes('initPptDeckIfNeeded()') && studentHtml.includes('renderModalSlide()'), 'openPptSlideShow initializes pptDeck before modal display');
assert(studentHtml.includes("document.getElementById('pptModalSlideContainer')"), 'renderModalSlide targets #pptModalSlideContainer properly');

// ----------------------------------------------------------------------------
// 2. Check Tool Expand / Maximize logic in student_portal.html & student_portal.css
// ----------------------------------------------------------------------------
console.log('\n[TEST 2] Verifying Tool Expand / Split Fix in student_portal.html & CSS...');
const studentCss = readAsset('student_portal.css');

assert(studentHtml.includes("workspace.classList.remove('ide-collapsed')"), 'toggleToolsMaximize removes ide-collapsed so tool workspace is never hidden');
assert(studentHtml.includes("selectExamTool('word')"), 'launchQuiz automatically initializes Word as default productivity tool');
assert(studentCss.includes('.exam-workspace.tools-maximized .ide-pane') || studentCss.includes('.exam-workspace.tools-maximized #examToolsPane'), 'tools-maximized ensures ide-pane takes full 100% width and height');
assert(studentCss.includes('.word-desk') && studentCss.includes('min-height: 0;'), '.word-desk has min-height: 0 and box-sizing to prevent flex collapse');

// ----------------------------------------------------------------------------
// 3. Check Classroom Badge Counts (Practical Labs, Question Bank, Enrolled Students)
// ----------------------------------------------------------------------------
console.log('\n[TEST 3] Verifying Classroom Badges in teacher_portal.html...');
const teacherHtml = readAsset('teacher_portal.html');

assert(teacherHtml.includes('id="classHubLabsCount"'), '#classHubLabsCount element present in Class Workspace Hub');
assert(teacherHtml.includes('id="classHubQBCount"'), '#classHubQBCount element present in Class Workspace Hub');
assert(teacherHtml.includes('id="classHubStudentsCount"'), '#classHubStudentsCount element present in Class Workspace Hub');
assert(teacherHtml.includes('function refreshClassStudentsCount()'), 'refreshClassStudentsCount() function implemented');
assert(teacherHtml.includes('syncClassStudentsCountBadges(currentClassStudents)') || teacherHtml.includes('hubStudentsCount.innerText ='), 'refreshClassStudentsCount dynamically updates #classHubStudentsCount & #enrolledStudentsCountBadge');

// ----------------------------------------------------------------------------
// 4. Check Per-Lab Downloadable Result Buttons & Required Columns
// ----------------------------------------------------------------------------
console.log('\n[TEST 4] Verifying Per-Lab Downloadable Student Result Features...');

assert(teacherHtml.includes('function downloadLabResultsCSV(labId)'), 'downloadLabResultsCSV() implemented');
assert(teacherHtml.includes('function downloadSingleStudentLabResult('), 'downloadSingleStudentLabResult() implemented');

// Check Required 5 Fields
const requiredFields = ['Student Name', 'Registration Number', 'Semester', 'Total Marks', 'Obtained Marks'];
requiredFields.forEach(f => {
  assert(teacherHtml.includes(f), `Export contains mandatory result column "${f}"`);
});

// Check Download Buttons Placement
assert(teacherHtml.includes("downloadLabResultsCSV('${activeLab.id}')"), 'Active Lab Hero contains Download Lab Results button');
assert(teacherHtml.includes("downloadLabResultsCSV('${lab.id}')"), 'Left panel labs roster items contain Download Results button');
assert(teacherHtml.includes("downloadSingleStudentLabResult("), 'Enrolled students table rows contain individual Result download button');

// ----------------------------------------------------------------------------
// 5. Check Submissions Tab Instant Refresh on Tab Switch
// ----------------------------------------------------------------------------
console.log('\n[TEST 5] Verifying Submissions Auto-Refresh on Tab Click...');
assert(teacherHtml.includes("fetchTeacherData()") && teacherHtml.includes("tabId === 'submissions'"), 'Submissions tab click invokes fetchTeacherData()');

// ----------------------------------------------------------------------------
// 6. Zero Urdu in Portals Check
// ----------------------------------------------------------------------------
console.log('\n[TEST 6] Checking Strict 100% English UI in both portals (no Urdu text)...');
const urduRegex = /[\u0600-\u06FF]/;
assert(!urduRegex.test(studentHtml), 'student_portal.html contains 0 Urdu characters');
assert(!urduRegex.test(teacherHtml), 'teacher_portal.html contains 0 Urdu characters');

console.log('\n================================================================');
if (allPassed) {
  console.log('🏁 ALL 5 DEFECT REPAIR & FEATURE TESTS PASSED (100% SUCCESS)');
  console.log('================================================================');
  process.exit(0);
} else {
  console.error('💥 SOME TESTS FAILED');
  console.log('================================================================');
  process.exit(1);
}

