const fs = require('fs');
const path = require('path');

function findAsset(filename) {
  const candidates = [
    path.join(__dirname, '..', 'frontend', filename),
    path.join(__dirname, 'frontend', filename),
    path.join(process.cwd(), 'frontend', filename),
    path.join(process.cwd(), filename),
    path.join(__dirname, filename),
    path.join(__dirname, '..', filename)
  ];
  const found = candidates.find(p => fs.existsSync(p));
  return found || path.join(process.cwd(), 'frontend', filename);
}

function readAsset(filename) {
  return fs.readFileSync(findAsset(filename), 'utf8');
}

module.exports = {
  findAsset,
  readAsset
};

