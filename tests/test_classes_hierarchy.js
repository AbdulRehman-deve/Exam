const http = require('http');

function apiCall(endpoint, method = 'GET', data = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(endpoint, 'http://localhost:3000');
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: method,
      headers: { 'Content-Type': 'application/json' }
    };

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(body) });
        } catch (e) {
          resolve({ status: res.statusCode, text: body });
        }
      });
    });

    req.on('error', reject);
    if (data) req.write(JSON.stringify(data));
    req.end();
  });
}

async function runHierarchyTests() {
  console.log('================================================================');
  console.log('🏫 STARTING ACADEMIC CLASSES & SESSIONS HIERARCHY TEST SUITE');
  console.log('================================================================\n');

  let passed = 0;
  let total = 0;

  // Pre-seed a test subject with a class for hierarchy verification
  const preSubjRes = await apiCall('/api/lab-subjects/save', 'POST', {
    code: 'TEST-HIER-SUBJ',
    name: 'Hierarchy Verification Subject',
    classes: [
      { id: 'CLS-HIER-PRE', name: 'HIER-PRE-1A', session: '2024-2028', semester: 'Semester 4', degree: 'BS Computer Science', join_code: 'HIER-PRE-CODE' }
    ]
  });

  // TEST 1: Verify /api/subjects returns subjects with classes having sessions
  total++;
  try {
    process.stdout.write('[TEST 1] GET /api/subjects returns subjects with classes & academic sessions... ');
    const res = await apiCall('/api/subjects');
    if (res.status === 200 && res.data.success && Array.isArray(res.data.lab_subjects)) {
      const hasClasses = res.data.lab_subjects.some(s => (s.classes || []).length > 0);
      const hasSessions = res.data.lab_subjects.some(s => (s.classes || []).some(c => c.session && c.session.includes('202')));
      if (hasClasses && hasSessions) {
        console.log('✅ PASSED');
        passed++;
      } else {
        console.log('❌ FAILED: classes or session strings missing');
      }
    } else {
      console.log(`❌ FAILED: Status ${res.status}`);
    }
  } catch (err) {
    console.log(`❌ ERROR: ${err.message}`);
  }

  // TEST 2: Create a new Academic Class with a cohort session (e.g. 2025-29)
  total++;
  const testClassName = `BSAI-6Z-${Date.now().toString().slice(-4)}`;
  const testSession = '2025-29';
  try {
    process.stdout.write(`[TEST 2] POST /api/lab-classes/save: Create Class "${testClassName}" with Session "${testSession}"... `);
    const res = await apiCall('/api/lab-classes/save', 'POST', {
      name: testClassName,
      session: testSession,
      semester: 'Semester 6',
      degree: 'BS Artificial Intelligence'
    });

    if (res.status === 200 && res.data.success) {
      // Verify it appears in GET /api/subjects
      const verifyRes = await apiCall('/api/subjects');
      const foundInSubjects = (verifyRes.data.lab_subjects || []).some(s =>
        (s.classes || []).some(c => c.name === testClassName && c.session === testSession)
      );

      if (foundInSubjects) {
        console.log('✅ PASSED');
        passed++;
      } else {
        console.log('❌ FAILED: Class with session not found in subjects');
      }
    } else {
      console.log(`❌ FAILED: Status ${res.status}, msg: ${res.data?.message}`);
    }
  } catch (err) {
    console.log(`❌ ERROR: ${err.message}`);
  }

  // TEST 3: Update session of the class to 2025-2029
  total++;
  const updatedSession = '2025-2029';
  try {
    process.stdout.write(`[TEST 3] POST /api/lab-classes/save: Update Session to "${updatedSession}"... `);
    const res = await apiCall('/api/lab-classes/save', 'POST', {
      name: testClassName,
      session: updatedSession,
      semester: 'Semester 6',
      degree: 'BS Artificial Intelligence'
    });

    if (res.status === 200 && res.data.success) {
      const verifyRes = await apiCall('/api/subjects');
      const verified = (verifyRes.data.lab_subjects || []).some(s =>
        (s.classes || []).some(c => c.name === testClassName && c.session === updatedSession)
      );
      if (verified) {
        console.log('✅ PASSED');
        passed++;
      } else {
        console.log('❌ FAILED: Session was not updated');
      }
    } else {
      console.log(`❌ FAILED: Status ${res.status}`);
    }
  } catch (err) {
    console.log(`❌ ERROR: ${err.message}`);
  }

  // TEST 4: Delete the test class
  total++;
  try {
    process.stdout.write(`[TEST 4] POST /api/lab-classes/delete: Delete Class "${testClassName}"... `);
    const res = await apiCall('/api/lab-classes/delete', 'POST', { name: testClassName });
    if (res.status === 200 && res.data.success) {
      const verifyRes = await apiCall('/api/subjects');
      const stillPresent = (verifyRes.data.lab_subjects || []).some(s =>
        (s.classes || []).some(c => c.name === testClassName)
      );
      if (!stillPresent) {
        console.log('✅ PASSED');
        passed++;
      } else {
        console.log('❌ FAILED: Class still present after deletion');
      }
    } else {
      console.log(`❌ FAILED: Status ${res.status}`);
    }
  } catch (err) {
    console.log(`❌ ERROR: ${err.message}`);
  }

  // Clean up pre-seeded test subject and class
  try {
    await apiCall('/api/lab-classes/delete', 'POST', { class_id: 'CLS-HIER-PRE', name: 'HIER-PRE-1A' });
    if (preSubjRes?.data?.subject?.id) {
      await apiCall('/api/lab-subjects/delete', 'POST', { id: preSubjRes.data.subject.id });
    }
  } catch (e) {}

  console.log('\n================================================================');
  console.log(`🏁 HIERARCHY TEST SUITE: ${passed} / ${total} TESTS PASSED (${Math.round((passed / total) * 100)}%)`);
  console.log('================================================================\n');

  if (passed !== total) process.exit(1);
}

runHierarchyTests();

