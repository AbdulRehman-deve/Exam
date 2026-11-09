const fs = require('fs');

const teacherHtml = fs.readFileSync('teacher_portal.html', 'utf8');

// Find all modal overlays / popups
const modalOverlays = teacherHtml.match(/class="[^"]*modal[^"]*"/gi) || [];
console.log('Modal class matches:', [...new Set(modalOverlays)]);

const modalIds = [...teacherHtml.matchAll(/id="([^"]*modal[^"]*)"/gi)].map(m => m[1]);
console.log('Modal IDs:', [...new Set(modalIds)]);

// Find all inline style max-widths or fixed widths in modals
const modalBlocks = [...teacherHtml.matchAll(/<div[^>]*id="([^"]*modal[^"]*)"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/gi)];
modalBlocks.forEach(m => {
  console.log('Modal block ID:', m[1]);
});

