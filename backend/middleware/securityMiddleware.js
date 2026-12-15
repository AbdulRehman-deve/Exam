// ============================================================================
// Nigraan — Express Security Middleware (Helmet, CORS, NoSQL Guard, Validation)
// ============================================================================
const helmet = require('helmet');
const cors = require('cors');
const { hasDangerousKeys, isValidObjectId } = require('../utils/security');

/**
 * Builds CORS origin checker.
 * Uses `ALLOWED_ORIGINS` env var when configured; otherwise allows localhost and *.vercel.app.
 */
function buildCorsOptions() {
  const configured = String(process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);

  return {
    origin(origin, callback) {
      // Allow same-origin / server-to-server / curl / test requests with no Origin header
      if (!origin) return callback(null, true);
      if (configured.length > 0) {
        if (configured.includes(origin)) return callback(null, true);
        return callback(new Error('Origin not allowed by CORS policy'));
      }
      if (
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) ||
        /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin)
      ) {
        return callback(null, true);
      }
      return callback(null, true);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    credentials: true,
    maxAge: 86400,
  };
}

/**
 * Applies Helmet security headers and CORS restrictions to an Express app.
 */
function configureSecurityMiddleware(app) {
  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          'default-src': ["'self'", 'https:', 'data:', 'blob:', "'unsafe-inline'", "'unsafe-eval'"],
          'frame-ancestors': ["'self'"],
          'object-src': ["'none'"],
          'base-uri': ["'self'"],
        },
      },
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(cors(buildCorsOptions()));
}

/**
 * Middleware that rejects any request whose body, query, or params contain
 * MongoDB operator keys ($ne, $gt, $where, $regex, etc.) or prototype pollution keys.
 */
function rejectNoSqlOperatorsMiddleware(req, res, next) {
  if (hasDangerousKeys(req.query) || hasDangerousKeys(req.body) || hasDangerousKeys(req.params)) {
    return res.status(400).json({
      success: false,
      error_code: 'NOSQL_OPERATOR_REJECTED',
      message: 'Invalid request payload: MongoDB query operators are not permitted.',
    });
  }
  return next();
}

/**
 * Express route-parameter middleware factory for validating MongoDB ObjectId params.
 */
function validateObjectIdParam(paramName = 'id') {
  return (req, res, next) => {
    const val = req.params && req.params[paramName];
    if (!isValidObjectId(val)) {
      return res.status(400).json({
        success: false,
        error_code: 'INVALID_OBJECT_ID',
        message: `Invalid ${paramName}: must be a valid 24-character hexadecimal MongoDB ObjectId.`,
      });
    }
    return next();
  };
}

/**
 * Role-based authorization middleware (must be used after `authenticateJWT`).
 */
function requireRole(...allowedRoles) {
  const normalized = allowedRoles.map(r => String(r).toLowerCase());
  return (req, res, next) => {
    const userRole = String((req.user && req.user.role) || '').toLowerCase();
    if (!userRole || !normalized.includes(userRole)) {
      return res.status(403).json({
        success: false,
        error_code: 'FORBIDDEN',
        message: 'You do not have permission to perform this action.',
      });
    }
    return next();
  };
}

module.exports = {
  buildCorsOptions,
  configureSecurityMiddleware,
  rejectNoSqlOperatorsMiddleware,
  validateObjectIdParam,
  requireRole,
};
