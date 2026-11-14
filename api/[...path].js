const serverExport = require('../backend/server.js');
const requestListener = serverExport.requestListener || serverExport;

module.exports = async (req, res) => {
  return requestListener(req, res);
};
