const http = require('http');
const fs = require('fs');
const path = require('path');

function request(options, data = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(body), raw: body });
        } catch (e) {
          resolve({ status: res.statusCode, data: body, raw: body });
        }
      });
    });
    req.on('error', reject);
    if (data) {
      req.write(typeof data === 'string' ? data : JSON.stringify(data));
    }
    req.end();
  });
}

async function run() {
  console.log('================================================================');
  console.log('🧪 VERIFYING NOTIFICATIONS & JOIN CLASS (MS TEAMS / CLASSROOM)');
  console.log('================================================================\n');

  const testStudentId = 'FA22-BCS-TEST-JOIN';
  const testStudentName = 'Test Student Joiner';

  // 1. Verify HTML elements in student_portal.html
  console.log('[STEP 1] Validating HTML elements in student_portal.html...');
  const html = fs.readFileSync(path.join(__dirname, '..', 'student_portal.html'), 'utf-8');

  const requiredElements = [
    'studentNotifWrapper',
    'studentNotifBtn',
    'studentNotifBadge',
    'studentNotifDropdown',
    'studentNotifListContainer',
    'btnAddLabJoinClass',
    'joinClassModal',
    'joinClassCodeInput',
    'btnSubmitJoinClass',
    'openJoinClassModal',
    'submitJoinClassWithCode',
    'toggleStudentNotifDropdown'
  ];

  for (const elemId of requiredElements) {
    if (!html.includes(elemId)) {
      throw new Error(`Missing expected element/function in student_portal.html: ${elemId}`);
    }
  }
  console.log('✅ STEP 1 PASSED: All notification & join class modal elements present in HTML.\n');

  // 2. Test GET /api/student/notifications
  console.log('[STEP 2] Fetching notifications for fresh student...');
  const notifRes1 = await request({
    hostname: 'localhost',
    port: 3000,
    path: `/api/student/notifications?student_id=${testStudentId}`,
    method: 'GET'
  });
  console.log('Notifications count:', notifRes1.data.notifications?.length);
  if (!notifRes1.data.success) {
    throw new Error('Failed to get notifications');
  }
  console.log('✅ STEP 2 PASSED: Initial notifications fetched successfully.\n');

  // 3. Test POST /api/students/join-class with valid code (CS301-BSCS3B)
  console.log('[STEP 3] Joining class with valid code CS301-BSCS3B (Google Classroom / MS Teams style)...');
  const joinRes1 = await request({
    hostname: 'localhost',
    port: 3000,
    path: '/api/students/join-class',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  }, {
    student_id: testStudentId,
    student_name: testStudentName,
    join_code: 'CS301-BSCS3B'
  });

  console.log('Join Response:', joinRes1.data);
  if (!joinRes1.data.success || !joinRes1.data.subject || !joinRes1.data.class) {
    throw new Error('Failed to join class CS301-BSCS3B');
  }
  console.log(`✅ STEP 3 PASSED: Joined ${joinRes1.data.subject.code} (${joinRes1.data.class.name}) successfully.\n`);

  // 4. Test GET /api/students/enrolled-classes
  console.log('[STEP 4] Fetching enrolled classes for student...');
  const enrolledRes = await request({
    hostname: 'localhost',
    port: 3000,
    path: `/api/students/enrolled-classes?student_id=${testStudentId}`,
    method: 'GET'
  });

  console.log('Enrolled subjects:', enrolledRes.data.subjects?.map(s => s.code));
  if (!enrolledRes.data.success || enrolledRes.data.subjects.length === 0) {
    throw new Error('Enrolled subjects list is empty!');
  }
  const hasCS301 = enrolledRes.data.subjects.some(s => s.code === 'CS-301');
  if (!hasCS301) {
    throw new Error('CS-301 not found in enrolled subjects!');
  }
  console.log('✅ STEP 4 PASSED: Student successfully enrolled in CS-301.\n');

  // 5. Verify notification was created for class join
  console.log('[STEP 5] Checking notifications for CLASS_JOINED alert...');
  const notifRes2 = await request({
    hostname: 'localhost',
    port: 3000,
    path: `/api/student/notifications?student_id=${testStudentId}`,
    method: 'GET'
  });

  const joinedNotif = notifRes2.data.notifications?.find(n => n.type === 'CLASS_JOINED');
  if (!joinedNotif) {
    throw new Error('CLASS_JOINED notification was not created upon joining class!');
  }
  console.log('Found notification:', joinedNotif.title, ':', joinedNotif.message);
  console.log('✅ STEP 5 PASSED: Class join notification automatically dispatched.\n');

  // 6. Test POST /api/student/notifications/read
  console.log('[STEP 6] Marking all notifications as read...');
  const readRes = await request({
    hostname: 'localhost',
    port: 3000,
    path: '/api/student/notifications/read',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  }, {
    id: 'ALL',
    student_id: testStudentId
  });

  if (!readRes.data.success) {
    throw new Error('Failed to mark notifications as read');
  }

  const notifRes3 = await request({
    hostname: 'localhost',
    port: 3000,
    path: `/api/student/notifications?student_id=${testStudentId}`,
    method: 'GET'
  });
  const unreadCount = notifRes3.data.notifications.filter(n => !n.read).length;
  if (unreadCount !== 0) {
    throw new Error(`Expected 0 unread notifications, got ${unreadCount}`);
  }
  console.log('✅ STEP 6 PASSED: All notifications marked as read.\n');

  // 7. Test re-joining same class (idempotent / friendly notice)
  console.log('[STEP 7] Testing idempotent re-join of same class...');
  const joinRes2 = await request({
    hostname: 'localhost',
    port: 3000,
    path: '/api/students/join-class',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  }, {
    student_id: testStudentId,
    student_name: testStudentName,
    join_code: 'cs301-bscs3b' // lowercase test
  });

  if (!joinRes2.data.success || !joinRes2.data.already_enrolled) {
    throw new Error('Expected already_enrolled = true for duplicate join');
  }
  console.log('✅ STEP 7 PASSED: Duplicate enrollment gracefully acknowledged.\n');

  // 8. Test joining with invalid code
  console.log('[STEP 8] Testing rejection of invalid join code...');
  const invalidRes = await request({
    hostname: 'localhost',
    port: 3000,
    path: '/api/students/join-class',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  }, {
    student_id: testStudentId,
    student_name: testStudentName,
    join_code: 'INVALID-CODE-999'
  });

  if (invalidRes.data.success) {
    throw new Error('Invalid code should have been rejected!');
  }
  console.log('Server rejected invalid code with message:', invalidRes.data.message);
  console.log('✅ STEP 8 PASSED: Invalid join code properly rejected.\n');

  console.log('================================================================');
  console.log('🎉 ALL NOTIFICATION & JOIN CLASS VERIFICATION TESTS PASSED (8/8)!');
  console.log('================================================================');
}

run().catch(err => {
  console.error('❌ TEST FAILED:', err);
  process.exit(1);
});
