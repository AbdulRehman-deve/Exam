// ============================================================================
// Nigraan — Test Suite for Violation Counting & Timer Freeze Policies
// ============================================================================
const assert = require('assert');
const http = require('http');

const BASE_URL = 'http://localhost:3000';

function post(endpoint, body) {
  return new Promise((resolve, reject) => {
    const dataStr = JSON.stringify(body || {});
    const url = new URL(endpoint, BASE_URL);
    const req = http.request({
      hostname: url.hostname,
      port: url.port,
      path: url.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(dataStr)
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });
    req.on('error', reject);
    req.write(dataStr);
    req.end();
  });
}

function get(endpoint) {
  return new Promise((resolve, reject) => {
    const url = new URL(endpoint, BASE_URL);
    http.get(url.toString(), (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, body: data });
        }
      });
    }).on('error', reject);
  });
}

async function runTests() {
  console.log('🧪 Starting Violation Counting & Timer Freeze Verification Tests...\n');
  const testStudentId = `TEST-STU-${Date.now().toString().slice(-5)}`;
  const testToken = `TOKEN-${Date.now()}`;

  try {
    // -------------------------------------------------------------------------
    // TEST 1: Initial Heartbeat & Clean Session Creation
    // -------------------------------------------------------------------------
    console.log('[TEST 1] Creating fresh examination session...');
    const initRes = await post('/api/session/heartbeat', {
      student_id: testStudentId,
      session_token: testToken,
      elapsed_seconds: 0
    });
    assert.strictEqual(initRes.status, 200);
    assert.strictEqual(initRes.body.violations_count, 0);
    assert.strictEqual(initRes.body.is_frozen, false);
    console.log('✓ Initial session active with 0 violations and is_frozen = false\n');

    // -------------------------------------------------------------------------
    // TEST 2: Single Departure Event = Exactly 1 Violation Count
    // -------------------------------------------------------------------------
    console.log('[TEST 2] Candidate triggers first security violation (TAB_SWITCH)...');
    const v1Res = await post('/api/session/heartbeat', {
      student_id: testStudentId,
      session_token: testToken,
      elapsed_seconds: 60,
      violation_type: 'TAB_SWITCH',
      violation_description: 'Candidate switched browser tab or minimized examination window.'
    });
    assert.strictEqual(v1Res.status, 200);
    assert.strictEqual(v1Res.body.violations_count, 1, 'First departure must yield exactly 1 violation');
    console.log(`✓ Violation count strictly incremented to 1 (Count: ${v1Res.body.violations_count})\n`);

    // -------------------------------------------------------------------------
    // TEST 3: Candidate returns from absence -> No duplicate violation logged
    // -------------------------------------------------------------------------
    console.log('[TEST 3] Candidate returns to window (heartbeat without new violation)...');
    const returnRes = await post('/api/session/heartbeat', {
      student_id: testStudentId,
      session_token: testToken,
      elapsed_seconds: 75 // 15 seconds absence deducted
    });
    assert.strictEqual(returnRes.status, 200);
    assert.strictEqual(returnRes.body.violations_count, 1, 'Returning from absence must NOT increment violation count');
    console.log(`✓ Violation count maintained strictly at 1 without double-counting\n`);

    // -------------------------------------------------------------------------
    // TEST 4: Second distinct departure = Exactly 2 Violation Counts
    // -------------------------------------------------------------------------
    console.log('[TEST 4] Candidate commits second distinct violation (FULLSCREEN_EXIT)...');
    const v2Res = await post('/api/session/heartbeat', {
      student_id: testStudentId,
      session_token: testToken,
      elapsed_seconds: 120,
      violation_type: 'FULLSCREEN_EXIT',
      violation_description: 'Candidate exited forced full-screen examination mode.'
    });
    assert.strictEqual(v2Res.status, 200);
    assert.strictEqual(v2Res.body.violations_count, 2, 'Second departure must yield exactly 2 violations');
    console.log(`✓ Violation count strictly incremented to 2 (Count: ${v2Res.body.violations_count})\n`);

    // -------------------------------------------------------------------------
    // TEST 5: Violations 3 and 4 -> Still active
    // -------------------------------------------------------------------------
    console.log('[TEST 5] Candidate commits 3rd and 4th security violations...');
    const v3Res = await post('/api/session/heartbeat', {
      student_id: testStudentId,
      session_token: testToken,
      elapsed_seconds: 150,
      violation_type: 'TAB_SWITCH',
      violation_description: '3rd violation: Switched tab.'
    });
    assert.strictEqual(v3Res.body.violations_count, 3);
    assert.strictEqual(v3Res.body.is_frozen, false);

    const v4Res = await post('/api/session/heartbeat', {
      student_id: testStudentId,
      session_token: testToken,
      elapsed_seconds: 180,
      violation_type: 'WINDOW_BLUR',
      violation_description: '4th violation: Lost window focus.'
    });
    assert.strictEqual(v4Res.body.violations_count, 4);
    assert.strictEqual(v4Res.body.is_frozen, false);
    console.log(`✓ 4 violations logged cleanly without premature freeze (Count: ${v4Res.body.violations_count})\n`);

    // -------------------------------------------------------------------------
    // TEST 6: 5th Violation -> AUTOMATIC EXAM TIMER FREEZE!
    // -------------------------------------------------------------------------
    console.log('[TEST 6] Candidate commits 5th violation -> STRICT 5-VIOLATION AUTO-FREEZE TRIGGER...');
    const v5Res = await post('/api/session/heartbeat', {
      student_id: testStudentId,
      session_token: testToken,
      elapsed_seconds: 210,
      violation_type: 'FULLSCREEN_EXIT',
      violation_description: '5th violation: Exited fullscreen. Auto-freeze limit reached.'
    });
    assert.strictEqual(v5Res.status, 200);
    assert.strictEqual(v5Res.body.violations_count, 5);
    assert.strictEqual(v5Res.body.is_frozen, true, 'Exam timer MUST auto-freeze at 5 violations');
    assert.strictEqual(v5Res.body.freeze_reason, 'violation_limit', 'Freeze reason must be violation_limit');
    assert.strictEqual(v5Res.body.status, 'FROZEN');
    console.log(`✓ EXAM AUTO-FROZEN ON 5TH VIOLATION (violations: ${v5Res.body.violations_count}, status: ${v5Res.body.status}, reason: ${v5Res.body.freeze_reason})\n`);

    // -------------------------------------------------------------------------
    // TEST 7: Teacher Unfreezes Candidate After 5 Violations (Penalty Deducted)
    // -------------------------------------------------------------------------
    console.log('[TEST 7] Teacher reviews student and unfreezes candidate (Frozen time counted & deducted)...');
    await new Promise(r => setTimeout(r, 1200));
    const unfreezeV5Res = await post('/api/teacher/unfreeze-session', {
      student_id: testStudentId
    });
    assert.strictEqual(unfreezeV5Res.status, 200);
    assert.strictEqual(unfreezeV5Res.body.status, 'ACTIVE');
    assert.strictEqual(unfreezeV5Res.body.is_frozen, false);
    assert.strictEqual(unfreezeV5Res.body.freeze_reason, 'violation_limit');
    assert.ok(unfreezeV5Res.body.deduct_seconds >= 1, '5-Violation freeze penalty: Elapsed waiting time MUST be counted and deducted from exam duration');
    console.log(`✓ Candidate 5-violation penalty verified: ${unfreezeV5Res.body.deduct_seconds}s waiting time counted & deducted from candidate exam time\n`);

    // Candidate continues working without new violations -> remains active
    const normalHeartbeatRes = await post('/api/session/heartbeat', {
      student_id: testStudentId,
      session_token: testToken,
      elapsed_seconds: 220
    });
    assert.strictEqual(normalHeartbeatRes.body.is_frozen, false);
    assert.strictEqual(normalHeartbeatRes.body.violations_count, 5);
    console.log('✓ Normal heartbeat continues smoothly without re-freezing candidate\n');

    // Candidate commits 6th violation -> Auto-freezes again!
    console.log('[TEST 7B] Candidate commits 6th violation -> Auto-freezes again...');
    const v6Res = await post('/api/session/heartbeat', {
      student_id: testStudentId,
      session_token: testToken,
      elapsed_seconds: 240,
      violation_type: 'TAB_SWITCH',
      violation_description: '6th violation: Post-unfreeze violation.'
    });
    assert.strictEqual(v6Res.body.violations_count, 6);
    assert.strictEqual(v6Res.body.is_frozen, true);
    assert.strictEqual(v6Res.body.freeze_reason, 'violation_limit');
    console.log('✓ Candidate properly re-frozen on subsequent violation 6\n');

    // Teacher unfreezes again
    await post('/api/teacher/unfreeze-session', { student_id: testStudentId });

    // -------------------------------------------------------------------------
    // TEST 8: Inactivity Auto-Freeze Trigger (15-Minute Zero Activity)
    // -------------------------------------------------------------------------
    console.log('[TEST 8] Candidate is inactive for 15 minutes -> Inactivity Auto-Freeze...');
    const freezeRes = await post('/api/session/heartbeat', {
      student_id: testStudentId,
      session_token: testToken,
      elapsed_seconds: 600, // 10 minutes used
      action: 'inactivity_freeze',
      violation_type: 'INACTIVITY_FREEZE',
      violation_description: 'Exam timer auto-frozen due to 15+ minutes of continuous zero activity.'
    });
    assert.strictEqual(freezeRes.status, 200);
    assert.strictEqual(freezeRes.body.is_frozen, true, 'Session must be frozen');
    assert.strictEqual(freezeRes.body.freeze_reason, 'inactivity');
    assert.strictEqual(freezeRes.body.status, 'FROZEN');
    console.log(`✓ Session successfully auto-frozen due to inactivity (status: ${freezeRes.body.status}, reason: ${freezeRes.body.freeze_reason})\n`);

    // -------------------------------------------------------------------------
    // TEST 9: Inactivity Penalty on Teacher Unfreeze (Elapsed wait time deducted)
    // -------------------------------------------------------------------------
    console.log('[TEST 9] Teacher unfreezes student after inactivity wait...');
    // Simulate elapsed wait time
    await new Promise(r => setTimeout(r, 1200));

    const unfreezeInactivityRes = await post('/api/teacher/unfreeze-session', {
      student_id: testStudentId
    });
    assert.strictEqual(unfreezeInactivityRes.status, 200);
    assert.strictEqual(unfreezeInactivityRes.body.freeze_reason, 'inactivity');
    assert.strictEqual(unfreezeInactivityRes.body.status, 'ACTIVE');
    assert.ok(unfreezeInactivityRes.body.deduct_seconds >= 1, 'Inactivity wait time must be counted/deducted');
    console.log(`✓ Inactivity policy applied: ${unfreezeInactivityRes.body.deduct_seconds}s waiting time counted against student duration\n`);

    // Student acknowledges unfreeze
    const ackRes = await post('/api/session/heartbeat', {
      student_id: testStudentId,
      session_token: testToken,
      action: 'ack_unfreeze'
    });
    assert.strictEqual(ackRes.body.is_frozen, false);
    assert.strictEqual(ackRes.body.deduct_seconds, 0, 'Deduction acknowledged and consumed');
    console.log('✓ Student acknowledged unfreeze and reset deduction flag\n');

    // -------------------------------------------------------------------------
    // TEST 10: Teacher Manual Freeze / Pause
    // -------------------------------------------------------------------------
    console.log('[TEST 10] Teacher manually pauses candidate exam timer...');
    const teacherFreezeRes = await post('/api/teacher/freeze-session', {
      student_id: testStudentId,
      reason: 'teacher_manual'
    });
    assert.strictEqual(teacherFreezeRes.status, 200);
    assert.strictEqual(teacherFreezeRes.body.session.status, 'FROZEN');
    assert.strictEqual(teacherFreezeRes.body.session.freeze_reason, 'teacher_manual');
    console.log(`✓ Teacher manual freeze recorded (status: ${teacherFreezeRes.body.session.status}, reason: ${teacherFreezeRes.body.session.freeze_reason})\n`);

    // Wait simulated teacher pause time
    await new Promise(r => setTimeout(r, 1200));

    // -------------------------------------------------------------------------
    // TEST 11: Teacher Unfreeze / Resume (ZERO TIME LOST)
    // -------------------------------------------------------------------------
    console.log('[TEST 11] Teacher resumes candidate timer (Zero Time Lost policy)...');
    const teacherUnfreezeRes = await post('/api/teacher/unfreeze-session', {
      student_id: testStudentId
    });
    assert.strictEqual(teacherUnfreezeRes.status, 200);
    assert.strictEqual(teacherUnfreezeRes.body.status, 'ACTIVE');
    assert.strictEqual(teacherUnfreezeRes.body.freeze_reason, 'teacher_manual');
    assert.strictEqual(teacherUnfreezeRes.body.deduct_seconds, 0, 'Teacher manual pause must have EXACTLY 0 deduction (Zero time lost!)');
    console.log(`✓ Teacher manual pause policy verified: Zero seconds deducted (deduct_seconds: ${teacherUnfreezeRes.body.deduct_seconds})!\n`);

    // -------------------------------------------------------------------------
    // Clean up test session
    // -------------------------------------------------------------------------
    await post('/api/teacher/release-session', { student_id: testStudentId });
    console.log(`✓ Cleaned up test session for ${testStudentId}\n`);

    console.log('🎉 ALL VIOLATION COUNTING & TIMER FREEZE TESTS PASSED SUCCESSFULLY! 🚀');
  } catch (err) {
    console.error('❌ Test failed:', err);
    // Attempt cleanup
    try { await post('/api/teacher/release-session', { student_id: testStudentId }); } catch (e) {}
    process.exit(1);
  }
}

runTests();

