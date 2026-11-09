const fs = require('fs');

const tpCss = fs.readFileSync('teacher_portal.css', 'utf8');
const respCss = fs.readFileSync('scratch/responsive_rules.css', 'utf8');

if (!tpCss.includes('FLUID RESPONSIVE SYSTEM & GRAPHIC DESIGN ENHANCEMENTS')) {
  fs.writeFileSync('teacher_portal.css', tpCss + '\n\n' + respCss, 'utf8');
  console.log('Appended responsive rules to teacher_portal.css successfully.');
} else {
  console.log('Already appended to teacher_portal.css.');
}

const spCss = fs.readFileSync('student_portal.css', 'utf8');
const srespCss = fs.readFileSync('scratch/student_responsive_rules.css', 'utf8');

if (!spCss.includes('STUDENT PORTAL FLUID RESPONSIVE SYSTEM')) {
  fs.writeFileSync('student_portal.css', spCss + '\n\n' + srespCss, 'utf8');
  console.log('Appended responsive rules to student_portal.css successfully.');
} else {
  console.log('Already appended to student_portal.css.');
}

