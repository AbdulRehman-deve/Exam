const fs = require('fs');
const html = fs.readFileSync('teacher_portal.html', 'utf8');

const lines = html.split('\n');
lines.forEach((l, i) => {
  if (l.includes('grid-template-columns')) {
    console.log(`Line ${i+1}: ${l.trim()}`);
  }
});

