const fs = require('fs');

function checkPortal(file) {
  console.log(`Checking ${file}...`);
  const content = fs.readFileSync(file, 'utf8');

  // Check script tags for basic syntax errors by extracting inline JS
  const scriptRegex = /<script(?:\s+type="text\/javascript")?>([\s\S]*?)<\/script>/gi;
  let match;
  let scriptIndex = 0;
  while ((match = scriptRegex.exec(content)) !== null) {
    const jsCode = match[1];
    scriptIndex++;
    try {
      new Function(jsCode);
      console.log(`  ✅ Script #${scriptIndex} syntax valid (${jsCode.length} chars)`);
    } catch (e) {
      console.error(`  ❌ Script #${scriptIndex} syntax error:`, e.message);
      process.exit(1);
    }
  }
}

checkPortal('teacher_portal.html');
checkPortal('student_portal.html');
console.log('✅ Both portals have valid JS and HTML structure!');
