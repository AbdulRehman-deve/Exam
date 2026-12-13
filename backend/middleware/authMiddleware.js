// ============================================================================
// Nigraan — Express JWT Authentication Middleware
// ============================================================================
const { verifyAuthJwt } = require('../services/jwtService');

function sendUnauthorized(res, errorCode, message) {
  const payload = JSON.stringify({
    success: false,
    error_code: errorCode,
    message,
  });
  res.writeHead(401, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    'WWW-Authenticate': 'Bearer realm="Nigraan"',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS, PUT, DELETE',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  });
  return res.end(payload);
}

/**
 * Express-compatible middleware that validates `Authorization: Bearer <token>`.
 * Attaches verified JWT claims to `req.user` and returns HTTP 401 on failure.
 */
function authenticateJWT(req, res, next) {
  const authHeader = String((req.headers && (req.headers.authorization || req.headers.Authorization)) || '').trim();
  if (!authHeader) {
    return sendUnauthorized(res, 'MISSING_TOKEN', 'Authorization header with Bearer token is required.');
  }

  const parts = authHeader.split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer' || !parts[1]) {
    return sendUnauthorized(res, 'INVALID_AUTH_HEADER', 'Authorization header must use Bearer <token> format.');
  }

  const token = parts[1].trim();
  try {
    const decoded = verifyAuthJwt(token);
    req.user = {
      sub: decoded.sub,
      name: decoded.name,
      email: decoded.email,
      role: decoded.role,
      iat: decoded.iat,
      exp: decoded.exp,
    };
    if (typeof next === 'function') return next();
    return true;
  } catch (err) {
    if (err && err.name === 'TokenExpiredError') {
      return sendUnauthorized(res, 'TOKEN_EXPIRED', 'JWT token has expired. Please log in again.');
    }
    return sendUnauthorized(res, 'INVALID_TOKEN', 'Invalid or tampered JWT token.');
  }
}

module.exports = {
  authenticateJWT,
};
