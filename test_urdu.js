const fs = require('fs');

const tp = fs.readFileSync('teacher_portal.html', 'utf8');
console.log('Includes سوالات:', tp.includes('سوالات'));
console.log('Includes بینک:', tp.includes('بینک'));
console.log('Includes کلاسز:', tp.includes('کلاسز'));
console.log('Includes \\u06:', tp.includes('\\u06'));
console.log('Includes &#:', tp.includes('&#15'));
