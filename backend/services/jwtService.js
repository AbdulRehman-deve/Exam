// ============================================================================
// Nigraan — JWT Authentication Service (HS256 via jsonwebtoken)
// ============================================================================
const jwt = require('jsonwebtoken');

const DEFAULT_JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1h';

function getJwtSecret() {
  return process.env.JWT_SECRET || process.env.OTP_SECRET || 'nigraan-dev-jwt-secret-change-in-prod';
}

/**
 * Signs an HS256 JWT containing standard claims (sub, name, email, role, iat, exp).
 * Never includes passwords or sensitive secrets in the payload.
 */
function signAuthJwt(user, options = {}) {
  if (!user || typeof user !== 'object') {
    throw new Error('User object is required to sign JWT');
  }
  const sub = String(user._id || user.id || user.teacher_id || user.student_id || user.email || '').trim();
  const payload = {
    sub,
    name: String(user.full_name || user.name || 'User').trim(),
    email: String(user.email || '').trim().toLowerCase(),
    role: String(user.role || 'user').trim(),
  };

  return jwt.sign(payload, getJwtSecret(), {
    algorithm: 'HS256',
    expiresIn: options.expiresIn || DEFAULT_JWT_EXPIRES_IN,
  });
}

/**
 * Verifies an HS256 JWT signature and expiration.
 * Throws JsonWebTokenError or TokenExpiredError on invalid/tampered/expired tokens.
 */
function verifyAuthJwt(token) {
  return jwt.verify(token, getJwtSecret(), {
    algorithms: ['HS256'],
  });
}

/**
 * Decodes JWT payload without verifying signature (for inspection/debugging only).
 */
function decodeAuthJwt(token) {
  return jwt.decode(token, { complete: true });
}

module.exports = {
  getJwtSecret,
  signAuthJwt,
  verifyAuthJwt,
  decodeAuthJwt,
};
