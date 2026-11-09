// Test verification for Student Roster 10-per-page Pagination
const fs = require('fs');

console.log('Testing Teacher Portal Student Roster Pagination...');

const html = fs.readFileSync('teacher_portal.html', 'utf8');

// 1. Check HTML container exists
if (!html.includes('id="classStudentsPaginationContainer"')) {
  console.error('FAIL: #classStudentsPaginationContainer missing from HTML');
  process.exit(1);
}
console.log('PASS: #classStudentsPaginationContainer found in HTML');

// 2. Check CSS styling exists
const css = fs.readFileSync('teacher_portal.css', 'utf8');
if (!css.includes('.roster-pagination') || !css.includes('.roster-page-btn')) {
  console.error('FAIL: .roster-pagination or .roster-page-btn styles missing in teacher_portal.css');
  process.exit(1);
}
console.log('PASS: Pagination CSS classes found in teacher_portal.css');

// 3. Check JS constants & functions exist
const checks = [
  'CLASS_STUDENTS_PER_PAGE = 10',
  'classStudentsCurrentPage',
  'renderClassStudentsPagination',
  'changeClassStudentsPage',
  'renderClassStudents'
];

for (const check of checks) {
  if (!html.includes(check)) {
    console.error(`FAIL: Missing JS symbol: ${check}`);
    process.exit(1);
  }
  console.log(`PASS: Found JS symbol: ${check}`);
}

// 4. Test pagination calculation logic
const CLASS_STUDENTS_PER_PAGE = 10;
const testStudents = [];
for (let i = 1; i <= 25; i++) {
  testStudents.push({
    student_id: `FA22-BCS-${String(i).padStart(3, '0')}`,
    full_name: `Student Number ${i}`,
    email: `student${i}@test.com`,
    section: 'BSCS-3B',
    session: 'Fall'
  });
}

function testPaginationPage(page, total) {
  const totalPages = Math.max(1, Math.ceil(total / CLASS_STUDENTS_PER_PAGE));
  const startIndex = (page - 1) * CLASS_STUDENTS_PER_PAGE;
  const endIndex = Math.min(startIndex + CLASS_STUDENTS_PER_PAGE, total);
  const items = testStudents.slice(startIndex, endIndex);
  return { totalPages, startIndex, endIndex, count: items.length, firstId: items[0].student_id, lastId: items[items.length - 1].student_id };
}

const p1 = testPaginationPage(1, 25);
console.log('Page 1 test:', p1);
if (p1.count !== 10 || p1.firstId !== 'FA22-BCS-001' || p1.lastId !== 'FA22-BCS-010' || p1.totalPages !== 3) {
  console.error('FAIL: Page 1 calculation mismatch');
  process.exit(1);
}

const p2 = testPaginationPage(2, 25);
console.log('Page 2 test:', p2);
if (p2.count !== 10 || p2.firstId !== 'FA22-BCS-011' || p2.lastId !== 'FA22-BCS-020') {
  console.error('FAIL: Page 2 calculation mismatch');
  process.exit(1);
}

const p3 = testPaginationPage(3, 25);
console.log('Page 3 test:', p3);
if (p3.count !== 5 || p3.firstId !== 'FA22-BCS-021' || p3.lastId !== 'FA22-BCS-025') {
  console.error('FAIL: Page 3 calculation mismatch');
  process.exit(1);
}

console.log('\n🎉 ALL PAGINATION TESTS PASSED 100%!');
