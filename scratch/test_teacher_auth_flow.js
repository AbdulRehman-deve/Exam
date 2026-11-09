const http = require('http');

function postJson(path, body) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = http.request({
      hostname: 'localhost',
      port: 3000,
      path: path,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data)
      }
    }, (res) => {
      let respBody = '';
      res.on('data', chunk => respBody += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(respBody) });
        } catch (e) {
          resolve({ status: res.statusCode, raw: respBody });
        }
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function run() {
  console.log('Testing Teacher Auth Flow Endpoints...');

  // 1. Check unregistered email
  const checkUnreg = await postJson('/api/teacher/check-registered', { username_or_email: 'random_instructor_999@univ.edu' });
  console.log('1. check-registered (unregistered):', checkUnreg);
  if (checkUnreg.data.is_registered !== false) {
    throw new Error('Expected is_registered: false for random email');
  }

  // 2. Check registered teacher
  const checkReg = await postJson('/api/teacher/check-registered', { username_or_email: 'admin' });
  console.log('2. check-registered (registered):', checkReg);
  if (checkReg.data.is_registered !== true) {
    throw new Error('Expected is_registered: true for admin');
  }

  // 3. Login with unregistered user
  const loginUnreg = await postJson('/api/teacher/login', { username: 'unregistered_person@gmail.com', password: 'password123' });
  console.log('3. login (unregistered):', loginUnreg);
  if (loginUnreg.status !== 404 || !loginUnreg.data.not_registered) {
    throw new Error('Expected 404 and not_registered: true');
  }

  // 4. Login with registered teacher
  const loginReg = await postJson('/api/teacher/login', { username: 'admin', password: 'admin123' });
  console.log('4. login (registered):', loginReg.status, loginReg.data.success);
  if (!loginReg.data.success) {
    throw new Error('Expected successful login for admin');
  }

  console.log('\n✅ All Teacher Auth Backend Tests Passed!');
}

run().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
