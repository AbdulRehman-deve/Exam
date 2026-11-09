const fs = require('fs');
const http = require('http');
const { exec } = require('child_process');
const path = require('path');

// Start a tiny local receiver server
const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  if (req.method === 'POST' && req.url === '/save-test-pdf') {
    let body = [];
    req.on('data', chunk => body.push(chunk));
    req.on('end', () => {
      const buffer = Buffer.concat(body);
      fs.writeFileSync(path.join(__dirname, 'test_result.pdf'), buffer);
      console.log('✅ Received PDF! File size:', buffer.length, 'bytes');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, size: buffer.length }));
    });
    return;
  }

  if (req.method === 'POST' && req.url === '/log') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      console.log('BROWSER LOG:', body);
      res.writeHead(200);
      res.end('ok');
    });
    return;
  }

  res.writeHead(404);
  res.end();
});

server.listen(3456, () => {
  console.log('Test receiver listening on http://localhost:3456');

  // Launch Edge headless to open test page
  const testUrl = 'http://localhost:3000/scratch/run_test.html';
  const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const cmd = `"${edgePath}" --headless --disable-gpu "${testUrl}"`;

  exec(cmd, (err) => {
    if (err) console.error('Edge launch error:', err);
  });
});
