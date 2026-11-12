const requestListener = require('../../../backend/server.js');

module.exports = async (req, res) => {
  try {
    return await requestListener(req, res);
  } catch (err) {
    console.error('Vercel API error:', err);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: err.message }));
    }
  }
};

