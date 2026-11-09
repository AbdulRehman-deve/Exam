const fs = require('fs');

const raw = fs.readFileSync('nigraan_database.json', 'utf8');
console.log('Total file size:', (raw.length / 1024 / 1024).toFixed(2), 'MB');

const data = JSON.parse(raw);
for (const [key, val] of Object.entries(data)) {
  const jsonStr = JSON.stringify(val);
  const count = Array.isArray(val) ? val.length : Object.keys(val || {}).length;
  console.log(`- ${key.padEnd(25)}: ${String(count).padStart(5)} items | ${(jsonStr.length / 1024).toFixed(1)} KB`);
}

// Find base64 images
const matches = raw.match(/data:image\/[^;]+;base64,[^"]+/g) || [];
const totalImgBytes = matches.reduce((sum, m) => sum + m.length, 0);
console.log('\nBase64 embedded images:', matches.length);
console.log('Total embedded image size:', (totalImgBytes / 1024 / 1024).toFixed(2), 'MB');

