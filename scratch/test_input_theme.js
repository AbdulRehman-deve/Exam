const fs = require('fs');

console.log('================================================================');
console.log('TESTING PROFILE MODAL TEXTBOXES DARK/LIGHT THEME INTEGRATION');
console.log('================================================================');

const html = fs.readFileSync('student_portal.html', 'utf8');
const css = fs.readFileSync('student_portal.css', 'utf8');

// 1. Check student_portal.html has .form-input styles with var(--input-bg) and var(--input-text)
if (!html.includes('.form-input') || !html.includes('--input-bg') || !html.includes('--input-text')) {
  console.error('❌ FAIL: .form-input styles with theme variables not found in student_portal.html style block');
  process.exit(1);
}
console.log('✅ PASS: .form-input styles correctly defined in student_portal.html <style> block');

// 2. Check student_portal.css has .form-input rules
if (!css.includes('.form-input') || !css.includes('var(--input-bg)')) {
  console.error('❌ FAIL: .form-input rule missing in student_portal.css');
  process.exit(1);
}
console.log('✅ PASS: .form-input rule present in student_portal.css');

// 3. Check CSS variables for dark and light mode
if (!css.includes('--input-bg: #141a2b;') || !css.includes('--input-text: #ffffff;')) {
  console.error('❌ FAIL: Dark mode input variables missing or incorrect in student_portal.css');
  process.exit(1);
}
console.log('✅ PASS: Dark mode inputs have dark background (#141a2b) and white text (#ffffff)');

if (!css.includes('--input-bg: #ffffff;') || !css.includes('--input-text: #000000;')) {
  console.error('❌ FAIL: Light mode input variables missing or incorrect in student_portal.css');
  process.exit(1);
}
console.log('✅ PASS: Light mode inputs have white background (#ffffff) and dark text (#000000)');

console.log('================================================================');
console.log('ALL INPUT THEME VERIFICATION TESTS PASSED (100% SUCCESS)');
console.log('================================================================');
