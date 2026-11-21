const http = require('http');

function post(urlPath, payload) {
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
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          resolve({ raw: data, statusCode: res.statusCode });
        }
      });
    });
    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

function get(urlPath) {
  return new Promise((resolve, reject) => {
    http.get({
      hostname: 'localhost',
      port: 3000,
      path: urlPath
    }, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          resolve({ raw: data, statusCode: res.statusCode });
        }
      });
    }).on('error', reject);
  });
}

async function run() {
  console.log('--- Testing Class & Subject Persistence & Tombstoning ---');

  // 1. Check dashboard data
  const dashData = await get('/api/teacher/dashboard-data');
  const bscsInDashClasses = (dashData.classes || []).some(c => c.name === 'BSCS-3B' || c.id === 'CLS-BSCS-3B');
  let bscsInDashSubj = false;
  (dashData.lab_subjects || []).forEach(s => {
    if ((s.classes || []).some(c => c.name === 'BSCS-3B' || c.id === 'CLS-BSCS-3B')) {
      bscsInDashSubj = true;
    }
  });

  if (bscsInDashClasses || bscsInDashSubj) {
    console.error('FAIL: BSCS-3B was found in dashboard data!');
    process.exit(1);
  } else {
    console.log('PASS: BSCS-3B is completely absent from /api/teacher/dashboard-data.');
  }

  // 2. Check /api/lab-subjects
  const subjData = await get('/api/lab-subjects');
  let bscsInSubjClasses = false;
  (subjData.lab_subjects || []).forEach(s => {
    if ((s.classes || []).some(c => c.name === 'BSCS-3B' || c.id === 'CLS-BSCS-3B')) {
      bscsInSubjClasses = true;
    }
  });
  if (bscsInSubjClasses) {
    console.error('FAIL: BSCS-3B was found in /api/lab-subjects!');
    process.exit(1);
  } else {
    console.log('PASS: BSCS-3B is completely absent from /api/lab-subjects.');
  }

  // 3. Save a new test class
  const saveRes = await post('/api/lab-classes/save', {
    name: 'TEST-SECT-99',
    session: '2025-2029',
    semester: 'Semester 1',
    degree: 'BS Artificial Intelligence'
  });
  if (!saveRes.success) {
    console.error('FAIL: Could not save test class', saveRes);
    process.exit(1);
  }
  console.log('PASS: Successfully saved test class TEST-SECT-99.');

  // 4. Verify it exists
  const afterSave = await get('/api/lab-subjects');
  const foundNew = (afterSave.classes || []).some(c => c.name === 'TEST-SECT-99');
  if (!foundNew) {
    console.error('FAIL: TEST-SECT-99 was not found after saving!');
    process.exit(1);
  }
  console.log('PASS: TEST-SECT-99 exists in classes after save.');

  // 5. Delete the test class
  const delRes = await post('/api/lab-classes/delete', {
    name: 'TEST-SECT-99'
  });
  if (!delRes.success) {
    console.error('FAIL: Could not delete test class', delRes);
    process.exit(1);
  }
  console.log('PASS: Successfully deleted test class TEST-SECT-99.');

  // 6. Verify it is gone and excluded
  const afterDel = await get('/api/lab-subjects');
  const foundAfterDel = (afterDel.classes || []).some(c => c.name === 'TEST-SECT-99');
  if (foundAfterDel) {
    console.error('FAIL: TEST-SECT-99 still present after deletion!');
    process.exit(1);
  }
  console.log('PASS: TEST-SECT-99 is permanently removed from /api/lab-subjects.');

  console.log('--- ALL CLASS & SUBJECT PERSISTENCE CHECKS PASSED ---');
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
