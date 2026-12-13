// ============================================================================
// Nigraan — Consolidated Serverless API Function for Vercel
// ============================================================================

const serverExport = require('../backend/server.js');
const app = serverExport.app || serverExport.requestListener || serverExport;

module.exports = async (req, res) => {
  return app(req, res);
};
