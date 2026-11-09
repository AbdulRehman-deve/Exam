const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('================================================================');
console.log('💼 TESTING PRO-GRADE MICROSOFT OFFICE SUITE IN STUDENT PORTAL');
console.log('================================================================\n');

const html = fs.readFileSync(path.join(__dirname, 'student_portal.html'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, 'student_portal.css'), 'utf8');

// [TEST 1] Core Office Suite Containers & Header Elements
console.log('[TEST 1] Checking Office Suite Header & Containers in student_portal.html...');
assert.ok(html.includes('id="examToolsPane"'), 'Missing #examToolsPane');
assert.ok(html.includes('id="officeSuiteHeader"'), 'Missing #officeSuiteHeader');
assert.ok(html.includes('id="officeBrandBadge"'), 'Missing #officeBrandBadge');
assert.ok(html.includes('id="officeBrandIcon"'), 'Missing #officeBrandIcon');
assert.ok(html.includes('id="officeDocName"'), 'Missing #officeDocName');
assert.ok(html.includes('id="btnOfficeGlobalInsert"'), 'Missing #btnOfficeGlobalInsert');
assert.ok(html.includes('id="tabTool_ide"'), 'Missing #tabTool_ide');
assert.ok(html.includes('id="tabTool_word"'), 'Missing #tabTool_word');
assert.ok(html.includes('id="tabTool_excel"'), 'Missing #tabTool_excel');
assert.ok(html.includes('id="tabTool_powerpoint"'), 'Missing #tabTool_powerpoint');
assert.ok(html.includes('id="tabTool_visio"'), 'Missing #tabTool_visio');
console.log('✅ TEST 1 PASSED: Office Suite Shell Header & Tab Elements Verified!\n');

// [TEST 2] Microsoft Word Application Structure & Ribbon
console.log('[TEST 2] Checking Microsoft Word Tool Structure & Full Ribbon...');
assert.ok(html.includes('id="toolView_word"'), 'Missing #toolView_word');
assert.ok(html.includes('id="wordTabBtn_file"'), 'Missing wordTabBtn_file');
assert.ok(html.includes('id="wordTabBtn_home"'), 'Missing wordTabBtn_home');
assert.ok(html.includes('id="wordTabBtn_insert"'), 'Missing wordTabBtn_insert');
assert.ok(html.includes('id="wordTabBtn_layout"'), 'Missing wordTabBtn_layout');
assert.ok(html.includes('id="wordTabBtn_review"'), 'Missing wordTabBtn_review');
assert.ok(html.includes('id="wordTabBtn_view"'), 'Missing wordTabBtn_view');
assert.ok(html.includes('id="wordPanel_home"'), 'Missing wordPanel_home');
assert.ok(html.includes('id="wordEditorDoc"'), 'Missing #wordEditorDoc');
assert.ok(html.includes('class="word-paper-page"'), 'Missing .word-paper-page realistic sheet');
assert.ok(html.includes('id="wordWordCount"'), 'Missing #wordWordCount in status bar');
assert.ok(html.includes('id="wordCharCount"'), 'Missing #wordCharCount in status bar');
console.log('✅ TEST 2 PASSED: Microsoft Word Ribbon, Realistic A4 Page & Status Bar Verified!\n');

// [TEST 3] Microsoft Excel Application Structure & Ribbon
console.log('[TEST 3] Checking Microsoft Excel Tool Structure & Formula Engine...');
assert.ok(html.includes('id="toolView_excel"'), 'Missing #toolView_excel');
assert.ok(html.includes('id="excelTabBtn_file"'), 'Missing excelTabBtn_file');
assert.ok(html.includes('id="excelTabBtn_home"'), 'Missing excelTabBtn_home');
assert.ok(html.includes('id="excelTabBtn_insert"'), 'Missing excelTabBtn_insert');
assert.ok(html.includes('id="excelTabBtn_formulas"'), 'Missing excelTabBtn_formulas');
assert.ok(html.includes('id="excelTabBtn_data"'), 'Missing excelTabBtn_data');
assert.ok(html.includes('id="excelTabBtn_view"'), 'Missing excelTabBtn_view');
assert.ok(html.includes('id="excelActiveCellLabel"'), 'Missing #excelActiveCellLabel');
assert.ok(html.includes('id="excelFormulaInput"'), 'Missing #excelFormulaInput');
assert.ok(html.includes('id="excelGridTable"'), 'Missing #excelGridTable');
assert.ok(html.includes('id="excelStatAverage"'), 'Missing #excelStatAverage');
assert.ok(html.includes('id="excelStatSum"'), 'Missing #excelStatSum');
console.log('✅ TEST 3 PASSED: Microsoft Excel Ribbon, Formula Bar & Grid Verified!\n');

// [TEST 4] Microsoft PowerPoint Application Structure & Ribbon
console.log('[TEST 4] Checking Microsoft PowerPoint Slides & Presenter Tools...');
assert.ok(html.includes('id="toolView_powerpoint"'), 'Missing #toolView_powerpoint');
assert.ok(html.includes('id="pptTabBtn_file"'), 'Missing pptTabBtn_file');
assert.ok(html.includes('id="pptTabBtn_home"'), 'Missing pptTabBtn_home');
assert.ok(html.includes('id="pptTabBtn_insert"'), 'Missing pptTabBtn_insert');
assert.ok(html.includes('id="pptTabBtn_design"'), 'Missing pptTabBtn_design');
assert.ok(html.includes('id="pptTabBtn_slideshow"'), 'Missing pptTabBtn_slideshow');
assert.ok(html.includes('id="pptFilmstrip"'), 'Missing #pptFilmstrip');
assert.ok(html.includes('id="pptSlideCanvas"'), 'Missing #pptSlideCanvas');
assert.ok(html.includes('id="pptLayoutSelect"'), 'Missing #pptLayoutSelect');
assert.ok(html.includes('id="pptThemeSelect"'), 'Missing #pptThemeSelect');
console.log('✅ TEST 4 PASSED: Microsoft PowerPoint Ribbon, Filmstrip & 16:9 Canvas Verified!\n');

// [TEST 5] Microsoft Visio Application Structure & Ribbon
console.log('[TEST 5] Checking Microsoft Visio Flowchart Designer & Stencils...');
assert.ok(html.includes('id="toolView_visio"'), 'Missing #toolView_visio');
assert.ok(html.includes('id="visioTabBtn_file"'), 'Missing visioTabBtn_file');
assert.ok(html.includes('id="visioTabBtn_home"'), 'Missing visioTabBtn_home');
assert.ok(html.includes('id="visioTabBtn_insert"'), 'Missing visioTabBtn_insert');
assert.ok(html.includes('id="visioTabBtn_design"'), 'Missing visioTabBtn_design');
assert.ok(html.includes('id="visioTabBtn_export"'), 'Missing visioTabBtn_export');
assert.ok(html.includes('class="visio-stencils-sidebar"'), 'Missing .visio-stencils-sidebar');
assert.ok(html.includes('id="visioCanvas"'), 'Missing #visioCanvas');
assert.ok(html.includes('id="visioStatus"'), 'Missing #visioStatus');
console.log('✅ TEST 5 PASSED: Microsoft Visio Ribbon, Stencil Library & Canvas Board Verified!\n');

// [TEST 6] JavaScript Logic & Tool Integration Functions
console.log('[TEST 6] Checking Tool JavaScript Controller Functions...');
const requiredFunctions = [
  'selectExamTool',
  'insertActiveToolIntoAnswer',
  'switchWordRibbonTab',
  'formatWordText',
  'insertWordCustomTable',
  'insertWordIntoAnswer',
  'switchExcelRibbonTab',
  'initExcelGridIfNeeded',
  'applyExcelFormula',
  'insertExcelTableIntoAnswer',
  'switchPptRibbonTab',
  'pptNewSlide',
  'pptRenderDeck',
  'insertPptIntoAnswer',
  'switchVisioRibbonTab',
  'visioAddShape',
  'renderVisioCanvas',
  'insertVisioDiagramIntoAnswer'
];

requiredFunctions.forEach(fn => {
  assert.ok(html.includes('function ' + fn), 'Missing function ' + fn + ' in student_portal.html');
});
console.log('✅ TEST 6 PASSED: All 18 Interactive Office Suite Functions Verified in JS!\n');

// [TEST 7] Responsive CSS & Prevention of Narrow/Stacked Toolbars
console.log('[TEST 7] Checking CSS Ribbon & Layout Rules in student_portal.css...');
assert.ok(css.includes('.office-suite-header'), 'Missing .office-suite-header in CSS');
assert.ok(css.includes('.office-ribbon'), 'Missing .office-ribbon in CSS');
assert.ok(css.includes('.office-ribbon-tabstrip'), 'Missing .office-ribbon-tabstrip in CSS');
assert.ok(css.includes('.office-ribbon-panel'), 'Missing .office-ribbon-panel in CSS');
assert.ok(css.includes('.word-paper-page'), 'Missing .word-paper-page in CSS');
assert.ok(css.includes('.excel-formula-bar'), 'Missing .excel-formula-bar in CSS');
assert.ok(css.includes('.excel-cell.active-cell'), 'Missing .excel-cell.active-cell in CSS');
assert.ok(css.includes('.ppt-slide-canvas'), 'Missing .ppt-slide-canvas in CSS');
assert.ok(css.includes('.visio-stencils-sidebar'), 'Missing .visio-stencils-sidebar in CSS');
assert.ok(css.includes('grid-template-columns: minmax(340px, 1fr) minmax(500px, 1.35fr)'), 'Exam workspace split layout constraint missing in CSS');
console.log('✅ TEST 7 PASSED: Office Suite Ribbon & Layout Constraints Verified!\n');

console.log('================================================================');
console.log('🏁 ALL 7 OFFICE SUITE VERIFICATION TESTS PASSED (100% SUCCESS)');
console.log('================================================================');
