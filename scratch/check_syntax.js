const fs = require('fs');
const html = fs.readFileSync('student_portal.html', 'utf8');
const scriptMatches = html.matchAll(/<script[\s\S]*?>([\s\S]*?)<\/script>/gi);
let idx = 0;
let errors = 0;
for (const match of scriptMatches) {
  idx++;
  if (!match[1].trim()) continue;
  try {
    new Function(match[1]);
    console.log(`Script block ${idx}: VALID JS SYNTAX`);
  } catch (err) {
    console.error(`Script block ${idx} syntax error:`, err.message);
    errors++;
  }
}
if (errors === 0) {
  console.log('ALL SCRIPT BLOCKS VALID!');
} else {
  process.exit(1);
}

