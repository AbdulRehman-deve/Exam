const fs = require('fs');
const db = JSON.parse(fs.readFileSync('nigraan_database.json', 'utf8'));
console.log('QB length:', (db.question_bank || []).length);
console.log(db.question_bank || []);

