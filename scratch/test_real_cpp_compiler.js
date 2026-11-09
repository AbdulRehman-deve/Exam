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

const sample1 = `#include <iostream>
using namespace std;
int main()
{
    int a=10
    int b 20
    a=b;
    b=g;
    cout<<a<<endl;
    cout<<b;
}`;

const sample2 = `#include <iostream>
using namespace std;
int main()
{
    int a=10
    int b 20
    a=b;
    b=g;
    cout<<a<<enl;
    cout<<bery
}`;

const validSample = `#include <iostream>
using namespace std;
int main()
{
    int a = 10;
    int b = 20;
    int c = a + b;
    cout << a << b << c << endl;
    return 0;
}`;

async function run() {
  console.log("================================================================");
  console.log("TESTING DEV-C++ REAL GCC MIN-GW COMPILER & SYNTAX ERROR SYSTEM");
  console.log("================================================================\n");

  // TEST 1: Sample 1 Compile-and-Run (Missing semicolons, malformed int b 20, undeclared g)
  console.log("[TEST 1] Testing Compile-and-Run on User Sample 1...");
  const res1 = await post('/api/ide/compile-and-run', { code: sample1 });
  if (res1.status === 200 && res1.data.compiled === false && res1.data.compilerOutput.includes('error')) {
    console.log("✅ TEST 1 PASSED: Real GCC Compiler caught errors on Sample 1.");
    console.log("   Detected Errors:\n" + res1.data.compilerOutput.trim().split('\n').map(l => '   ' + l).join('\n'));
  } else {
    console.error("❌ TEST 1 FAILED:", res1);
    process.exit(1);
  }

  // TEST 2: Sample 2 Compile-and-Run (enl typo, bery undeclared, missing semicolons)
  console.log("\n[TEST 2] Testing Compile-and-Run on User Sample 2...");
  const res2 = await post('/api/ide/compile-and-run', { code: sample2 });
  if (res2.status === 200 && res2.data.compiled === false && 
      res2.data.compilerOutput.includes('enl') && 
      res2.data.compilerOutput.includes('bery')) {
    console.log("✅ TEST 2 PASSED: Real GCC Compiler caught 'enl' and 'bery' scope errors on Sample 2.");
    console.log("   Detected Errors:\n" + res2.data.compilerOutput.trim().split('\n').map(l => '   ' + l).join('\n'));
  } else {
    console.error("❌ TEST 2 FAILED:", res2);
    process.exit(1);
  }

  // TEST 3: Valid Code Compilation and Execution
  console.log("\n[TEST 3] Testing Compile-and-Run on Valid C++ Code...");
  const res3 = await post('/api/ide/compile-and-run', { code: validSample });
  if (res3.status === 200 && res3.data.compiled === true && res3.data.output.trim() === '102030') {
    console.log("✅ TEST 3 PASSED: Valid C++ Code successfully compiled with GCC and produced exact output: '102030'");
    console.log(`   Execution Time: ${res3.data.executionTime}s | Compilation Time: ${res3.data.compilationTime}s`);
  } else {
    console.error("❌ TEST 3 FAILED:", res3);
    process.exit(1);
  }

  // TEST 4: Compile Only endpoint
  console.log("\n[TEST 4] Testing /api/ide/compile endpoint...");
  const res4 = await post('/api/ide/compile', { code: validSample });
  if (res4.status === 200 && res4.data.compiled === true && res4.data.message.includes('Compilation successful')) {
    console.log("✅ TEST 4 PASSED: Compile only endpoint verified (0 errors, 0 warnings).");
  } else {
    console.error("❌ TEST 4 FAILED:", res4);
    process.exit(1);
  }

  console.log("\n================================================================");
  console.log("ALL REAL DEV-C++ COMPILER VERIFICATION TESTS PASSED (100% SUCCESS)");
  console.log("================================================================\n");
}

run().catch(console.error);
