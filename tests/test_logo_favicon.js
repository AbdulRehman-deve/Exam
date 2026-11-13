const http = require('http');

async function check() {
  const [sRes, tRes, iRes] = await Promise.all([
    fetch('http://localhost:3000/student').then(r => r.text()),
    fetch('http://localhost:3000/teacher').then(r => r.text()),
    fetch('http://localhost:3000/').then(r => r.text())
  ]);

  console.log('✅ Student Portal favicon:', sRes.includes('favicon.png'));
  console.log('✅ Teacher Portal favicon:', tRes.includes('favicon.png'));
  console.log('✅ Index Page favicon:', iRes.includes('favicon.png'));
  console.log('✅ Student brand logo:', sRes.includes('brand-logo-img'));
  console.log('✅ Teacher brand logo:', tRes.includes('brand-logo-img'));
  console.log('✅ Index brand logo:', iRes.includes('brand-logo-img'));

  const [favPng, favIco, logoPng] = await Promise.all([
    fetch('http://localhost:3000/favicon.png'),
    fetch('http://localhost:3000/favicon.ico'),
    fetch('http://localhost:3000/logo.png')
  ]);

  console.log('✅ GET /favicon.png status:', favPng.status, favPng.headers.get('content-type'));
  console.log('✅ GET /favicon.ico status:', favIco.status, favIco.headers.get('content-type'));
  console.log('✅ GET /logo.png status:', logoPng.status, logoPng.headers.get('content-type'));
}

check().catch(console.error);

