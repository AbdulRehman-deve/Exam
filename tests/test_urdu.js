const { readAsset } = require('./test_helper');

const tp = readAsset('teacher_portal.html');
const sp = readAsset('student_portal.html');
const combined = tp + sp;

console.log('Includes سوالات:', combined.includes('سوالات'));
console.log('Includes بینک:', combined.includes('بینک'));
console.log('Includes کلاسز:', combined.includes('کلاسز'));
console.log('Includes \\u06:', combined.includes('\\u06'));
console.log('Includes &#:', combined.includes('&#15'));
