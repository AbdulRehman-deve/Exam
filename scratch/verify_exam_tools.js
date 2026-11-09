const fs = require('fs');
const assert = require('assert');

const html = fs.readFileSync('student_portal.html', 'utf8');

console.log('🧪 Testing Student Portal Exam Productivity Tools Integration...');

// 1. Dropdown & Navbar Elements
assert.ok(html.includes('id="btnExamTools"'), 'btnExamTools must exist');
assert.ok(html.includes('id="examToolsDropdown"'), 'examToolsDropdown must exist');
assert.ok(html.includes('id="tabTool_ide"'), 'tabTool_ide must exist');
assert.ok(html.includes('id="tabTool_word"'), 'tabTool_word must exist');
assert.ok(html.includes('id="tabTool_excel"'), 'tabTool_excel must exist');
assert.ok(html.includes('id="tabTool_powerpoint"'), 'tabTool_powerpoint must exist');
assert.ok(html.includes('id="tabTool_visio"'), 'tabTool_visio must exist');

// 2. Tool Views
assert.ok(html.includes('id="toolView_ide"'), 'toolView_ide must exist');
assert.ok(html.includes('id="toolView_word"'), 'toolView_word must exist');
assert.ok(html.includes('id="toolView_excel"'), 'toolView_excel must exist');
assert.ok(html.includes('id="toolView_powerpoint"'), 'toolView_powerpoint must exist');
assert.ok(html.includes('id="toolView_visio"'), 'toolView_visio must exist');

// 3. JavaScript Functions
const requiredFunctions = [
  'toggleExamToolsDropdown',
  'selectExamTool',
  'toggleToolsPane',
  'toggleToolsMaximize',
  // Word
  'formatWordText',
  'formatWordBlock',
  'insertWordTable',
  'updateWordStats',
  'saveWordDocument',
  'copyWordContent',
  'insertWordIntoAnswer',
  // Excel
  'renderExcelGrid',
  'applyExcelFormula',
  'excelApplyFormulaTemplate',
  'recalculateExcelGrid',
  'excelAddRow',
  'excelAddCol',
  'excelDeleteRow',
  'excelDeleteCol',
  'excelToggleBold',
  'excelToggleItalic',
  'excelFormat',
  'saveExcelData',
  'exportExcelCSV',
  'insertExcelTableIntoAnswer',
  // PowerPoint
  'pptRenderDeck',
  'pptNewSlide',
  'pptDuplicateSlide',
  'pptDeleteSlide',
  'pptChangeLayout',
  'pptChangeTheme',
  'pptAddBullet',
  'openPptSlideShow',
  'closePptSlideShow',
  'savePptSlides',
  'insertPptIntoAnswer',
  // Visio
  'renderVisioCanvas',
  'visioAddShape',
  'visioAddArrow',
  'visioDeleteSelected',
  'visioClearCanvas',
  'saveVisioDiagram',
  'exportVisioImage',
  'insertVisioDiagramIntoAnswer'
];

for (const fn of requiredFunctions) {
  assert.ok(html.includes(`function ${fn}`), `Function ${fn} must be defined in student_portal.html`);
  console.log(`✓ Verified function: ${fn}`);
}

console.log('\n🎉 ALL 5 EXAM PRODUCTIVITY TOOLS VERIFIED SUCCESSFULLY!');

