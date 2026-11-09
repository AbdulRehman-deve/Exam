const { exec } = require('child_process');
const http = require('http');

const PORT = 3458;

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  if (req.method === 'POST' && req.url === '/verify-result') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      const data = JSON.parse(body);
      console.log('================================================================');
      console.log('LAB INSTRUCTOR NAME VERIFICATION RESULT:');
      console.log('================================================================');
      console.log('Top Header Faculty Name:', data.headerFacultyName);
      console.log('Lab Card Instructor Badge:', data.labInstructorBadge);
      console.log('Are they identical?:', data.matched);
      console.log('================================================================');

      if (!data.matched) {
        console.error('❌ Mismatch detected!');
        process.exit(1);
      } else {
        console.log('✅ SUCCESS: Lab instructor name matches logged-in faculty name exactly!');
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));

      setTimeout(() => {
        server.close();
        process.exit(0);
      }, 500);
    });
    return;
  }

  if (req.method === 'POST' && req.url === '/log') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      console.log('[BROWSER LOG]', body);
      res.writeHead(200);
      res.end('ok');
    });
    return;
  }

  res.writeHead(404);
  res.end();
});

server.listen(PORT, () => {
  const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const testUrl = `http://localhost:3000/scratch/verify_lab_page.html`;
  const cmd = `"${edgePath}" --headless --disable-gpu "${testUrl}"`;
  exec(cmd, err => {
    if (err) console.error('Edge err:', err);
  });
});
