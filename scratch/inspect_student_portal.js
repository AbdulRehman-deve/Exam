const fs = require('fs');
const html = fs.readFileSync('student_portal.html', 'utf8');

console.log('Student portal size:', html.length);
const classMatches = html.match(/class="([^"]+)"/g) || [];
const allClasses = new Set();
classMatches.forEach(c => {
  const inner = c.replace(/class="/, '').replace(/"/, '');
  inner.split(/\s+/).forEach(cls => allClasses.add(cls));
});

const iconClasses = [...allClasses].filter(c => c.toLowerCase().includes('icon') || c.toLowerCase().includes('badge') || c.toLowerCase().includes('avatar') || c.toLowerCase().includes('pill'));
console.log('Student portal icon/badge classes:', iconClasses);

