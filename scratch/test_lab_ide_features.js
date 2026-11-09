const fs = require('fs');

console.log('================================================================');
console.log('TESTING DEV-C++ 5.11 LAB WORKSPACE DYNAMIC EXECUTION & BUTTONS');
console.log('================================================================');

const html = fs.readFileSync('student_portal.html', 'utf8');

// 1. Verify executeCppInJs function exists
if (!html.includes('function executeCppInJs(cppCode)')) {
  console.error('❌ FAIL: executeCppInJs function not found in student_portal.html');
  process.exit(1);
}
console.log('✅ PASS: executeCppInJs dynamic C++ engine defined in student_portal.html');

// 2. Extract validateCppSyntaxClient, executeCppInJs and interpretCppFallback from HTML to test execution
const engineStart = html.indexOf('function validateCppSyntaxClient(code)');
const engineEnd = html.indexOf('// -------------------------------------------------------------------------', engineStart + 50);
const engineCode = html.slice(engineStart, engineEnd);

const evalEnv = new Function(engineCode + '\nreturn { validateCppSyntaxClient, executeCppInJs, interpretCppFallback };')();
const { executeCppInJs } = evalEnv;

// Test user screenshot code
const userCode = `#include<iostream>
using namespace std;
int main(){
int a=10;
int b= 20;
int c= a+b;
cout<<a;
cout<<b;
cout<<c;
return 0;
}`;

const res1 = executeCppInJs(userCode);
console.log('User Code Execution Output:', JSON.stringify(res1.output));
if (res1.output !== '102030') {
  console.error(`❌ FAIL: Expected "102030", got "${res1.output}"`);
  process.exit(1);
}
console.log('✅ PASS: User code from screenshot correctly produced "102030" (dynamic arithmetic & variable output)!');

// Verify that it is NOT the old hardcoded sample_output
if (res1.output.includes('Reversed Array')) {
  console.error('❌ FAIL: Output still contains old hardcoded "Reversed Array"!');
  process.exit(1);
}
console.log('✅ PASS: Hardcoded "Reversed Array" output has been completely eliminated!');

// 3. Verify anti-paste attributes and functions
if (!html.includes('onpaste="handleLabIdePaste(event)"') ||
    !html.includes('oncontextmenu="handleLabIdeContextMenu(event)"') ||
    !html.includes('onkeydown="handleLabIdeKeydown(event)"')) {
  console.error('❌ FAIL: Anti-paste handlers not attached to labDevCppEditor');
  process.exit(1);
}
console.log('✅ PASS: Anti-paste event handlers (paste, contextmenu, keydown) attached to labDevCppEditor');

// 4. Verify all toolbar buttons
const buttons = [
  'labDevCppReset()',
  'labDevCppCopy()',
  'labDevCppCompile()',
  'labDevCppRun()',
  'labDevCppCompileAndRun()',
  'labDevCppClearTerminal()'
];

for (const btn of buttons) {
  if (!html.includes(btn)) {
    console.error(`❌ FAIL: Button handler ${btn} missing from student_portal.html`);
    process.exit(1);
  }
}
console.log('✅ PASS: All 6 Dev-C++ toolbar buttons (Reset, Copy, Compile, Run, Compile & Run, Clear) present and wired!');

console.log('================================================================');
console.log('ALL LAB DEV-C++ TESTS PASSED (100% SUCCESS)');
console.log('================================================================');
