// Test clone height in a headless browser or DOM
const fs = require('fs');

console.log('Testing why html2pdf produced blank 1-page PDF:');
console.log('1. printContainer had position: absolute;');
console.log('2. html2pdf clones the element into this.prop.container (which has height: auto)');
console.log('3. In CSS, an element whose only child has position: absolute has height: 0px');
console.log('4. html2canvas renders a 0px height canvas -> jsPDF gets an empty canvas -> produces 1 blank white page!');
