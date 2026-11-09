// ============================================================================
// VERIFICATION TEST SUITE: OFFICE SCREENSHOTS FIDELITY VERIFICATION
// Word, Excel, PowerPoint, and Visio Desktop Applications Replication
// ============================================================================

const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('================================================================');
console.log('🖼️ TESTING MICROSOFT OFFICE SCREENSHOTS REPLICATION IN EXAM');
console.log('================================================================\n');

const html = fs.readFileSync(path.join(__dirname, 'student_portal.html'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, 'student_portal.css'), 'utf8');

// -----------------------------------------------------------------------------
// [TEST 1] Visio Fidelity: 14 Basic Shapes, Tools, Rulers, Properties, Connectors
// -----------------------------------------------------------------------------
console.log('[TEST 1] Verifying Microsoft Visio (Draw Diagram for MS Visio)...');

// 14 Basic Shapes from Screenshot 1
const expectedShapes = [
  'rectangle', 'ellipse', 'triangle', 'right_triangle', 'pentagon',
  'hexagon', 'heptagon', 'octagon', 'decagon', 'cylinder',
  'parallelogram', 'trapezoid', 'diamond', 'cross'
];

expectedShapes.forEach(shape => {
  assert.ok(html.includes(`visioAddShape('${shape}')`), `Missing Visio basic shape: ${shape}`);
});

// Visio Tools: Pointer, Connector, Rectangle, Text
assert.ok(html.includes('id="btnVisioToolPointer"'), 'Missing Visio Pointer tool');
assert.ok(html.includes('id="btnVisioToolConnector"'), 'Missing Visio Connector tool');
assert.ok(html.includes('id="btnVisioToolRect"'), 'Missing Visio Rectangle tool');
assert.ok(html.includes('id="btnVisioToolText"'), 'Missing Visio Text tool');

// Visio Rulers & Sheet
assert.ok(html.includes('class="visio-ruler-h"'), 'Missing Visio horizontal ruler');
assert.ok(html.includes('class="visio-ruler-v"'), 'Missing Visio vertical ruler');
assert.ok(html.includes('class="visio-page-sheet"'), 'Missing Visio page sheet dashed margin');

// Visio Properties Sidebar
assert.ok(html.includes('id="visioPropertiesSidebar"'), 'Missing Visio Properties sidebar');
assert.ok(html.includes('id="visioPropertiesBody"'), 'Missing Visio Properties body');

// Visio Zoom Controls
assert.ok(html.includes('id="visioZoomSlider"'), 'Missing Visio Zoom slider');
assert.ok(html.includes('id="visioZoomLabel"'), 'Missing Visio Zoom label');

console.log('✅ TEST 1 PASSED: Visio Shapes Catalog, Tools, Rulers, Connectors & Properties Verified!\n');

// -----------------------------------------------------------------------------
// [TEST 2] Word Fidelity: Titlebar, Ribbon, Styles Gallery, Status Bar
// -----------------------------------------------------------------------------
console.log('[TEST 2] Verifying Microsoft Word (Document1 — Word)...');

// Titlebar
assert.ok(html.includes('Document1 — Word'), 'Missing Word Title in window titlebar');
assert.ok(html.includes('wordTabBtn_design'), 'Missing Word Design tab');
assert.ok(html.includes('wordTabBtn_references'), 'Missing Word References tab');
assert.ok(html.includes('wordTabBtn_mailings'), 'Missing Word Mailings tab');
assert.ok(html.includes('wordTabBtn_help'), 'Missing Word Help tab');

// Font group
assert.ok(html.includes('Aptos (Body)'), 'Missing Aptos (Body) default font in Word');
assert.ok(html.includes('wordChangeCase'), 'Missing wordChangeCase function');
assert.ok(html.includes('wordFormatPainter'), 'Missing wordFormatPainter function');

// Paragraph & Styles
assert.ok(html.includes('word-styles-gallery'), 'Missing Word styles gallery');
assert.ok(html.includes('Heading 1'), 'Missing Heading 1 style card');
assert.ok(html.includes('Heading 2'), 'Missing Heading 2 style card');
assert.ok(html.includes('wordMultilevelList'), 'Missing wordMultilevelList function');
assert.ok(html.includes('wordDictate'), 'Missing wordDictate function');
assert.ok(html.includes('wordOpenEditor'), 'Missing wordOpenEditor function');

// Status Bar
assert.ok(html.includes('id="wordWordCount"'), 'Missing wordWordCount');
assert.ok(html.includes('id="wordCharCount"'), 'Missing wordCharCount');
assert.ok(html.includes('English (United States)'), 'Missing English (United States) locale');

console.log('✅ TEST 2 PASSED: Microsoft Word Desktop Interface & Ribbon Elements Verified!\n');

// -----------------------------------------------------------------------------
// [TEST 3] PowerPoint Fidelity: Filmstrip, 16:9 Canvas, Notes Panel, Presenter
// -----------------------------------------------------------------------------
console.log('[TEST 3] Verifying Microsoft PowerPoint (Presentation1 — PowerPoint)...');

assert.ok(html.includes('Presentation1 — PowerPoint'), 'Missing PowerPoint Title in titlebar');
assert.ok(html.includes('id="pptFilmstrip"'), 'Missing pptFilmstrip');
assert.ok(html.includes('id="pptSlideCanvas"'), 'Missing pptSlideCanvas');
assert.ok(html.includes('id="pptNotesInput"'), 'Missing pptNotesInput speaker notes panel');
assert.ok(html.includes('pptDesigner'), 'Missing pptDesigner AI theme generator');
assert.ok(html.includes('openPptSlideShow'), 'Missing openPptSlideShow');

console.log('✅ TEST 3 PASSED: Microsoft PowerPoint Filmstrip, Slides & Notes Verified!\n');

// -----------------------------------------------------------------------------
// [TEST 4] Excel Fidelity: Titlebar, Formula Bar, Grid, Sheet Tabs, Stats
// -----------------------------------------------------------------------------
console.log('[TEST 4] Verifying Microsoft Excel (Book1 — Excel)...');

assert.ok(html.includes('Book1 — Excel'), 'Missing Excel Title in titlebar');
assert.ok(html.includes('Aptos Narrow'), 'Missing Aptos Narrow font in Excel');
assert.ok(html.includes('excel-sheet-tabs-bar'), 'Missing Excel sheet tabs bar');
assert.ok(html.includes('id="excelActiveCellLabel"'), 'Missing excelActiveCellLabel');
assert.ok(html.includes('id="excelFormulaInput"'), 'Missing excelFormulaInput');
assert.ok(html.includes('id="excelStatAverage"'), 'Missing excelStatAverage');
assert.ok(html.includes('id="excelStatCount"'), 'Missing excelStatCount');
assert.ok(html.includes('id="excelStatSum"'), 'Missing excelStatSum');
assert.ok(html.includes('excelMergeAndCenter'), 'Missing excelMergeAndCenter function');
assert.ok(html.includes('excelConditionalFormat'), 'Missing excelConditionalFormat function');

console.log('✅ TEST 4 PASSED: Microsoft Excel Grid, Formula Bar & Functions Verified!\n');

// -----------------------------------------------------------------------------
// [TEST 5] Strict UI Language Check: 0 Urdu Characters in Frontend
// -----------------------------------------------------------------------------
console.log('[TEST 5] Verifying 0 Urdu Characters in portals...');
const urduRegex = /[\u0600-\u06FF]/;
assert.strictEqual(urduRegex.test(html), false, 'student_portal.html must have 0 Urdu characters');
assert.strictEqual(urduRegex.test(css), false, 'student_portal.css must have 0 Urdu characters');
console.log('✅ TEST 5 PASSED: 100% Professional English Interface in Portals!\n');

console.log('================================================================');
console.log('🏁 ALL OFFICE SCREENSHOTS FIDELITY TESTS PASSED (100% SUCCESS)');
console.log('================================================================');

