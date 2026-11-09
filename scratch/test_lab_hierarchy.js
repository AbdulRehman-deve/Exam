// Test script for hierarchical Lab Subjects & Classes endpoints
const http = require('http');

function postJSON(url, payload) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(payload);
    const u = new URL(url);
    const req = http.request({
      hostname: u.hostname,
      port: u.port,
      path: u.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data)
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
    req.write(data);
    req.end();
  });
}

function getJSON(url) {
  return new Promise((resolve, reject) => {
    http.get(url, res => {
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
  console.log('--- 1. Testing GET /api/lab-subjects ---');
  const getSubjs = await getJSON('http://localhost:3000/api/lab-subjects');
  console.log('Initial subjects count:', getSubjs.subjects ? getSubjs.subjects.length : 'none');
  if (!getSubjs.success || !getSubjs.subjects || getSubjs.subjects.length === 0) {
    throw new Error('Expected default subjects to be present');
  }

  console.log('--- 2. Testing POST /api/lab-subjects/save (Create New Subject) ---');
  const newSubj = await postJSON('http://localhost:3000/api/lab-subjects/save', {
    code: 'CS-505',
    name: 'Computer Networks Practical',
    department: 'Computer Science',
    icon: '🌐',
    description: 'Socket programming in C++, TCP/UDP sockets, packet sniffing, and network simulations.'
  });
  console.log('Created subject:', newSubj.subject ? newSubj.subject.code : newSubj);
  if (!newSubj.success || !newSubj.subject || newSubj.subject.code !== 'CS-505') {
    throw new Error('Failed to create new subject CS-505');
  }
  const subjId = newSubj.subject.id;

  console.log('--- 3. Testing POST /api/lab-classes/save (Add Class to CS-505) ---');
  const newClass = await postJSON('http://localhost:3000/api/lab-classes/save', {
    subject_id: subjId,
    name: 'BSCS-6A',
    semester: 'Semester 6',
    degree: 'BS Computer Science'
  });
  console.log('Class save result:', newClass.message);
  if (!newClass.success || !newClass.subject) {
    throw new Error('Failed to add class BSCS-6A to CS-505');
  }

  console.log('--- 4. Testing POST /api/labs/save with subject_id and class_id ---');
  const labRes = await postJSON('http://localhost:3000/api/labs/save', {
    subject_id: subjId,
    class_id: newClass.subject.classes[0].id,
    lab_number: 'Lab 01',
    course_code: 'CS-505',
    class_section: 'BSCS-6A',
    title: 'TCP Socket Programming in C++',
    duration_minutes: 90,
    description: 'Implement a client-server TCP architecture in C++ utilizing socket API.',
    teacher_name: 'Prof. Test'
  });
  console.log('Lab created:', labRes.lab ? labRes.lab.title : labRes);
  if (!labRes.success || !labRes.lab) {
    throw new Error('Failed to create practical lab for CS-505');
  }

  console.log('--- 5. Cleanup test subject ---');
  const delRes = await postJSON('http://localhost:3000/api/lab-subjects/delete', { id: subjId });
  console.log('Deleted test subject:', delRes.message);

  console.log('\n✅ ALL HIERARCHICAL LAB SUBJECTS & CLASSES TESTS PASSED SUCCESSFULLY!');
}

run().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
