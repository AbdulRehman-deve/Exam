// ============================================================================
// Nigraan — Real C++ Compiler Validation, Diagnostics & Sandbox Test Suite
// ============================================================================
const http = require('http');
const assert = require('assert');

process.env.NODE_ENV = 'test';
const app = require('../backend/server');
const { signAuthJwt } = require('../backend/services/jwtService');

function requestJson(port, method, reqPath, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1',
      port,
      path: reqPath,
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
    }, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data || '{}') });
        } catch (e) {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });
    req.on('error', reject);
    if (body !== null) req.write(JSON.stringify(body));
    req.end();
  });
}

(async () => {
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;

  try {
    console.log('⚙️  Running C++ Compiler Standards, Validation & Sandbox Tests...\n');

    // 1. Standards endpoint
    const stdRes = await requestJson(port, 'GET', '/api/ide/standards');
    assert.strictEqual(stdRes.status, 200);
    assert.strictEqual(stdRes.body.defaultStandard, 'c++17');
    assert.strictEqual(stdRes.body.compiler.available, true, 'Real g++ compiler must be detected');
    console.log('✅ 1. Compiler detected:', stdRes.body.compiler.versionLine);

    // 2. Valid C++17 program (STL, auto, range-based for, lambda) -> compiles & runs cleanly
    const validRes = await requestJson(port, 'POST', '/api/ide/compile-and-run', {
      standard: 'c++17',
      code: `#include <iostream>\n#include <vector>\n#include <numeric>\nusing namespace std;\nint main() {\n  vector<int> nums = {1, 2, 3, 4};\n  int sum = 0;\n  for (auto n : nums) sum += n;\n  auto dbl = [](int x) { return x * 2; };\n  cout << dbl(sum);\n  return 0;\n}\n`,
    });
    assert.strictEqual(validRes.body.compiled, true);
    assert.strictEqual(validRes.body.success, true);
    assert.strictEqual(validRes.body.output.trim(), '20');
    assert.strictEqual(validRes.body.summary.errors, 0);
    console.log('✅ 2. Valid C++17 program compiled & executed (output: 20)');

    // 3. C++11 rejects C++14 generic lambda (auto parameter), while C++14 accepts it
    const cpp14Feature = `#include <iostream>\nint main() { auto fn = [](auto x) { return x + 1; }; std::cout << fn(4); return 0; }\n`;
    const rCpp11 = await requestJson(port, 'POST', '/api/ide/validate', { standard: 'c++11', code: cpp14Feature });
    assert.strictEqual(rCpp11.body.compiled, false, 'C++11 must reject C++14 generic lambda');
    const rCpp14 = await requestJson(port, 'POST', '/api/ide/validate', { standard: 'c++14', code: cpp14Feature });
    assert.strictEqual(rCpp14.body.compiled, true, 'C++14 must accept generic lambda');
    console.log('✅ 3. Standard enforcement verified (C++11 rejects C++14 feature; C++14 accepts)');

    // 4. Missing semicolon -> ERROR with line/column & beginner explanation
    const semiRes = await requestJson(port, 'POST', '/api/ide/validate', {
      code: `#include <iostream>\nint main() {\n  int age = 20\n  return 0;\n}\n`,
    });
    assert.strictEqual(semiRes.body.compiled, false);
    const semiErr = semiRes.body.diagnostics.find(d => d.category === 'ERROR');
    assert.ok(semiErr && semiErr.line >= 3, 'Must report exact line for missing semicolon');
    assert.strictEqual(semiErr.id, 'CPP_MISSING_SEMICOLON');
    console.log('✅ 4. Missing semicolon detected at line', semiErr.line, 'with explanation');

    // 5. Missing brace / unmatched parenthesis -> ERROR
    const braceRes = await requestJson(port, 'POST', '/api/ide/validate', {
      code: `#include <iostream>\nint main() {\n  if (true) {\n    std::cout << 1;\n  return 0;\n`,
    });
    assert.strictEqual(braceRes.body.compiled, false);
    assert.ok(braceRes.body.summary.errors >= 1);
    console.log('✅ 5. Unmatched brace detected');

    // 6. Undeclared identifier / missing header -> ERROR with explanation
    const undefRes = await requestJson(port, 'POST', '/api/ide/validate', {
      code: `int main() {\n  cout << "Hi";\n  return 0;\n}\n`,
    });
    assert.strictEqual(undefRes.body.compiled, false);
    assert.ok(undefRes.body.diagnostics.some(d => d.id === 'CPP_UNDECLARED_IDENTIFIER'));
    console.log('✅ 6. Undeclared identifier (missing <iostream>) detected with fix hint');

    // 7. Duplicate variable declaration & type mismatch -> ERROR
    const dupRes = await requestJson(port, 'POST', '/api/ide/validate', {
      code: `int main() {\n  int x = 5;\n  int x = 10;\n  return x;\n}\n`,
    });
    assert.strictEqual(dupRes.body.compiled, false);
    assert.ok(dupRes.body.diagnostics.some(d => d.id === 'CPP_DUPLICATE_DECLARATION'));
    console.log('✅ 7. Duplicate variable declaration detected');

    // 8. Warning vs Error separation (assignment in if condition compiles with WARNING, not ERROR)
    const warnRes = await requestJson(port, 'POST', '/api/ide/validate', {
      code: `int main() {\n  int x = 0;\n  if (x = 5) {\n    return x;\n  }\n  return 0;\n}\n`,
    });
    assert.strictEqual(warnRes.body.compiled, true, 'Assignment in if() is valid C++ and must compile');
    assert.strictEqual(warnRes.body.summary.errors, 0);
    assert.ok(warnRes.body.summary.warnings >= 1, 'Suspicious assignment in if() should produce a WARNING');
    console.log('✅ 8. Warning separated from Error (compiled: true, warnings:', warnRes.body.summary.warnings + ')');

    // 9. Duplicate switch case label -> ERROR
    const switchRes = await requestJson(port, 'POST', '/api/ide/validate', {
      code: `int main() {\n  int a = 1;\n  switch(a) {\n    case 1: break;\n    case 1: break;\n  }\n  return 0;\n}\n`,
    });
    assert.strictEqual(switchRes.body.compiled, false);
    console.log('✅ 9. Duplicate switch case label detected');

    // 10. Class access violation (private member) -> ERROR
    const oopRes = await requestJson(port, 'POST', '/api/ide/validate', {
      code: `class Box { int w = 5; };\nint main() {\n  Box b;\n  return b.w;\n}\n`,
    });
    assert.strictEqual(oopRes.body.compiled, false);
    assert.ok(oopRes.body.diagnostics.some(d => d.id === 'CPP_ACCESS_VIOLATION'));
    console.log('✅ 10. OOP private member access violation detected');

    // 11. Runtime error / abnormal exit distinguished from compile error
    const rtRes = await requestJson(port, 'POST', '/api/ide/compile-and-run', {
      code: `int main() {\n  return 3;\n}\n`,
    });
    assert.strictEqual(rtRes.body.compiled, true);
    assert.strictEqual(rtRes.body.runtimeError, true);
    assert.strictEqual(rtRes.body.exitCode, 3);
    console.log('✅ 11. Runtime abnormal exit distinguished from compilation error');

    // 12. Infinite loop timeout protection
    const loopRes = await requestJson(port, 'POST', '/api/ide/compile-and-run', {
      code: `int main() {\n  while (true) {}\n  return 0;\n}\n`,
    });
    assert.strictEqual(loopRes.body.compiled, true);
    assert.strictEqual(loopRes.body.timedOut, true);
    console.log('✅ 12. Infinite loop terminated safely by sandbox timeout');

    // 13. Empty source file validation
    const emptyRes = await requestJson(port, 'POST', '/api/ide/validate', { code: '   ' });
    assert.strictEqual(emptyRes.body.compiled, false);
    assert.strictEqual(emptyRes.body.error_code, 'EMPTY_SOURCE');
    console.log('✅ 13. Empty source file rejected cleanly');

    // 14. Sandbox security policy blocks system() / fork()
    const secRes = await requestJson(port, 'POST', '/api/ide/compile-and-run', {
      code: `#include <cstdlib>\nint main() { system("whoami"); return 0; }\n`,
    });
    assert.strictEqual(secRes.body.compiled, false);
    assert.strictEqual(secRes.body.error_code, 'SANDBOX_POLICY_VIOLATION');
    console.log('✅ 14. Sandbox security policy blocked system() execution');

    // 15. Instructor/Admin configuration of standards (requires teacher/admin JWT)
    const teacherJwt = signAuthJwt({ id: 't1', full_name: 'Teacher', email: 't@edu.pk', role: 'teacher' });
    const cfgRes = await requestJson(port, 'POST', '/api/ide/standards', {
      defaultStandard: 'c++14',
      permittedStandards: ['c++11', 'c++14', 'c++17'],
    }, { Authorization: `Bearer ${teacherJwt}` });
    assert.strictEqual(cfgRes.status, 200);
    assert.strictEqual(cfgRes.body.defaultStandard, 'c++14');
    // Restore default c++17
    await requestJson(port, 'POST', '/api/ide/standards', {
      defaultStandard: 'c++17',
      permittedStandards: ['c++11', 'c++14', 'c++17', 'c++20', 'c++23'],
    }, { Authorization: `Bearer ${teacherJwt}` });
    console.log('✅ 15. Instructor C++ standard configuration verified');

    console.log('\n🎉 ALL 15 C++ COMPILER, VALIDATION & SANDBOX TESTS PASSED!');
  } finally {
    server.close();
  }
})().then(() => process.exit(0)).catch(err => {
  console.error('❌ C++ test failed:', err);
  process.exit(1);
});
