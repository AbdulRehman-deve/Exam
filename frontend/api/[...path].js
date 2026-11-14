// ============================================================================
// Nigraan — Catch-All Serverless API Function for Vercel Dynamic Routing
// Handles all subpaths under /api/ (e.g. /api/auth/request-otp, /api/teacher/login)
// ============================================================================

const apiHandler = require('./index.js');

module.exports = apiHandler;

