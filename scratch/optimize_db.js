// ============================================================================
// Database Memory Normalization & Optimization Script
// ============================================================================
const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, '..', 'nigraan_database.json');
const UPLOADS_DIR = path.join(__dirname, '..', 'uploads', 'avatars');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const rawBefore = fs.readFileSync(DB_PATH, 'utf8');
const bytesBefore = rawBefore.length;
console.log(`Original Database Size: ${(bytesBefore / 1024 / 1024).toFixed(2)} MB (${bytesBefore.toLocaleString()} bytes)`);

const data = JSON.parse(rawBefore);

// 1. Normalize & Extract Base64 Avatars to External Assets
let extractedAvatars = 0;
if (Array.isArray(data.students)) {
  data.students.forEach(student => {
    if (student.avatar && typeof student.avatar === 'string' && student.avatar.startsWith('data:image/')) {
      const match = student.avatar.match(/^data:image\/([a-zA-Z0-9]+);base64,(.+)$/);
      if (match) {
        const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
        const base64Data = match[2];
        const fileName = `${student.student_id || 'avatar_' + Date.now()}.${ext}`;
        const filePath = path.join(UPLOADS_DIR, fileName);

        fs.writeFileSync(filePath, Buffer.from(base64Data, 'base64'));
        student.avatar = `/uploads/avatars/${fileName}`;
        extractedAvatars++;
      }
    }
  });
}
console.log(`Normalized and extracted ${extractedAvatars} base64 avatar(s) to /uploads/avatars/`);

// 2. Normalize and Purge Expired OTPs
let purgedOTPs = 0;
if (data.otps && typeof data.otps === 'object') {
  const now = Date.now();
  for (const [key, val] of Object.entries(data.otps)) {
    if (!val || !val.expires_at || new Date(val.expires_at).getTime() < now) {
      delete data.otps[key];
      purgedOTPs++;
    }
  }
}
console.log(`Purged ${purgedOTPs} expired OTP record(s)`);

// 3. Compact & Save Normalized Database
const compactedJSON = JSON.stringify(data, null, 2);
fs.writeFileSync(DB_PATH, compactedJSON, 'utf8');

const bytesAfter = compactedJSON.length;
const savedBytes = bytesBefore - bytesAfter;
const savedPct = ((savedBytes / bytesBefore) * 100).toFixed(1);

console.log(`Optimized Database Size: ${(bytesAfter / 1024 / 1024).toFixed(2)} MB (${bytesAfter.toLocaleString()} bytes)`);
console.log(`🚀 Memory & Storage Saved: ${(savedBytes / 1024 / 1024).toFixed(2)} MB (${savedPct}% reduction)`);

