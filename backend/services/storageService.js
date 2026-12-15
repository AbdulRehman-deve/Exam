// ============================================================================
// Nigraan — Structured Backend Storage Service
// Handles organized persistent file storage for Students & Teachers
// ============================================================================
const fs = require('fs');
const path = require('path');

// Root uploads directory (inside backend)
const ROOT_UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
const PROFILES_DIR = path.join(ROOT_UPLOAD_DIR, 'profiles');
const STUDENT_PROFILES_DIR = path.join(PROFILES_DIR, 'students');
const TEACHER_PROFILES_DIR = path.join(PROFILES_DIR, 'teachers');
const DOCUMENTS_DIR = path.join(ROOT_UPLOAD_DIR, 'documents');

// Ensure all organized storage directories exist
function ensureDirectories() {
  try {
    [ROOT_UPLOAD_DIR, PROFILES_DIR, STUDENT_PROFILES_DIR, TEACHER_PROFILES_DIR, DOCUMENTS_DIR].forEach(dir => {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    });
  } catch (e) {
    // Graceful on read-only serverless filesystems
  }
}
ensureDirectories();

// Sanitize user identifiers for safe filenames (e.g. "FA22-BCS-001" -> "FA22-BCS-001")
function sanitizeFilename(identifier) {
  if (!identifier) return `user_${Date.now()}`;
  return String(identifier)
    .trim()
    .replace(/\.\./g, '_')
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .replace(/__+/g, '_');
}

// Map MIME types to safe raster image extensions (SVG excluded to prevent Stored XSS)
const MIME_EXT_MAP = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif'
};

/**
 * Save profile picture directly to backend filesystem
 * @param {Object} options
 * @param {'student'|'teacher'} options.userType
 * @param {string} options.userId - Roll number (e.g. FA22-BCS-001) or username (e.g. admin)
 * @param {string|Buffer} options.dataOrBuffer - Base64 data URL string or Buffer
 * @param {string} [options.mimeType] - Optional mime type if buffer
 * @returns {Promise<{ relativeUrl: string, absolutePath: string, filename: string }>}
 */
async function saveProfilePicture({ userType, userId, dataOrBuffer, mimeType }) {
  ensureDirectories();
  if (!userId) throw new Error('User identifier (Roll number or username) is required.');

  const isStudent = (userType || '').toLowerCase() === 'student';
  const targetDir = isStudent ? STUDENT_PROFILES_DIR : TEACHER_PROFILES_DIR;
  const cleanId = sanitizeFilename(userId);

  let buffer;
  let ext = '.jpg';

  if (typeof dataOrBuffer === 'string' && dataOrBuffer.startsWith('data:image/')) {
    const matches = dataOrBuffer.match(/^data:image\/([a-zA-Z0-9\+\-\.]+);base64,(.+)$/);
    if (!matches) {
      throw new Error('Invalid image base64 format.');
    }
    const detectedMime = `image/${matches[1]}`;
    ext = MIME_EXT_MAP[detectedMime] || (matches[1] === 'jpeg' ? '.jpg' : `.${matches[1]}`);
    buffer = Buffer.from(matches[2], 'base64');
  } else if (Buffer.isBuffer(dataOrBuffer)) {
    buffer = dataOrBuffer;
    if (mimeType && MIME_EXT_MAP[mimeType]) {
      ext = MIME_EXT_MAP[mimeType];
    }
  } else {
    throw new Error('Unsupported image payload.');
  }

  // Remove any previous profile pictures with different extensions for this user
  try {
    const existingFiles = fs.readdirSync(targetDir);
    existingFiles.forEach(file => {
      const parsed = path.parse(file);
      if (parsed.name.toLowerCase() === cleanId.toLowerCase()) {
        try {
          fs.unlinkSync(path.join(targetDir, file));
        } catch (e) { }
      }
    });
  } catch (e) { }

  const filename = `${cleanId}${ext}`;
  const absolutePath = path.join(targetDir, filename);
  try {
    fs.writeFileSync(absolutePath, buffer);
  } catch (err) {
    if (err.code === 'EROFS' || (err.message && err.message.includes('read-only'))) {
      const fallbackUrl = typeof dataOrBuffer === 'string'
        ? dataOrBuffer
        : `data:${mimeType || (ext === '.png' ? 'image/png' : 'image/jpeg')};base64,${buffer.toString('base64')}`;
      return {
        relativeUrl: fallbackUrl,
        absolutePath: '',
        filename,
        userType: isStudent ? 'student' : 'teacher',
        userId: cleanId
      };
    }
    throw err;
  }

  const relativeFolder = isStudent ? 'students' : 'teachers';
  const relativeUrl = `/uploads/profiles/${relativeFolder}/${filename}`;

  return {
    relativeUrl,
    absolutePath,
    filename,
    userType: isStudent ? 'student' : 'teacher',
    userId: cleanId
  };
}

/**
 * Remove a user's profile picture from backend storage
 * @param {'student'|'teacher'} userType
 * @param {string} userId
 */
async function removeProfilePicture({ userType, userId }) {
  if (!userId) return false;
  ensureDirectories();
  const isStudent = (userType || '').toLowerCase() === 'student';
  const targetDir = isStudent ? STUDENT_PROFILES_DIR : TEACHER_PROFILES_DIR;
  const cleanId = sanitizeFilename(userId);

  let removed = false;
  try {
    const files = fs.readdirSync(targetDir);
    files.forEach(file => {
      const parsed = path.parse(file);
      if (parsed.name.toLowerCase() === cleanId.toLowerCase()) {
        try {
          fs.unlinkSync(path.join(targetDir, file));
          removed = true;
        } catch (e) { }
      }
    });
  } catch (e) { }
  return removed;
}

/**
 * Check if user profile picture exists on disk
 * @param {'student'|'teacher'} userType
 * @param {string} userId
 * @returns {string|null} Relative URL or null
 */
function getProfilePictureUrl({ userType, userId }) {
  if (!userId) return null;
  const isStudent = (userType || '').toLowerCase() === 'student';
  const targetDir = isStudent ? STUDENT_PROFILES_DIR : TEACHER_PROFILES_DIR;
  const cleanId = sanitizeFilename(userId);

  try {
    const files = fs.readdirSync(targetDir);
    for (const file of files) {
      const parsed = path.parse(file);
      if (parsed.name.toLowerCase() === cleanId.toLowerCase()) {
        const relativeFolder = isStudent ? 'students' : 'teachers';
        return `/uploads/profiles/${relativeFolder}/${file}`;
      }
    }
  } catch (e) { }
  return null;
}

module.exports = {
  saveProfilePicture,
  removeProfilePicture,
  getProfilePictureUrl,
  sanitizeFilename,
  ROOT_UPLOAD_DIR,
  STUDENT_PROFILES_DIR,
  TEACHER_PROFILES_DIR,
  DOCUMENTS_DIR
};

