const assert = require('assert');
const http = require('http');
const fs = require('fs');

const BASE_URL = 'http://localhost:3000';

function request(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const options = {
      method,
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      headers: {
        'Content-Type': 'application/json'
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          resolve({ status: res.statusCode, data: parsed });
        } catch (e) {
          resolve({ status: res.statusCode, raw: data });
        }
      });
    });

    req.on('error', reject);
    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

async function runTests() {
  console.log('--- Starting Student Notifications Verification Tests ---');

  // Test 1: Check frontend student_portal.html has no premature NOTIF-LABS-2 or "Practical Lab Workspace Ready"
  console.log('1. Verifying removal of premature lab notification from student_portal.html...');
  const portalHtml = fs.readFileSync('frontend/student_portal.html', 'utf8');
  assert(!portalHtml.includes("id: 'NOTIF-LABS-2'"), "student_portal.html still defines NOTIF-LABS-2 object!");
  assert(!portalHtml.includes("title: '🧪 Practical Lab Workspace Ready'"), "student_portal.html still defines Practical Lab Workspace Ready notification!");
  console.log('Passed: NOTIF-LABS-2 and Practical Lab Workspace Ready completely removed from frontend definitions.');

  // Test 2: Fetch notifications for fresh student TEST-STUDENT-A
  const testStudentA = 'TEST-STU-ALPHA-' + Date.now();
  console.log(`2. Fetching notifications for fresh student ${testStudentA}...`);
  const res1 = await request('GET', `/api/student/notifications?student_id=${encodeURIComponent(testStudentA)}`);
  assert.strictEqual(res1.status, 200, 'Expected 200 OK');
  assert.strictEqual(res1.data.success, true, 'Expected success: true');
  assert.strictEqual(res1.data.unread_count, 1, 'Expected unread_count: 1 on first load');
  const notifs1 = res1.data.notifications;
  assert(Array.isArray(notifs1) && notifs1.length > 0, 'Expected notifications array');
  assert(!notifs1.some(n => n.id === 'NOTIF-LABS-2'), 'Response must not contain NOTIF-LABS-2');
  assert(!notifs1.some(n => (n.title || '').includes('Practical Lab')), 'Response must not contain Practical Lab notification');
  assert.strictEqual(notifs1[0].read, false, 'Initial notification should be unread');
  console.log('Passed: Fresh student receives single unread welcome notification, zero lab notifications.');

  // Test 3: Mark all notifications as read for student A
  console.log(`3. Marking all notifications as read for student ${testStudentA}...`);
  const readRes = await request('POST', '/api/student/notifications/read', {
    id: 'ALL',
    student_id: testStudentA
  });
  assert.strictEqual(readRes.status, 200, 'Expected 200 OK');
  assert.strictEqual(readRes.data.success, true, 'Expected success: true');
  console.log('Passed: Mark all as read API succeeded.');

  // Test 4: Verify unread_count is 0 on subsequent fetch for student A
  console.log(`4. Re-fetching notifications for student ${testStudentA} (simulating subsequent login/refresh)...`);
  const res2 = await request('GET', `/api/student/notifications?student_id=${encodeURIComponent(testStudentA)}`);
  assert.strictEqual(res2.status, 200, 'Expected 200 OK');
  assert.strictEqual(res2.data.unread_count, 0, 'Expected unread_count: 0 after mark as read');
  assert.strictEqual(res2.data.notifications[0].read, true, 'Notification should be permanently read');
  console.log('Passed: Notification stays permanently read and unread badge count is strictly 0.');

  // Test 5: Verify independent student state (student B remains unread)
  const testStudentB = 'TEST-STU-BETA-' + Date.now();
  console.log(`5. Verifying independent read state for student ${testStudentB}...`);
  const resB = await request('GET', `/api/student/notifications?student_id=${encodeURIComponent(testStudentB)}`);
  assert.strictEqual(resB.status, 200, 'Expected 200 OK');
  assert.strictEqual(resB.data.unread_count, 1, 'Student B should have unread_count: 1');
  assert.strictEqual(resB.data.notifications[0].read, false, 'Student B notification should be unread');
  console.log('Passed: Other students maintain their own independent unread status.');

  // Test 6: Mark specific notification ID as read for student B
  console.log(`6. Marking individual notification ID as read for student ${testStudentB}...`);
  const notifIdB = resB.data.notifications[0].id;
  const singleReadRes = await request('POST', '/api/student/notifications/read', {
    id: notifIdB,
    student_id: testStudentB
  });
  assert.strictEqual(singleReadRes.status, 200, 'Expected 200 OK');
  const resBAfter = await request('GET', `/api/student/notifications?student_id=${encodeURIComponent(testStudentB)}`);
  assert.strictEqual(resBAfter.data.unread_count, 0, 'Student B should now have unread_count: 0');
  console.log('Passed: Individual notification read marking operates accurately.');

  console.log('--- All Student Notifications Tests Passed Successfully! ---');
}

runTests().catch(err => {
  console.error('Test failed with error:', err);
  process.exit(1);
});
