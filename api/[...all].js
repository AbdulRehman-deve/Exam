const requestListener = require('../backend/server.js');

module.exports = async (req, res) => {
  try {
    return await requestListener(req, res);
  } catch (err) {
    console.error('Vercel Serverless Function Error:', err);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: false,
        error: 'INTERNAL_SERVER_ERROR',
        message: err.message || 'An internal server error occurred.'
      }));
    }
  }
};

