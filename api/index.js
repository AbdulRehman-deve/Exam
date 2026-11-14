// ============================================================================
// Nigraan — Consolidated Serverless API Function for Vercel
// ============================================================================

const express = require('express');
const serverExport = require('../backend/server.js');
const requestListener = serverExport.requestListener || serverExport;

const app = express();

app.use(async (req, res, next) => {
  try {
    const host = req.headers.host || 'localhost';
    const parsed = new URL(req.url, `http://${host}`);
    const apiPath = parsed.searchParams.get('__api_path');
    const uploadPath = parsed.searchParams.get('__upload_path');

    if (apiPath) {
      parsed.searchParams.delete('__api_path');
      const queryStr = parsed.search ? parsed.search : '';
      req.url = '/api/' + apiPath + queryStr;
    } else if (uploadPath) {
      parsed.searchParams.delete('__upload_path');
      const queryStr = parsed.search ? parsed.search : '';
      req.url = '/uploads/' + uploadPath + queryStr;
    } else if (req.headers['x-matched-path'] && (req.headers['x-matched-path'].startsWith('/api') || req.headers['x-matched-path'].startsWith('/uploads'))) {
      req.url = req.headers['x-matched-path'];
    } else if (req.headers['x-forwarded-url'] && (req.headers['x-forwarded-url'].startsWith('/api') || req.headers['x-forwarded-url'].startsWith('/uploads'))) {
      req.url = req.headers['x-forwarded-url'];
    } else if (parsed.searchParams.has('path')) {
      const pathSegments = parsed.searchParams.getAll('path');
      parsed.searchParams.delete('path');
      const queryStr = parsed.search ? parsed.search : '';
      req.url = '/api/' + pathSegments.join('/') + queryStr;
    } else if (!req.url.startsWith('/api') && !req.url.startsWith('/uploads')) {
      req.url = '/api' + (req.url.startsWith('/') ? req.url : '/' + req.url);
    }

    if (req.url === '/api' || req.url === '/api/' || req.url === '/api/index.js' || req.url === '/api/index') {
      req.url = '/api/health';
    }

    await requestListener(req, res);
  } catch (err) {
    next(err);
  }
});

app.use((err, req, res, next) => {
  console.error('Vercel Serverless Function Error:', err);
  if (!res.headersSent) {
    res.status(500).json({
      success: false,
      error: 'INTERNAL_SERVER_ERROR',
      message: err.message || 'An internal server error occurred.'
    });
  }
});

module.exports = app;
module.exports.app = app;
module.exports.requestListener = requestListener;
