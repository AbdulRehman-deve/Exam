// ============================================================================
// Nigraan - Root Express Index Entrypoint for Vercel & Node Deployments
// ============================================================================

const express = require('express');
const serverHandler = require('./backend/server.js');
const requestListener = serverHandler.requestListener || serverHandler;

const app = express();

app.use(async (req, res, next) => {
  try {
    await requestListener(req, res);
  } catch (err) {
    next(err);
  }
});

app.use((err, req, res, next) => {
  console.error('Unhandled server error:', err);
  if (!res.headersSent) {
    res.status(500).json({ success: false, message: 'Internal Server Error', error: err.message });
  }
});

const PORT = process.env.PORT || 3000;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`🛡️  Nigraan Root Index Server running at http://localhost:${PORT}`);
  });
}

module.exports = app;
module.exports.app = app;
module.exports.requestListener = requestListener;

