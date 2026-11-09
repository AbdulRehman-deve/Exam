const fs = require('fs');

const teacherHtml = fs.readFileSync('teacher_portal.html', 'utf8');
const teacherCss = fs.readFileSync('teacher_portal.css', 'utf8');

console.log('--- Teacher Portal HTML Size:', teacherHtml.length);
console.log('--- Teacher Portal CSS Size:', teacherCss.length);

// Check icons, emojis, badges, buttons, modals, cards
const classMatches = teacherHtml.match(/class="([^"]+)"/g) || [];
const allClasses = new Set();
classMatches.forEach(c => {
  const inner = c.replace(/class="/, '').replace(/"/, '');
  inner.split(/\s+/).forEach(cls => allClasses.add(cls));
});

console.log('Total unique classes in teacher_portal.html:', allClasses.size);
const iconClasses = [...allClasses].filter(c => c.toLowerCase().includes('icon') || c.toLowerCase().includes('badge') || c.toLowerCase().includes('avatar') || c.toLowerCase().includes('pill'));
console.log('Icon/Badge/Pill classes:', iconClasses);

// Check modals
const modalMatches = teacherHtml.match(/id="modal[^"]*"/g) || [];
console.log('Modals found:', modalMatches);

// Check grids & containers
const gridClasses = [...allClasses].filter(c => c.toLowerCase().includes('grid') || c.toLowerCase().includes('container') || c.toLowerCase().includes('wrap') || c.toLowerCase().includes('card'));
console.log('Grid & container classes:', gridClasses);

