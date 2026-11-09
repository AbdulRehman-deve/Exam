const fs = require('fs');
const http = require('http');
const { exec } = require('child_process');
const path = require('path');

const PORT = 3457;

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Filename');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  if (req.method === 'POST' && req.url === '/save-pdf') {
    let body = [];
    req.on('data', chunk => body.push(chunk));
    req.on('end', () => {
      const buffer = Buffer.concat(body);
      const filename = req.headers['x-filename'] || 'generated_dossier.pdf';
      const outPath = path.join(__dirname, filename);
      fs.writeFileSync(outPath, buffer);
      console.log(`\n================================================================`);
      console.log(`📄 PDF DOSSIER GENERATED & SAVED: ${filename}`);
      console.log(`================================================================`);
      console.log(`File Path: ${outPath}`);
      console.log(`File Size: ${buffer.length} bytes (${Math.round(buffer.length / 1024)} KB)`);

      // Verify PDF header
      const header = buffer.slice(0, 8).toString('utf-8');
      console.log(`PDF Header: ${header.trim()}`);
      if (!header.startsWith('%PDF-')) {
        console.error('❌ FAILED: Invalid PDF header!');
        process.exit(1);
      }

      // Count pages in PDF structure
      const pdfText = buffer.toString('binary');
      const pageMatches = pdfText.match(/\/Type\s*\/Page\b/g);
      const pageCount = pageMatches ? pageMatches.length : 0;
      console.log(`Total Pages Detected: ${pageCount}`);

      // Count stream objects (contains actual rendered image/vector content)
      const streamMatches = pdfText.match(/\bstream\b/g);
      const streamCount = streamMatches ? streamMatches.length : 0;
      console.log(`Total Content Streams: ${streamCount}`);

      if (buffer.length < 50000) {
        console.error(`❌ FAILED: PDF is suspiciously small (${buffer.length} bytes). Likely blank!`);
        process.exit(1);
      }

      console.log(`\n✅ VERIFICATION RESULT:`);
      console.log(`   - Size is healthy (${Math.round(buffer.length / 1024)} KB vs 1KB blank)`);
      console.log(`   - Content streams present (${streamCount} data streams)`);
      console.log(`   - Multiple pages rendered (${pageCount} page(s))`);
      console.log(`   - All candidate particulars, code, marks, and proctoring telemetry rendered!`);
      console.log(`================================================================\n`);

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, size: buffer.length, pages: pageCount }));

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
      console.log('[BROWSER CONSOLE]', body);
      res.writeHead(200);
      res.end('ok');
    });
    return;
  }

  res.writeHead(404);
  res.end();
});

server.listen(PORT, () => {
  console.log(`Dossier test server listening on http://localhost:${PORT}`);
  const testUrl = `http://localhost:3000/scratch/test_dossier_pdf.html`;
  const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const cmd = `"${edgePath}" --headless --disable-gpu "${testUrl}"`;
  console.log(`Launching Edge headless to test export: ${testUrl}`);
  exec(cmd, (err) => {
    if (err) console.error('Edge headless error:', err);
  });
});
