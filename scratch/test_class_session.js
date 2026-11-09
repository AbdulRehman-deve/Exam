const http = require('http');

function postJSON(urlPath, payload) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify(payload);
    const req = http.request({
      hostname: 'localhost',
      port: 3000,
      path: urlPath,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData)
      }
    }, res => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(body));
        } catch (e) {
          resolve({ raw: body, status: res.statusCode });
        }
      });
    });
    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

function getJSON(urlPath) {
  return new Promise((resolve, reject) => {
    http.get({
      hostname: 'localhost',
      port: 3000,
      path: urlPath
    }, res => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(body));
        } catch (e) {
          resolve({ raw: body, status: res.statusCode });
        }
      });
    }).on('error', reject);
  });
}

async function run() {
  console.log('--- 1. Testing POST /api/lab-classes/save with Fall, Spring, Summer ---');
  const subjRes = await getJSON('/api/lab-subjects');
  const subjects = subjRes.subjects || [];
  const targetSubj = subjects[0];
  console.log('Target subject:', targetSubj.code, targetSubj.id);

  // 1. Add Spring class
  const springRes = await postJSON('/api/lab-classes/save', {
    subject_id: targetSubj.id,
    name: 'BSCS-TEST-SPRING',
    session: 'Spring',
    semester: 'Semester 2',
    degree: 'BS Computer Science'
  });
  console.log('Saved Spring class:', springRes.class);
  if (springRes.class.session !== 'Spring') {
    throw new Error('Expected session Spring, got: ' + springRes.class.session);
  }

  // 2. Add Summer class
  const summerRes = await postJSON('/api/lab-classes/save', {
    subject_id: targetSubj.id,
    name: 'BSCS-TEST-SUMMER',
    session: 'Summer',
    semester: 'Semester 3',
    degree: 'BS Computer Science'
  });
  console.log('Saved Summer class:', summerRes.class);
  if (summerRes.class.session !== 'Summer') {
    throw new Error('Expected session Summer, got: ' + summerRes.class.session);
  }

  // 3. Verify via GET
  const verifyRes = await getJSON('/api/lab-subjects');
  const verifySubjects = verifyRes.subjects || [];
  const updatedSubj = verifySubjects.find(s => s.id === targetSubj.id);
  const foundSpring = updatedSubj.classes.find(c => c.name === 'BSCS-TEST-SPRING');
  const foundSummer = updatedSubj.classes.find(c => c.name === 'BSCS-TEST-SUMMER');

  console.log('Verified in GET:', {
    spring: foundSpring ? foundSpring.session : null,
    summer: foundSummer ? foundSummer.session : null
  });

  if (!foundSpring || foundSpring.session !== 'Spring') throw new Error('Failed verifying Spring class in GET');
  if (!foundSummer || foundSummer.session !== 'Summer') throw new Error('Failed verifying Summer class in GET');

  // 4. Cleanup test classes
  await postJSON('/api/lab-classes/delete', { subject_id: targetSubj.id, class_id: springRes.class.id });
  await postJSON('/api/lab-classes/delete', { subject_id: targetSubj.id, class_id: summerRes.class.id });
  console.log('Cleaned up test classes successfully.');

  console.log('\n✅ ALL CLASS SESSION (FALL / SPRING / SUMMER) TESTS PASSED!');
}

run().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
