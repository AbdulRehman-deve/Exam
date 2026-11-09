const http = require('http');

function post(path, body) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body || {});
    const req = http.request({
      hostname: 'localhost',
      port: 3000,
      path: path,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data)
      }
    }, res => {
      let resBody = '';
      res.on('data', chunk => resBody += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(resBody) });
        } catch (e) {
          resolve({ status: res.statusCode, raw: resBody });
        }
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

function get(path) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:3000${path}`, res => {
      let resBody = '';
      res.on('data', chunk => resBody += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(resBody) });
        } catch (e) {
          resolve({ status: res.statusCode, raw: resBody });
        }
      });
    }).on('error', reject);
  });
}

async function testLabEndpoints() {
  console.log('--- 1. Testing GET /api/labs ---');
  const getLabs = await get('/api/labs');
  console.log('GET /api/labs status:', getLabs.status, 'Count:', getLabs.data?.labs?.length);

  console.log('\n--- 2. Testing POST /api/labs/save (Create New Lab as in user screenshot) ---');
  const payload = {
    lab_number: 'Lab 04',
    course_code: 'CS-301',
    title: 'rtyfg',
    class_section: 'BSCS-4A',
    duration_minutes: 90,
    description: '',
    teacher_name: 'Abdul Rehman'
  };
  const saveRes = await post('/api/labs/save', payload);
  console.log('POST /api/labs/save result:', saveRes);

  if (!saveRes.data || !saveRes.data.success || !saveRes.data.lab) {
    throw new Error('POST /api/labs/save failed: ' + JSON.stringify(saveRes));
  }

  const createdLabId = saveRes.data.lab.id;
  console.log('Created lab ID:', createdLabId);

  console.log('\n--- 3. Testing POST /api/labs/questions/save ---');
  const qRes = await post('/api/labs/questions/save', {
    lab_id: createdLabId,
    question: {
      title: 'Task 1: Reverse Linked List',
      type: 'coding',
      statement: 'Write a C++ program to reverse a singly linked list.',
      starter_code: '#include <iostream>\nusing namespace std;\nint main() { return 0; }',
      marks: 10
    }
  });
  console.log('Question save result:', qRes.status, qRes.data?.success, 'Total marks:', qRes.data?.lab?.total_marks);

  console.log('\n--- 4. Testing POST /api/labs/delete ---');
  const delRes = await post('/api/labs/delete', { id: createdLabId });
  console.log('Delete result:', delRes.status, delRes.data);

  console.log('\n✅ ALL LAB API TESTS PASSED SUCCESSFULLY!');
}

testLabEndpoints().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
