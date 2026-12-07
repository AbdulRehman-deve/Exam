const fs = require('fs');
const path = require('path');

console.log('================================================================');
console.log('📑 VERIFYING PDF DOSSIER GENERATION INTEGRITY & CANVAS RENDERING');
console.log('================================================================\n');

const teacherHtml = fs.readFileSync(path.join(__dirname, '../frontend/teacher_portal.html'), 'utf8');
const studentHtml = fs.readFileSync(path.join(__dirname, '../frontend/student_portal.html'), 'utf8');

let passed = 0;
let total = 0;

function check(desc, condition) {
  total++;
  if (condition) {
    console.log(`✅ PASSED: ${desc}`);
    passed++;
  } else {
    console.error(`❌ FAILED: ${desc}`);
    process.exitCode = 1;
  }
}

// Teacher Portal PDF Export Checks
console.log('[TEACHER PORTAL PDF EXPORT]');
check('downloadTeacherReviewedSubmissionPDF function is defined', teacherHtml.includes('async function downloadTeacherReviewedSubmissionPDF()'));
check('Teacher PDF wrapper uses top: 0, left: 0 (No offscreen -9999px bug)', 
  teacherHtml.includes("wrapper.style.cssText = 'position: absolute; top: 0; left: 0; width: 720px; min-width: 720px; max-width: 720px; z-index: 999990;"));
check('Teacher PDF captures scroll position and calls window.scrollTo(0, 0)', 
  teacherHtml.includes('window.scrollTo(0, 0);') && teacherHtml.includes('prevScrollY = window.pageYOffset'));
check('Teacher PDF html2canvas explicitly defines scrollX: 0, scrollY: 0, x: 0, y: 0',
  teacherHtml.includes('scrollX: 0,\n              scrollY: 0,\n              x: 0,\n              y: 0,\n              width: 720,\n              windowWidth: 720') ||
  (teacherHtml.includes('scrollX: 0') && teacherHtml.includes('scrollY: 0') && teacherHtml.includes('windowWidth: 720')));
check('Teacher PDF includes candidate name, roll no, email, section, dept fallbacks',
  teacherHtml.includes('cleanName') && teacherHtml.includes('cleanRoll') && teacherHtml.includes('cleanEmail') && teacherHtml.includes('cleanSec') && teacherHtml.includes('cleanDept'));
check('Teacher PDF includes questions breakdown & scoring table',
  teacherHtml.includes('Candidate Question Answers & Individual Scoring Breakdown') && teacherHtml.includes('Question-Wise Scoring Summary'));
check('Teacher PDF includes proctoring violations and screenshots',
  teacherHtml.includes('Proctoring Violations & Forensic Visual Evidence') && teacherHtml.includes('Forensic Screenshot #'));
check('Teacher PDF restores user scroll position in finally block',
  teacherHtml.includes('window.scrollTo(prevScrollX, prevScrollY);'));

// Student Portal PDF Export Checks
console.log('\n[STUDENT PORTAL PDF EXPORT]');
check('downloadCurrentDossierPDF function is defined', studentHtml.includes('async function downloadCurrentDossierPDF('));
check('Student PDF wrapper uses top: 0, left: 0 (No offscreen -9999px bug)',
  studentHtml.includes("wrapper.style.cssText = 'position: absolute; top: 0; left: 0; width: 720px; min-width: 720px; max-width: 720px; z-index: 999990;"));
check('Student PDF captures scroll position and calls window.scrollTo(0, 0)',
  studentHtml.includes('window.scrollTo(0, 0);') && studentHtml.includes('prevScrollY = window.pageYOffset'));
check('Student PDF html2canvas explicitly defines scrollX: 0, scrollY: 0, x: 0, y: 0',
  studentHtml.includes('scrollX: 0') && studentHtml.includes('scrollY: 0') && studentHtml.includes('windowWidth: 720'));
check('Student PDF includes candidate name, roll no, email, section, dept fallbacks',
  studentHtml.includes('cleanName') && studentHtml.includes('cleanRoll') && studentHtml.includes('cleanEmail') && studentHtml.includes('cleanSec') && studentHtml.includes('cleanDepartment'));
check('Student PDF includes questions breakdown & scoring table',
  studentHtml.includes('Candidate Question Answers & Individual Scoring Breakdown') && studentHtml.includes('Question-Wise Scoring Summary'));
check('Student PDF includes proctoring violations and screenshots',
  studentHtml.includes('Proctoring Violations & Forensic Visual Evidence') && studentHtml.includes('Forensic Screenshot #'));
check('Student PDF restores user scroll position in finally block',
  studentHtml.includes('window.scrollTo(prevScrollX, prevScrollY);'));

console.log('\n================================================================');
console.log(`🏁 TEST RESULTS: ${passed} / ${total} PASSED`);
console.log('================================================================');

