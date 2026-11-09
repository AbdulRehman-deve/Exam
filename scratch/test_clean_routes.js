const http = require('http');

function get(path) {
  return new Promise((resolve, reject) => {
    http.get({
      hostname: 'localhost',
      port: 3000,
      path: path
    }, res => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          bodySnippet: body.substring(0, 300)
        });
      });
    }).on('error', reject);
  });
}

async function testRoutes() {
  console.log("================================================================");
  console.log("TESTING DEDICATED CLEAN /student AND /teacher ROUTES");
  console.log("================================================================");

  // Test 1: GET / (Should redirect 302 to /student)
  const rootRes = await get('/');
  console.log(`[ROUTE 1] GET / -> HTTP Status: ${rootRes.statusCode}, Location: ${rootRes.headers.location}`);
  if (rootRes.statusCode === 302 && rootRes.headers.location === '/student') {
    console.log("✅ TEST 1 PASSED: Root / strictly redirects to /student");
  } else {
    console.error("❌ TEST 1 FAILED:", rootRes);
    process.exit(1);
  }

  // Test 2: GET /student (Should serve student_portal.html)
  const studentRes = await get('/student');
  console.log(`[ROUTE 2] GET /student -> HTTP Status: ${studentRes.statusCode}`);
  if (studentRes.statusCode === 200 && studentRes.bodySnippet.includes('Student Examination Portal')) {
    console.log("✅ TEST 2 PASSED: /student serves Student Examination Portal cleanly");
  } else {
    console.error("❌ TEST 2 FAILED:", studentRes);
    process.exit(1);
  }

  // Test 3: GET /teacher (Should serve teacher_portal.html)
  const teacherRes = await get('/teacher');
  console.log(`[ROUTE 3] GET /teacher -> HTTP Status: ${teacherRes.statusCode}`);
  if (teacherRes.statusCode === 200 && (teacherRes.bodySnippet.includes('Teacher Assessment') || teacherRes.bodySnippet.includes('Faculty Assessment'))) {
    console.log("✅ TEST 3 PASSED: /teacher serves Teacher Command Center cleanly");
  } else {
    console.error("❌ TEST 3 FAILED:", teacherRes);
    process.exit(1);
  }

  console.log("================================================================");
  console.log("ALL CLEAN ROUTING TESTS PASSED (100% SUCCESS)");
  console.log("================================================================");
}

testRoutes().catch(console.error);
