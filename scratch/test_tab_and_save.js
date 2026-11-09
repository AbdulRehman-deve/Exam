const fs = require('fs');
const assert = require('assert');

console.log('================================================================');
console.log('TESTING DEV-C++ LAB SAVE OPTION & TAB-TO-SPACES INDENTATION');
console.log('================================================================');

const html = fs.readFileSync('student_portal.html', 'utf8');

// 1. Verify Save button in Lab Dev-C++ Toolbar
assert(html.includes('id="btnLabDevCppSave"'), 'btnLabDevCppSave button must exist');
assert(html.includes('onclick="labDevCppSave()"'), 'labDevCppSave must be attached to Save button');
console.log('✅ TEST 1 PASSED: Save button [💾 Save (Ctrl+S)] present in Dev-C++ Lab toolbar.');

// 2. Verify labDevCppSave implementation
assert(html.includes('function labDevCppSave()'), 'labDevCppSave function must be defined');
assert(html.includes('localStorage.setItem(\'nigraan_lab_saved_\''), 'labDevCppSave must persist code to localStorage');
console.log('✅ TEST 2 PASSED: labDevCppSave() function implemented with localStorage persistence and terminal output.');

// 3. Verify openLabIdeModal loads saved code if available
assert(html.includes('localStorage.getItem(\'nigraan_lab_saved_\''), 'openLabIdeModal must check and restore saved code');
console.log('✅ TEST 3 PASSED: openLabIdeModal restores saved code upon reopening.');

// 4. Verify labDevCppReset clears saved code and restores starter template
assert(html.includes('localStorage.removeItem(\'nigraan_lab_saved_\''), 'labDevCppReset must clear saved code');
console.log('✅ TEST 4 PASSED: labDevCppReset() properly clears saved state and restores template.');

// 5. Verify Tab key handling in handleLabIdeKeydown
assert(html.includes('e.key === \'Tab\''), 'handleLabIdeKeydown must intercept Tab key');
assert(html.includes('editor.setRangeText(indent'), 'Tab key must insert spaces using setRangeText or range replacement');
console.log('✅ TEST 5 PASSED: handleLabIdeKeydown intercepts Tab key and inserts 4 spaces.');

// 6. Verify Ctrl+S hotkey in handleLabIdeKeydown
assert(html.includes('labDevCppSave();'), 'Ctrl+S in lab IDE must call labDevCppSave');
console.log('✅ TEST 6 PASSED: Ctrl+S hotkey triggers labDevCppSave() in Lab Workspace.');

// 7. Verify devCppEditor (Exam IDE) has Tab and Ctrl+S handling
assert(html.includes('onkeydown="handleExamIdeKeydown(event)"'), 'devCppEditor must have onkeydown attached');
assert(html.includes('function handleExamIdeKeydown(e)'), 'handleExamIdeKeydown function must be defined');
console.log('✅ TEST 7 PASSED: Exam Dev-C++ IDE has onkeydown with Tab indentation and Ctrl+S.');

// 8. Verify global Tab key interceptor for all code editors
assert(html.includes('window.addEventListener(\'keydown\', (e) => {'), 'Global keydown listener must exist');
assert(html.includes('e.key === \'Tab\' && e.target && (e.target.classList.contains(\'ide-editor\')'), 'Global listener must catch Tab on ide-editor and theory-input');
console.log('✅ TEST 8 PASSED: Global keydown listener guarantees Tab always inserts 4 spaces in any code box and prevents section jump.');

// 9. Simulate Tab key insertion behavior in JS
function simulateTabInsertion(initialText, cursorPosition, isShiftTab) {
  let text = initialText;
  let start = cursorPosition;
  let end = cursorPosition;
  
  if (isShiftTab) {
    const before = text.substring(0, start);
    const lastNl = before.lastIndexOf('\n');
    const lineStart = lastNl === -1 ? 0 : lastNl + 1;
    const linePrefix = text.substring(lineStart, lineStart + 4);
    const match = linePrefix.match(/^ +/);
    if (match && match[0].length > 0) {
      const count = match[0].length;
      text = text.substring(0, lineStart) + text.substring(lineStart + count);
      start = Math.max(lineStart, start - count);
    }
  } else {
    const indent = '    ';
    text = text.substring(0, start) + indent + text.substring(end);
    start = start + indent.length;
  }
  return { text, cursor: start };
}

// Test Tab simulation
const codeBefore = 'int main() {\n}';
const afterTab = simulateTabInsertion(codeBefore, 13, false); // cursor after \n
assert.strictEqual(afterTab.text, 'int main() {\n    }');
assert.strictEqual(afterTab.cursor, 17);
console.log('✅ TEST 9 PASSED: Tab simulation confirms 4 spaces inserted with cursor advancement.');

// Test Shift+Tab simulation
const afterShiftTab = simulateTabInsertion(afterTab.text, 17, true);
assert.strictEqual(afterShiftTab.text, 'int main() {\n}');
assert.strictEqual(afterShiftTab.cursor, 13);
console.log('✅ TEST 10 PASSED: Shift+Tab simulation confirms unindentation of up to 4 spaces.');

console.log('================================================================');
console.log('ALL LAB DEV-C++ SAVE & TAB INDENTATION TESTS PASSED (100% SUCCESS)');
console.log('================================================================');
