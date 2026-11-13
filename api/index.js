const express = require('express');
const serverExport = require('../backend/server.js');
const requestListener = serverExport.requestListener || serverExport;

module.exports = async (req, res) => {
  try {
    // 1. Recover true incoming URL if rewritten by Vercel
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
    } else if (req.url === '/api' || req.url === '/api/' || req.url === '/api/index.js') {
      req.url = '/api/health';
    }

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
