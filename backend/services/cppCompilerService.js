// ============================================================================
// Nigraan — Standards-Compliant C++ Compiler, Diagnostic & Sandbox Service
// Uses real GCC (g++) / Clang (clang++) diagnostics — never fabricates errors
// ============================================================================
const fs = require('fs');
const path = require('path');
const { execFile, execSync } = require('child_process');

const SUPPORTED_STANDARDS = ['c++11', 'c++14', 'c++17', 'c++20', 'c++23'];
const MAX_SOURCE_BYTES = 256 * 1024; // 256 KB limit
const DEFAULT_COMPILE_TIMEOUT_MS = 10000;
const DEFAULT_EXEC_TIMEOUT_MS = 4000;
const MAX_OUTPUT_BYTES = 512 * 1024;

// Mutable instructor/admin standard configuration
const compilerConfigState = {
  defaultStandard: SUPPORTED_STANDARDS.includes(String(process.env.CPP_DEFAULT_STANDARD || '').toLowerCase())
    ? String(process.env.CPP_DEFAULT_STANDARD).toLowerCase()
    : 'c++17',
  permittedStandards: [...SUPPORTED_STANDARDS],
};

let cachedCompilerInfo = null;

function locateCompilerBinary() {
  if (cachedCompilerInfo) return cachedCompilerInfo;

  const candidates = [
    { name: 'g++', bin: 'C:\\MinGW\\bin\\g++.exe' },
    { name: 'g++', bin: 'C:\\msys64\\ucrt64\\bin\\g++.exe' },
    { name: 'g++', bin: 'g++' },
    { name: 'clang++', bin: 'clang++' },
  ];

  for (const cand of candidates) {
    try {
      if (cand.bin.includes('\\') || cand.bin.includes('/')) {
        if (!fs.existsSync(cand.bin)) continue;
      } else {
        execSync(process.platform === 'win32' ? `where.exe ${cand.bin}` : `which ${cand.bin}`, { stdio: 'pipe' });
      }

      let versionStr = '';
      try {
        versionStr = execSync(`"${cand.bin}" --version`, { stdio: 'pipe', encoding: 'utf8' }).split(/\r?\n/)[0] || '';
      } catch (_) {}

      const verMatch = versionStr.match(/(\d+)\.(\d+)(?:\.(\d+))?/);
      const majorVersion = verMatch ? parseInt(verMatch[1], 10) : 0;

      // GCC >= 10 supports c++20, >= 11 supports c++23; GCC 6.x supports c++11, c++14, c++17 (c++1z)
      const supportedFlags = ['c++11', 'c++14', 'c++17'];
      if (majorVersion >= 10 || cand.name === 'clang++') supportedFlags.push('c++20');
      if (majorVersion >= 11 || cand.name === 'clang++') supportedFlags.push('c++23');

      cachedCompilerInfo = {
        available: true,
        name: cand.name,
        path: cand.bin,
        versionLine: versionStr.trim(),
        majorVersion,
        supportedStandards: supportedFlags,
      };
      return cachedCompilerInfo;
    } catch (_) {}
  }

  cachedCompilerInfo = {
    available: false,
    name: null,
    path: null,
    versionLine: '',
    majorVersion: 0,
    supportedStandards: [],
  };
  return cachedCompilerInfo;
}

function getCompilerConfiguration() {
  const compiler = locateCompilerBinary();
  return {
    defaultStandard: compilerConfigState.defaultStandard,
    permittedStandards: [...compilerConfigState.permittedStandards],
    allStandards: [...SUPPORTED_STANDARDS],
    compiler,
  };
}

function updateCompilerConfiguration({ defaultStandard, permittedStandards } = {}) {
  if (Array.isArray(permittedStandards) && permittedStandards.length > 0) {
    const valid = permittedStandards
      .map(s => String(s || '').trim().toLowerCase())
      .filter(s => SUPPORTED_STANDARDS.includes(s));
    if (valid.length > 0) {
      compilerConfigState.permittedStandards = [...new Set(valid)];
    }
  }
  if (defaultStandard) {
    const norm = String(defaultStandard).trim().toLowerCase();
    if (SUPPORTED_STANDARDS.includes(norm) && compilerConfigState.permittedStandards.includes(norm)) {
      compilerConfigState.defaultStandard = norm;
    }
  }
  return getCompilerConfiguration();
}

/**
 * Checks untrusted student C++ code for dangerous OS/fork-bomb/shell constructs
 * before compiling or executing on the server.
 */
function checkCodeExecutionSafety(code) {
  const src = String(code || '');
  if (!src.trim()) {
    return {
      safe: false,
      error_code: 'EMPTY_SOURCE',
      message: 'Source file is empty. Please write a C++ program before compiling.',
    };
  }
  if (Buffer.byteLength(src, 'utf8') > MAX_SOURCE_BYTES) {
    return {
      safe: false,
      error_code: 'SOURCE_TOO_LARGE',
      message: `Source code exceeds the ${MAX_SOURCE_BYTES / 1024} KB limit.`,
    };
  }

  const forbiddenPatterns = [
    { regex: /\bsystem\s*\(/, reason: 'system() shell command execution is blocked in the sandbox.' },
    { regex: /\bpopen\s*\(/, reason: 'popen() process spawning is blocked in the sandbox.' },
    { regex: /\bfork\s*\(/, reason: 'fork() process creation is blocked to prevent fork bombs.' },
    { regex: /\b(execl|execlp|execle|execv|execvp|execve)\s*\(/, reason: 'exec*() process replacement is blocked in the sandbox.' },
    { regex: /\b(ShellExecute|CreateProcess|WinExec)\s*\(/i, reason: 'Windows process spawning APIs are blocked in the sandbox.' },
  ];

  for (const rule of forbiddenPatterns) {
    if (rule.regex.test(src)) {
      return {
        safe: false,
        error_code: 'SANDBOX_POLICY_VIOLATION',
        message: `Sandbox Security Policy: ${rule.reason}`,
      };
    }
  }

  return { safe: true };
}

/**
 * Maps a real GCC/Clang diagnostic message into a student-friendly explanation,
 * fix suggestion, corrected example, and official documentation reference.
 */
function enrichDiagnostic(diag, sourceLines) {
  const msg = String(diag.message || '');
  const lineText = (diag.line > 0 && sourceLines[diag.line - 1] !== undefined)
    ? sourceLines[diag.line - 1]
    : '';

  const base = {
    id: 'CPP_COMPILER_DIAGNOSTIC',
    category: diag.category, // ERROR | WARNING | NOTE | STYLE
    title: diag.category === 'ERROR' ? 'Compilation Error' : diag.category === 'WARNING' ? 'Compiler Warning' : 'Compiler Note',
    line: diag.line,
    column: diag.column,
    codeSnippet: lineText.trimEnd(),
    rawMessage: msg,
    explanation: msg,
    why: 'The C++ compiler reported a language rule violation or potential issue at this location.',
    howToFix: 'Review the indicated line and column against standard C++ syntax and types.',
    correctedExample: '',
    docUrl: 'https://en.cppreference.com/w/',
  };

  if (/expected\s*(?:','\s*or\s*)?';'\s*before/i.test(msg)) {
    return {
      ...base,
      id: 'CPP_MISSING_SEMICOLON',
      title: 'Missing Semicolon',
      explanation: 'You forgot to put a semicolon (;) at the end of a statement or declaration.',
      why: 'In C++, every statement, variable declaration, and class/struct definition must end with a semicolon.',
      howToFix: 'Add a semicolon (;) at the end of the previous statement.',
      correctedExample: 'int age = 20;',
      docUrl: 'https://en.cppreference.com/w/cpp/language/statements',
    };
  }

  if (/expected\s*['"\)\}\]]/i.test(msg) || /unterminated/i.test(msg)) {
    return {
      ...base,
      id: 'CPP_UNMATCHED_DELIMITER',
      title: 'Missing Bracket, Brace, or Parenthesis',
      explanation: 'An opening "(", "{", "[", or quote does not have a matching closing symbol.',
      why: 'Every block, condition, array subscript, and string literal must be properly closed.',
      howToFix: 'Check that all parentheses (), braces {}, and brackets [] are paired.',
      correctedExample: 'if (x > 0) {\n    cout << x;\n}',
      docUrl: 'https://en.cppreference.com/w/cpp/language/statements',
    };
  }

  if (/was not declared in this scope/i.test(msg)) {
    const idMatch = msg.match(/'([^']+)'/);
    const sym = idMatch ? idMatch[1] : 'identifier';
    const isStdIo = ['cout', 'cin', 'endl', 'cerr', 'string', 'vector'].includes(sym);
    return {
      ...base,
      id: 'CPP_UNDECLARED_IDENTIFIER',
      title: `Undeclared Identifier '${sym}'`,
      explanation: isStdIo
        ? `The compiler cannot recognize '${sym}' because the required header or 'std::' namespace is missing.`
        : `The variable, function, or type '${sym}' is used before it was declared in this scope.`,
      why: 'C++ requires every variable, function, and standard library symbol to be declared or included before use.',
      howToFix: isStdIo
        ? `Include the appropriate header (such as #include <iostream> or #include <string>) and use std::${sym} or 'using namespace std;'.`
        : `Declare '${sym}' before using it, or check for spelling/case typos.`,
      correctedExample: isStdIo ? '#include <iostream>\nusing namespace std;\ncout << "Hello";' : `int ${sym} = 0;`,
      docUrl: 'https://en.cppreference.com/w/cpp/language/scope',
    };
  }

  if (/No such file or directory/i.test(msg)) {
    return {
      ...base,
      id: 'CPP_MISSING_HEADER',
      title: 'Header File Not Found',
      explanation: 'The #include directive references a header file that could not be found.',
      why: 'Standard headers use angle brackets like <iostream> and must be spelled accurately.',
      howToFix: 'Check the header name spelling (e.g. #include <iostream>, #include <vector>, #include <fstream>).',
      correctedExample: '#include <iostream>',
      docUrl: 'https://en.cppreference.com/w/cpp/preprocessor/include',
    };
  }

  if (/redeclaration|redefinition|previously declared/i.test(msg)) {
    return {
      ...base,
      id: 'CPP_DUPLICATE_DECLARATION',
      title: 'Duplicate Declaration / Redefinition',
      explanation: 'This variable or function has already been declared in the same scope.',
      why: 'C++ does not allow two variables with the same name in the same block scope.',
      howToFix: 'Rename one of the variables or assign a new value without repeating the data type.',
      correctedExample: 'int x = 5;\nx = 10; // assign without repeating int',
      docUrl: 'https://en.cppreference.com/w/cpp/language/declarations',
    };
  }

  if (/comparison between signed and unsigned/i.test(msg)) {
    return {
      ...base,
      id: 'CPP_SIGNED_UNSIGNED_COMPARISON',
      title: 'Signed/Unsigned Comparison',
      explanation: 'You are comparing a signed integer (like int) with an unsigned integer (like size_t or vector::size()).',
      why: 'Negative signed values convert to very large unsigned values during comparison, causing subtle bugs.',
      howToFix: 'Use size_t for loop indices comparing against .size(), or cast explicitly when safe.',
      correctedExample: 'for (size_t i = 0; i < vec.size(); ++i) { ... }',
      docUrl: 'https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#es100-dont-mix-signed-and-unsigned-arithmetic',
    };
  }

  if (/division by zero/i.test(msg)) {
    return {
      ...base,
      id: 'CPP_DIVISION_BY_ZERO',
      title: 'Division or Modulo by Zero',
      explanation: 'The code attempts to divide or take modulo (%) by zero, which is undefined behavior in C++.',
      why: 'Dividing or taking remainder by 0 can crash the program at runtime (SIGFPE).',
      howToFix: 'Ensure the divisor is non-zero before performing / or %.',
      correctedExample: 'if (divisor != 0) {\n    result = value / divisor;\n}',
      docUrl: 'https://en.cppreference.com/w/cpp/language/operator_arithmetic',
    };
  }

  if (/control reaches end of non-void function|return-type/i.test(msg)) {
    return {
      ...base,
      id: 'CPP_MISSING_RETURN',
      title: 'Missing Return Statement',
      explanation: 'A function declared with a non-void return type (like int or double) can finish without returning a value.',
      why: 'Every execution path in a non-void function must return a value of the declared type.',
      howToFix: 'Add a return statement on all code paths (or change the return type to void if no value is returned).',
      correctedExample: 'int add(int a, int b) {\n    return a + b;\n}',
      docUrl: 'https://en.cppreference.com/w/cpp/language/return',
    };
  }

  if (/is used uninitialized|may be used uninitialized/i.test(msg)) {
    return {
      ...base,
      id: 'CPP_UNINITIALIZED_VARIABLE',
      title: 'Uninitialized Variable Used',
      explanation: 'A variable is read before it has been assigned a starting value.',
      why: 'Reading an uninitialized local variable in C++ produces indeterminate garbage values (undefined behavior).',
      howToFix: 'Initialize the variable when declaring it (e.g. int sum = 0;).',
      correctedExample: 'int sum = 0;',
      docUrl: 'https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#es20-always-initialize-an-object',
    };
  }

  if (/is private within this context|is protected within this context/i.test(msg)) {
    return {
      ...base,
      id: 'CPP_ACCESS_VIOLATION',
      title: 'Class Member Access Violation',
      explanation: 'You are trying to access a private or protected class member from outside the class.',
      why: 'Private members are encapsulated and only accessible inside the class or its friends.',
      howToFix: 'Use a public getter/setter method or mark the member public if appropriate.',
      correctedExample: 'class Box {\npublic:\n    int getWidth() const { return width; }\nprivate:\n    int width = 0;\n};',
      docUrl: 'https://en.cppreference.com/w/cpp/language/access',
    };
  }

  if (/assignment.*truth value|suggest parentheses around assignment/i.test(msg)) {
    return {
      ...base,
      id: 'CPP_ASSIGNMENT_IN_CONDITION',
      title: 'Assignment Used Inside Condition',
      explanation: 'You used "=" (assignment) inside an if/while condition. If you meant to compare values, use "==".',
      why: 'Single "=" assigns a value rather than checking equality, though C++ allows it if parenthesized.',
      howToFix: 'Use "==" for equality comparison, or wrap intentional assignment in extra parentheses ((x = val)).',
      correctedExample: 'if (x == 5) { ... }',
      docUrl: 'https://en.cppreference.com/w/cpp/language/operator_comparison',
    };
  }

  if (/conversion to .* from .* may alter its value/i.test(msg)) {
    return {
      ...base,
      id: 'CPP_NARROWING_CONVERSION',
      title: 'Implicit Narrowing Type Conversion',
      explanation: 'Converting a larger or floating-point type into a smaller integer type may lose precision or sign.',
      why: 'Assigning e.g. double to int truncates the fractional part.',
      howToFix: 'Use matching types or an explicit static_cast<TargetType>(value) when truncation is intentional.',
      correctedExample: 'int whole = static_cast<int>(decimalValue);',
      docUrl: 'https://en.cppreference.com/w/cpp/language/implicit_conversion',
    };
  }

  if (/unused variable|unused parameter/i.test(msg)) {
    return {
      ...base,
      id: 'CPP_UNUSED_VARIABLE',
      title: 'Unused Variable or Parameter',
      explanation: 'This variable or parameter is declared but never used.',
      why: 'Unused variables can indicate a typo or leftover dead code.',
      howToFix: 'Use the variable in your logic or remove it if unnecessary.',
      docUrl: 'https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines',
    };
  }

  if (/invalid conversion|cannot convert|no matching function/i.test(msg)) {
    return {
      ...base,
      id: 'CPP_TYPE_MISMATCH',
      title: 'Type Mismatch / No Matching Function',
      explanation: 'The value or argument types do not match what the variable or function expects.',
      why: 'C++ is strongly typed and checks parameter and assignment compatibility at compile time.',
      howToFix: 'Pass arguments matching the declared parameter types or convert them explicitly.',
      docUrl: 'https://en.cppreference.com/w/cpp/language/overload_resolution',
    };
  }

  return base;
}

/**
 * Parses real GCC/Clang stderr output into structured diagnostics.
 */
function parseCompilerDiagnostics(rawStderr, sourceCode, sourceFilePath) {
  const sourceLines = String(sourceCode || '').split(/\r?\n/);
  const normalizedStderr = String(rawStderr || '')
    .split(sourceFilePath).join('main.cpp')
    .split(path.basename(sourceFilePath)).join('main.cpp');

  const lines = normalizedStderr.split(/\r?\n/);
  const diagnostics = [];
  const diagRegex = /^main\.cpp:(\d+):(\d+):\s*(fatal error|error|warning|note):\s*(.+)$/i;

  for (const line of lines) {
    const m = line.match(diagRegex);
    if (!m) continue;
    const rawCat = m[3].toLowerCase();
    const category = rawCat.includes('error')
      ? 'ERROR'
      : rawCat === 'warning'
        ? 'WARNING'
        : 'NOTE';

    const enriched = enrichDiagnostic({
      category,
      line: parseInt(m[1], 10) || 1,
      column: parseInt(m[2], 10) || 1,
      message: m[4].trim(),
    }, sourceLines);

    diagnostics.push(enriched);
  }

  return {
    cleanedOutput: normalizedStderr.trim(),
    diagnostics,
  };
}

/**
 * Compiles (and optionally executes) C++ source code using the real host compiler.
 */
async function compileAndMaybeRunCpp({ code, stdin = '', standard = null, validateOnly = false, enableSanitizers = false } = {}) {
  const safety = checkCodeExecutionSafety(code);
  if (!safety.safe) {
    return {
      success: false,
      compiled: false,
      error_code: safety.error_code,
      standard: standard || compilerConfigState.defaultStandard,
      diagnostics: [{
        id: safety.error_code,
        category: 'ERROR',
        title: safety.error_code === 'EMPTY_SOURCE' ? 'Empty Source File' : 'Sandbox Security Policy',
        line: 1,
        column: 1,
        codeSnippet: '',
        rawMessage: safety.message,
        explanation: safety.message,
        why: 'Restricted or empty input cannot be compiled.',
        howToFix: safety.error_code === 'EMPTY_SOURCE' ? 'Write a valid C++ program with int main().' : 'Remove restricted system/process calls.',
        correctedExample: '#include <iostream>\nint main() {\n    std::cout << "Hello";\n    return 0;\n}',
        docUrl: 'https://en.cppreference.com/w/',
      }],
      summary: { errors: 1, warnings: 0, notes: 0 },
      compilerOutput: safety.message,
      message: safety.message,
    };
  }

  const compiler = locateCompilerBinary();
  if (!compiler.available) {
    return {
      success: false,
      compiled: false,
      noCompiler: true,
      message: 'No C++ compiler (g++ or clang++) was found on the host.',
      diagnostics: [],
      summary: { errors: 0, warnings: 0, notes: 0 },
    };
  }

  const requestedStd = String(standard || compilerConfigState.defaultStandard).trim().toLowerCase();
  if (!SUPPORTED_STANDARDS.includes(requestedStd) || !compilerConfigState.permittedStandards.includes(requestedStd)) {
    return {
      success: false,
      compiled: false,
      error_code: 'UNSUPPORTED_STANDARD',
      message: `C++ standard "${requestedStd}" is not permitted. Permitted: ${compilerConfigState.permittedStandards.join(', ')}.`,
      diagnostics: [],
      summary: { errors: 1, warnings: 0, notes: 0 },
    };
  }

  if (!compiler.supportedStandards.includes(requestedStd)) {
    return {
      success: false,
      compiled: false,
      error_code: 'COMPILER_STANDARD_UNAVAILABLE',
      standard: requestedStd,
      compiler: compiler.versionLine,
      message: `Installed compiler (${compiler.versionLine}) supports ${compiler.supportedStandards.join(', ')}, not ${requestedStd}.`,
      diagnostics: [{
        id: 'CPP_STANDARD_UNAVAILABLE',
        category: 'ERROR',
        title: `Standard ${requestedStd.toUpperCase()} Not Supported by Host Compiler`,
        line: 1,
        column: 1,
        codeSnippet: '',
        rawMessage: `${compiler.versionLine} does not support -std=${requestedStd}`,
        explanation: `The installed compiler (${compiler.versionLine}) only supports ${compiler.supportedStandards.join(', ')}.`,
        why: 'Newer C++ standards require a newer GCC or Clang toolchain.',
        howToFix: `Select ${compiler.supportedStandards[compiler.supportedStandards.length - 1]} or upgrade the host compiler.`,
        correctedExample: '',
        docUrl: 'https://gcc.gnu.org/projects/cxx-status.html',
      }],
      summary: { errors: 1, warnings: 0, notes: 0 },
    };
  }

  const scratchDir = process.env.VERCEL
    ? path.join('/tmp', 'scratch', 'builds')
    : path.join(__dirname, '..', 'scratch', 'builds');
  if (!fs.existsSync(scratchDir)) {
    fs.mkdirSync(scratchDir, { recursive: true });
  }

  const buildId = `build_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
  const sourceFile = path.join(scratchDir, `${buildId}.cpp`);
  const exeFile = path.join(scratchDir, process.platform === 'win32' ? `${buildId}.exe` : `${buildId}.out`);

  const cleanupFiles = () => {
    try { if (fs.existsSync(sourceFile)) fs.unlinkSync(sourceFile); } catch (_) {}
    try { if (fs.existsSync(exeFile)) fs.unlinkSync(exeFile); } catch (_) {}
  };

  try {
    fs.writeFileSync(sourceFile, code, 'utf8');

    const compileArgs = [
      `-std=${requestedStd}`,
      '-Wall',
      '-Wextra',
      '-Wpedantic',
      '-Wconversion',
      '-Wshadow',
      '-Wformat=2',
      ...(validateOnly ? ['-fsyntax-only'] : ['-o', exeFile]),
      ...(enableSanitizers && !validateOnly && process.platform !== 'win32' ? ['-fsanitize=address,undefined'] : []),
      sourceFile,
    ];

    const compileStart = Date.now();
    const compileResult = await new Promise((resolve) => {
      execFile(compiler.path, compileArgs, { timeout: DEFAULT_COMPILE_TIMEOUT_MS, maxBuffer: MAX_OUTPUT_BYTES, cwd: scratchDir }, (err, stdout, stderr) => {
        resolve({ err, stdout: stdout || '', stderr: stderr || '' });
      });
    });
    const compileDuration = ((Date.now() - compileStart) / 1000).toFixed(3);

    const parsed = parseCompilerDiagnostics(compileResult.stderr || compileResult.stdout, code, sourceFile);
    const errors = parsed.diagnostics.filter(d => d.category === 'ERROR');
    const warnings = parsed.diagnostics.filter(d => d.category === 'WARNING');
    const notes = parsed.diagnostics.filter(d => d.category === 'NOTE');
    const summary = { errors: errors.length, warnings: warnings.length, notes: notes.length };

    if (compileResult.err) {
      cleanupFiles();
      return {
        success: false,
        compiled: false,
        standard: requestedStd,
        compiler: compiler.versionLine,
        diagnostics: parsed.diagnostics,
        summary,
        compilerOutput: parsed.cleanedOutput || compileResult.err.message,
        compilationTime: compileDuration,
        message: `Compilation failed with ${errors.length || 1} error(s) and ${warnings.length} warning(s).`,
      };
    }

    if (validateOnly) {
      cleanupFiles();
      return {
        success: true,
        compiled: true,
        standard: requestedStd,
        compiler: compiler.versionLine,
        diagnostics: parsed.diagnostics,
        summary,
        compilerOutput: parsed.cleanedOutput,
        compilationTime: compileDuration,
        message: warnings.length > 0
          ? `Compiled cleanly with ${warnings.length} warning(s).`
          : 'Compilation successful (0 errors, 0 warnings).',
      };
    }

    // Execute compiled binary in isolated scratch cwd with strict timeout & output limits
    const runStart = Date.now();
    const execResult = await new Promise((resolve) => {
      const child = execFile(
        exeFile,
        [],
        { timeout: DEFAULT_EXEC_TIMEOUT_MS, maxBuffer: MAX_OUTPUT_BYTES, cwd: scratchDir },
        (err, stdout, stderr) => {
          resolve({ err, stdout: stdout || '', stderr: stderr || '' });
        }
      );
      if (stdin && child.stdin) {
        child.stdin.write(String(stdin));
      }
      if (child.stdin) child.stdin.end();
    });
    const runDuration = ((Date.now() - runStart) / 1000).toFixed(3);
    cleanupFiles();

    if (execResult.err) {
      const timedOut = Boolean(execResult.err.killed || execResult.err.signal === 'SIGTERM');
      const exitCode = execResult.err.code;
      const runtimeMsg = timedOut
        ? `Execution Timed Out (exceeded ${DEFAULT_EXEC_TIMEOUT_MS / 1000}s — possible infinite loop or blocking input).`
        : `Program exited abnormally with runtime error (code ${exitCode ?? 'signal'}).`;

      return {
        success: false,
        compiled: true,
        runtimeError: true,
        timedOut,
        exitCode,
        standard: requestedStd,
        compiler: compiler.versionLine,
        diagnostics: [
          ...parsed.diagnostics,
          {
            id: timedOut ? 'CPP_RUNTIME_TIMEOUT' : 'CPP_RUNTIME_CRASH',
            category: 'RUNTIME ERROR',
            title: timedOut ? 'Execution Time Limit Exceeded' : 'Runtime Crash / Abnormal Exit',
            line: 1,
            column: 1,
            codeSnippet: '',
            rawMessage: runtimeMsg,
            explanation: runtimeMsg,
            why: timedOut
              ? 'The program did not finish within the sandbox time limit.'
              : 'Common causes include division by zero, null/invalid pointer dereference, or out-of-bounds memory access.',
            howToFix: timedOut
              ? 'Check loop termination conditions and ensure your program does not hang waiting for extra input.'
              : 'Verify array bounds, pointer initialization, and divisors before executing.',
            correctedExample: '',
            docUrl: 'https://en.cppreference.com/w/cpp/language/ub',
          },
        ],
        summary,
        compilerOutput: parsed.cleanedOutput,
        output: execResult.stdout,
        error: runtimeMsg,
        compilationTime: compileDuration,
        executionTime: runDuration,
        message: runtimeMsg,
      };
    }

    return {
      success: true,
      compiled: true,
      runtimeError: false,
      exitCode: 0,
      standard: requestedStd,
      compiler: compiler.versionLine,
      diagnostics: parsed.diagnostics,
      summary,
      compilerOutput: parsed.cleanedOutput,
      output: execResult.stdout,
      stderr: execResult.stderr,
      compilationTime: compileDuration,
      executionTime: runDuration,
      message: 'Compiled and executed successfully.',
    };
  } catch (err) {
    cleanupFiles();
    return {
      success: false,
      compiled: false,
      error_code: 'COMPILER_INTERNAL_ERROR',
      message: err.message,
      diagnostics: [],
      summary: { errors: 1, warnings: 0, notes: 0 },
    };
  }
}

module.exports = {
  SUPPORTED_STANDARDS,
  getCompilerConfiguration,
  updateCompilerConfiguration,
  locateCompilerBinary,
  checkCodeExecutionSafety,
  parseCompilerDiagnostics,
  enrichDiagnostic,
  compileAndMaybeRunCpp,
};
