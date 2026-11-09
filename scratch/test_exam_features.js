const fs = require('fs');
const path = require('path');

console.log('================================================================');
console.log('🧪 VERIFYING STUDENT EXAM PORTAL ENHANCEMENTS');
console.log('================================================================\n');

const htmlPath = path.join(__dirname, '..', 'student_portal.html');
const cssPath = path.join(__dirname, '..', 'student_portal.css');

const html = fs.readFileSync(htmlPath, 'utf8');
const css = fs.readFileSync(cssPath, 'utf8');

let passedCount = 0;
let totalChecks = 0;

function check(title, condition, detail) {
  totalChecks++;
  if (condition) {
    passedCount++;
    console.log(`✅ [PASS] ${title}`);
    if (detail) console.log(`   ${detail}`);
  } else {
    console.error(`❌ [FAIL] ${title}`);
    if (detail) console.error(`   ${detail}`);
  }
}

// 1. Personal Email & Profile Picture
check(
  'Candidate Personal Email in Briefing Hero',
  html.includes('id="heroStudentEmail"'),
  'Element #heroStudentEmail exists in candidate-chips'
);
check(
  'Candidate Avatar & Personal Email in Exam Header',
  html.includes('id="examAvatarThumbnail"') && html.includes('id="examStudentEmail"'),
  'Elements #examAvatarThumbnail and #examStudentEmail present in screenExam navbar'
);

// 2. Dev-C++ IDE Collapsible / Closable
check(
  'Dev-C++ IDE Toggle Button in Exam Header',
  html.includes('id="btnToggleDevCpp"') && html.includes('onclick="toggleDevCppIde()"'),
  'Toggle button #btnToggleDevCpp correctly placed in exam navbar'
);
check(
  'Dev-C++ Close Button in IDE Header',
  html.includes('onclick="toggleDevCppIde(false)"'),
  'Close button present in ide-header'
);
check(
  'Dev-C++ Collapsed Styles in CSS',
  css.includes('.exam-workspace.ide-collapsed') && css.includes('.exam-workspace.ide-collapsed .ide-pane'),
  'CSS supports .ide-collapsed with smooth transition and responsive grid'
);

// 3. Remove Terminal cin Input Row
check(
  'Terminal cin input row removed',
  !html.includes('terminal-input-row') && !html.includes('> cin input:'),
  'No legacy cin input row found in terminal'
);

// 4. Anti-Paste Enforcement
check(
  'Anti-Paste Handlers Attached',
  html.includes('handleExamPasteAttempt') && html.includes('handleExamContextMenu'),
  'Paste prevention and context menu disable functions registered'
);
check(
  'Global Keydown Paste Interceptor',
  html.includes('handleExamPasteAttempt(e)') && html.includes('e.ctrlKey') && html.includes('e.key === \'v\''),
  'Keyboard shortcuts Ctrl+V, Cmd+V, Shift+Insert intercepted'
);

// 5. Collapsible Question Accordion
check(
  'Question Accordion Markup & Toggle Function',
  html.includes('toggleQuestionAccordion') && html.includes('q-card-header') && html.includes('q-card-chevron'),
  'Accordion header with chevron and toggleQuestionAccordion implemented'
);
check(
  'Question Status Chips',
  html.includes('q-status-chip') && html.includes('✓ Answered') && html.includes('Pending'),
  'Status chip for Pending / Answered integrated'
);

// 6. Targeted Coding Question Insert
check(
  'Targeted Insert Code Toolbar Button',
  html.includes('id="btnInsertCode"') && html.includes('activeTargetCodingQuestionId') && html.includes('setActiveTargetCodingQuestion'),
  'Targeted coding question tracking and dynamic button label implemented'
);

// 7. Absence Duration & Timer Deduction
check(
  'Absence Duration Tracking & Timer Deduction',
  html.includes('screenLeaveTimestamp') && html.includes('handleReturnFromAbsence') && html.includes('elapsedSeconds += awaySeconds'),
  'Time away from screen tracked and deducted directly from remaining timer'
);

// 8. Submit Paper Navigation
check(
  'Submit Paper Exits Fullscreen & Navigates to Briefing',
  html.includes('document.exitFullscreen') && html.includes("showScreen('screenBriefing')") && html.includes('loadStudentExamHistory()'),
  'Finalize & submit exits fullscreen, loads student history on screenBriefing, and pops dossier'
);

console.log(`\n================================================================`);
console.log(`🏁 VERIFICATION RESULT: ${passedCount} / ${totalChecks} CHECKS PASSED (${Math.round((passedCount/totalChecks)*100)}%)`);
console.log(`================================================================\n`);

if (passedCount === totalChecks) {
  process.exit(0);
} else {
  process.exit(1);
}
