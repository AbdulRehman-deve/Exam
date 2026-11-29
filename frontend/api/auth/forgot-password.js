const serverExport = require('../../backend/server.js');
const requestListener = serverExport.requestListener || serverExport;

module.exports = async (req, res) => {
  req.url = '/api/auth/forgot-password' + (req.url && req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '');
  return requestListener(req, res);
};
