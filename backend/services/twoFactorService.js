// ============================================================================
// Nigraan — Two-Factor Authentication Service (RFC 6238 TOTP & Backup Codes)
// ============================================================================
const crypto = require('crypto');

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const TOTP_STEP_SECONDS = 30;
const CHALLENGE_TTL_MS = parseInt(process.env.TWO_FA_CHALLENGE_TTL_MS, 10) || 5 * 60 * 1000;
const MAX_CHALLENGE_ATTEMPTS = parseInt(process.env.TWO_FA_MAX_ATTEMPTS, 10) || 5;

// In-memory 2FA challenge store & anti-replay tracker
const activeChallenges = new Map();
const usedTotpSteps = new Map(); // key: `${userId}:${step}` -> expiresAt

function base32Encode(buffer) {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < buffer.length; i += 1) {
    value = (value << 8) | buffer[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function base32Decode(str) {
  const clean = String(str || '').toUpperCase().replace(/=+$/, '').replace(/\s+/g, '');
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (let i = 0; i < clean.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function generateTotpSecret(bytesLength = 20) {
  return base32Encode(crypto.randomBytes(bytesLength));
}

function buildOtpAuthUrl(secret, email, issuer = 'Nigraan') {
  const label = encodeURIComponent(`${issuer}:${String(email || 'user').trim()}`);
  return `otpauth://totp/${label}?secret=${encodeURIComponent(secret)}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=${TOTP_STEP_SECONDS}`;
}

function generateTotpCode(secret, timeMs = Date.now(), offsetSteps = 0) {
  const key = base32Decode(secret);
  const counter = Math.floor(timeMs / 1000 / TOTP_STEP_SECONDS) + offsetSteps;
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter), 0);
  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return {
    code: String(binary % 1000000).padStart(6, '0'),
    step: counter,
  };
}

/**
 * Verifies a 6-digit TOTP code with ±1 window and prevents OTP reuse for the same time step.
 */
function verifyTotpCode(secret, candidateCode, userId = '', { allowReuse = false, timeMs = Date.now() } = {}) {
  const codeStr = String(candidateCode || '').trim();
  if (!/^\d{6}$/.test(codeStr) || !secret) {
    return { valid: false, reason: 'INVALID_FORMAT' };
  }

  for (const offset of [-1, 0, 1]) {
    const { code, step } = generateTotpCode(secret, timeMs, offset);
    if (crypto.timingSafeEqual(Buffer.from(codeStr), Buffer.from(code))) {
      const replayKey = `${userId}:${step}`;
      const now = Date.now();
      if (!allowReuse && userId && usedTotpSteps.has(replayKey) && usedTotpSteps.get(replayKey) > now) {
        return { valid: false, reason: 'OTP_ALREADY_USED' };
      }
      if (!allowReuse && userId) {
        usedTotpSteps.set(replayKey, now + TOTP_STEP_SECONDS * 3 * 1000);
      }
      return { valid: true, step };
    }
  }
  return { valid: false, reason: 'INVALID_CODE' };
}

function hashBackupCode(code) {
  return crypto.createHash('sha256').update(String(code || '').trim().toUpperCase()).digest('hex');
}

function generateBackupCodes(count = 8) {
  const plainCodes = [];
  const hashedCodes = [];
  for (let i = 0; i < count; i += 1) {
    const raw = crypto.randomBytes(4).toString('hex').toUpperCase();
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4)}`;
    plainCodes.push(formatted);
    hashedCodes.push(hashBackupCode(formatted));
  }
  return { plainCodes, hashedCodes };
}

function create2FAChallenge({ userId, email, role, ttlMs = CHALLENGE_TTL_MS }) {
  const token = crypto.randomBytes(24).toString('hex');
  const now = Date.now();
  activeChallenges.set(token, {
    userId: String(userId || ''),
    email: String(email || '').toLowerCase(),
    role: String(role || 'user'),
    attempts: 0,
    used: false,
    expiresAt: now + ttlMs,
    createdAt: now,
  });

  if (activeChallenges.size > 2000) {
    for (const [k, v] of activeChallenges.entries()) {
      if (v.used || now > v.expiresAt) activeChallenges.delete(k);
    }
  }
  return token;
}

function get2FAChallenge(token) {
  if (!token || typeof token !== 'string') return null;
  return activeChallenges.get(token.trim()) || null;
}

function consume2FAChallengeAttempt(token, succeeded = false) {
  const entry = get2FAChallenge(token);
  if (!entry) return { ok: false, error_code: 'INVALID_CHALLENGE', message: 'Invalid or expired 2FA challenge.' };
  if (entry.used) return { ok: false, error_code: 'CHALLENGE_ALREADY_USED', message: 'This 2FA challenge has already been used.' };
  if (Date.now() > entry.expiresAt) {
    activeChallenges.delete(token);
    return { ok: false, error_code: 'CHALLENGE_EXPIRED', message: '2FA challenge has expired. Please log in again.' };
  }
  if (entry.attempts >= MAX_CHALLENGE_ATTEMPTS) {
    return { ok: false, error_code: 'TWO_FA_MAX_ATTEMPTS', message: 'Too many failed 2FA attempts. Please log in again.' };
  }
  if (succeeded) {
    entry.used = true;
    return { ok: true, entry };
  }
  entry.attempts += 1;
  return { ok: false, attemptsRemaining: Math.max(0, MAX_CHALLENGE_ATTEMPTS - entry.attempts), entry };
}

module.exports = {
  TOTP_STEP_SECONDS,
  CHALLENGE_TTL_MS,
  MAX_CHALLENGE_ATTEMPTS,
  generateTotpSecret,
  buildOtpAuthUrl,
  generateTotpCode,
  verifyTotpCode,
  hashBackupCode,
  generateBackupCodes,
  create2FAChallenge,
  get2FAChallenge,
  consume2FAChallengeAttempt,
};
