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

  // 1b. Check that deleted demo subjects CS-301 and CS-401 are absent
  const cs301InDash = (dashData.lab_subjects || []).some(s => s.code === 'CS-301' || s.id === 'SUBJ-CS301-0140');
  const cs401InDash = (dashData.lab_subjects || []).some(s => s.code === 'CS-401' || s.id === 'SUBJ-CS401-3046');
  if (cs301InDash || cs401InDash) {
    console.error('FAIL: Deleted demo subjects (CS-301 / CS-401) found in dashboard data!', { cs301InDash, cs401InDash });
    process.exit(1);
  } else {
    console.log('PASS: Deleted demo subjects CS-301 and CS-401 are completely absent from /api/teacher/dashboard-data.');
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

  // 7. Save a new test subject with a class
  const saveSubjRes = await post('/api/lab-subjects/save', {
    code: 'TEST-SUBJ-88',
    name: 'Advanced Algorithms Persistence Test',
    department: 'Computer Science',
    class_name: 'TEST-SECT-PERM',
    session: '2024-2028',
    semester: 'Semester 4',
    degree: 'BS Computer Science'
  });
  if (!saveSubjRes.success || !saveSubjRes.subject) {
    console.error('FAIL: Could not save test subject', saveSubjRes);
    process.exit(1);
  }
  console.log('PASS: Successfully saved test subject TEST-SUBJ-88 with enrolled class.');

  // 8. Verify the test subject exists and has its class
  const verifySubjRes = await get('/api/lab-subjects');
  const foundSubj = (verifySubjRes.lab_subjects || []).find(s => s.code === 'TEST-SUBJ-88');
  if (!foundSubj || !(foundSubj.classes || []).some(c => c.name === 'TEST-SECT-PERM')) {
    console.error('FAIL: TEST-SUBJ-88 or its class TEST-SECT-PERM not found!', foundSubj);
    process.exit(1);
  }
  console.log('PASS: TEST-SUBJ-88 and its class verified in /api/lab-subjects.');

  // 9. Delete the test subject
  const delSubjRes = await post('/api/lab-subjects/delete', {
    id: foundSubj.id,
    code: 'TEST-SUBJ-88'
  });
  if (!delSubjRes.success) {
    console.error('FAIL: Could not delete test subject', delSubjRes);
    process.exit(1);
  }
  console.log('PASS: Successfully deleted test subject TEST-SUBJ-88.');

  // 10. Verify test subject is permanently gone
  const afterDelSubj = await get('/api/lab-subjects');
  const stillFoundSubj = (afterDelSubj.lab_subjects || []).some(s => s.code === 'TEST-SUBJ-88' || s.id === foundSubj.id);
  if (stillFoundSubj) {
    console.error('FAIL: TEST-SUBJ-88 still found in /api/lab-subjects after deletion!');
    process.exit(1);
  }
  console.log('PASS: TEST-SUBJ-88 is permanently removed and tombstoned.');

  // Clean up test class
  await post('/api/lab-classes/delete', { name: 'TEST-SECT-PERM' });

  console.log('--- ALL CLASS & SUBJECT PERSISTENCE CHECKS PASSED ---');
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
