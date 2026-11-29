const serverExport = require('../../backend/server.js');
const requestListener = serverExport.requestListener || serverExport;

module.exports = async (req, res) => {
  req.url = '/api/teacher/request-otp' + (req.url && req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '');
  return requestListener(req, res);
};
