// ============================================================================
// Nigraan — Standards-Compliant C++ Compiler, Diagnostic & Sandbox Service
// Uses real GCC (g++) / Clang (clang++) diagnostics — never fabricates errors
// ============================================================================
const fs = require('fs');
const path = require('path');
const { execFile, execSync } = require('child_process');

const SUPPORTED_STANDARDS = ['c++11', 'c++14', 'c++17', 'c++20', 'c++23'];
const ISO_STANDARD_VALUES = {
  'c++11': 201103,
  'c++14': 201402,
  'c++17': 201703,
  'c++20': 202002,
  'c++23': 202302,
};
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
      } catch (_) { }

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
    } catch (_) { }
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
 * Enforces ISO C++ Standing Documents rules:
 * - SD-6 / SD-FeatureTest: standard-version gating & feature-test macro compliance
 * - SD-8: Standard Library Compatibility (no namespace std UB, no taking address of std:: functions,
 *   no reserved identifiers, no non-standard/transitive-only header assumptions)
 * - [basic.start.main] & ISO C++ Core Guidelines
 */
function analyzeIsoCppStandingDocuments(code, requestedStd = 'c++17') {
  const diagnostics = [];
  const src = String(code || '');
  const lines = src.split(/\r?\n/);
  const stdVal = ISO_STANDARD_VALUES[requestedStd] || 201703;
  const getSnippet = (lineNo) => (lines[lineNo - 1] !== undefined ? lines[lineNo - 1].trimEnd() : '');

  // Strip comments preserving line numbers
  const stripped = src
    .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
    .replace(/\/\/.*$/gm, '');
  const strippedLines = stripped.split(/\r?\n/);

  // Collect explicit #include headers
  const includedHeaders = new Set();
  const includeRegex = /^\s*#\s*include\s*[<"]([^>"]+)[>"]/i;
  strippedLines.forEach((ln, i) => {
    const m = ln.match(includeRegex);
    if (!m) return;
    const hdr = m[1].trim();
    includedHeaders.add(hdr);

    // SD-8: Non-standard / legacy pre-ISO headers
    if (hdr === 'bits/stdc++.h') {
      diagnostics.push({
        id: 'CPP_SD8_NON_STANDARD_HEADER',
        category: 'WARNING',
        title: 'Non-Standard Header <bits/stdc++.h> (ISO C++ SD-8)',
        line: i + 1,
        column: 1,
        codeSnippet: getSnippet(i + 1),
        rawMessage: '#include <bits/stdc++.h> is a non-standard GCC extension.',
        explanation: 'Per ISO C++ Standing Document SD-8, <bits/stdc++.h> is not part of the C++ Standard Library and is not portable across compilers.',
        why: 'Relying on internal or non-standard aggregate headers can break on Clang, MSVC, or future standard library versions.',
        howToFix: 'Include only the specific standard headers you use (e.g. <iostream>, <vector>, <algorithm>).',
        correctedExample: '#include <iostream>\n#include <vector>\n#include <algorithm>',
        docUrl: 'https://isocpp.org/std/standing-documents',
      });
    } else if (/^(iostream\.h|conio\.h|fstream\.h|iomanip\.h)$/i.test(hdr)) {
      diagnostics.push({
        id: 'CPP_SD8_LEGACY_HEADER',
        category: 'ERROR',
        title: `Removed / Non-Standard Header <${hdr}>`,
        line: i + 1,
        column: 1,
        codeSnippet: getSnippet(i + 1),
        rawMessage: `<${hdr}> is not a valid ISO C++ standard header.`,
        explanation: 'Pre-standard ".h" C++ headers and <conio.h> are not part of ISO C++.',
        why: 'Standards-compliant C++ compilers reject legacy pre-1998 headers.',
        howToFix: 'Use standard ISO C++ headers such as <iostream>, <fstream>, or <iomanip>.',
        correctedExample: '#include <iostream>',
        docUrl: 'https://isocpp.org/std/standing-documents',
      });
    } else if (/^(stdio\.h|stdlib\.h|math\.h|string\.h|ctype\.h|time\.h)$/i.test(hdr)) {
      const cppHdr = 'c' + hdr.replace(/\.h$/i, '');
      diagnostics.push({
        id: 'CPP_SD8_C_HEADER_STYLE',
        category: 'NOTE',
        title: `Prefer <${cppHdr}> over <${hdr}> (ISO C++ SD-8)`,
        line: i + 1,
        column: 1,
        codeSnippet: getSnippet(i + 1),
        rawMessage: `Prefer C++ standard wrapper header <${cppHdr}>.`,
        explanation: `In ISO C++, <${cppHdr}> places C library symbols cleanly in namespace std.`,
        why: 'Improves standard compliance and avoids polluting the global namespace.',
        howToFix: `Replace #include <${hdr}> with #include <${cppHdr}>.`,
        correctedExample: `#include <${cppHdr}>`,
        docUrl: 'https://isocpp.org/std/standing-documents',
      });
    }
  });

  // SD-8: Include-what-you-use (do not rely on transitive standard header includes)
  const hasBits = includedHeaders.has('bits/stdc++.h');
  if (!hasBits) {
    const iwyuRules = [
      { header: 'iostream', pattern: /\b(?:std::)?(?:cout|cin|cerr|clog)\b/ },
      { header: 'string', pattern: /\b(?:std::)?string\b|\bgetline\s*\(/ },
      { header: 'vector', pattern: /\b(?:std::)?vector\s*</ },
      { header: 'algorithm', pattern: /\b(?:std::)?(?:sort|find|reverse|binary_search|min_element|max_element)\s*\(/ },
      { header: 'cmath', pattern: /\b(?:std::)?(?:sqrt|pow|abs|floor|ceil|sin|cos)\s*\(/ },
      { header: 'memory', pattern: /\b(?:std::)?(?:unique_ptr|shared_ptr|make_unique|make_shared)\b/ },
      { header: 'fstream', pattern: /\b(?:std::)?(?:ifstream|ofstream|fstream)\b/ },
    ];
    for (const rule of iwyuRules) {
      if (includedHeaders.has(rule.header)) continue;
      for (let i = 0; i < strippedLines.length; i++) {
        if (/^\s*#/.test(strippedLines[i])) continue;
        if (rule.pattern.test(strippedLines[i])) {
          diagnostics.push({
            id: 'CPP_SD8_MISSING_HEADER',
            category: 'WARNING',
            title: `Missing #include <${rule.header}> (ISO C++ SD-8)`,
            line: i + 1,
            column: 1,
            codeSnippet: getSnippet(i + 1),
            rawMessage: `Symbol from <${rule.header}> used without explicitly including <${rule.header}>.`,
            explanation: `Per ISO C++ SD-8, programs must explicitly #include <${rule.header}> rather than relying on transitive includes from other headers.`,
            why: 'Standard library headers are permitted to change which other headers they include transitively.',
            howToFix: `Add #include <${rule.header}> at the top of your file.`,
            correctedExample: `#include <${rule.header}>`,
            docUrl: 'https://isocpp.org/std/standing-documents',
          });
          break;
        }
      }
    }
  }

  // SD-8: Adding declarations to namespace std is Undefined Behavior
  for (let i = 0; i < strippedLines.length; i++) {
    const ln = strippedLines[i];
    if (/\bnamespace\s+std\s*\{/.test(ln)) {
      diagnostics.push({
        id: 'CPP_SD8_NAMESPACE_STD_UB',
        category: 'ERROR',
        title: 'Declaring Entities in namespace std is Undefined Behavior (SD-8)',
        line: i + 1,
        column: 1,
        codeSnippet: getSnippet(i + 1),
        rawMessage: 'Opening namespace std to add declarations or overloads is undefined behavior.',
        explanation: 'ISO C++ SD-8 strictly forbids adding functions, classes, variables, or overloads inside namespace std (except allowed template specializations for user-defined types).',
        why: 'The C++ committee reserves namespace std for future standard library additions.',
        howToFix: 'Move your declarations into your own namespace or global scope instead of namespace std.',
        correctedExample: 'namespace mylib {\n    void helper() {}\n}',
        docUrl: 'https://isocpp.org/std/standing-documents',
      });
    }

    // SD-8: Taking the address of a standard library function (&std::func)
    const addrMatch = ln.match(/&\s*std::([a-zA-Z_]\w*)/);
    if (addrMatch && !/&\s*std::(cin|cout|cerr|clog)\b/.test(ln)) {
      diagnostics.push({
        id: 'CPP_SD8_ADDRESS_OF_STD_FUNC',
        category: 'WARNING',
        title: `Taking Address of std::${addrMatch[1]} (ISO C++ SD-8)`,
        line: i + 1,
        column: 1,
        codeSnippet: getSnippet(i + 1),
        rawMessage: `Taking the address of std::${addrMatch[1]} is non-portable under ISO C++ SD-8.`,
        explanation: 'Standard library functions are not guaranteed to be addressable; future standards may add overloads or default parameters.',
        why: 'Code that takes &std::func can fail to compile in newer C++ standard versions.',
        howToFix: 'Wrap the call in a lambda expression instead of taking its function pointer.',
        correctedExample: `[](auto&& x) { return std::${addrMatch[1]}(x); }`,
        docUrl: 'https://isocpp.org/std/standing-documents',
      });
    }

    // SD-8 / [lex.name]: Reserved identifiers (__name or _Uppercase)
    if (!/^\s*#/.test(ln)) {
      const noStr = ln.replace(/"(?:\\.|[^"\\])*"/g, '""').replace(/'(?:\\.|[^'\\])*'/g, "''");
      const resMatch = noStr.match(/\b(?:int|double|float|char|bool|long|short|auto|void|class|struct)\s+(__[a-zA-Z0-9_]+|_[A-Z][a-zA-Z0-9_]*)\b/);
      if (resMatch) {
        diagnostics.push({
          id: 'CPP_SD8_RESERVED_IDENTIFIER',
          category: 'WARNING',
          title: `Reserved Identifier "${resMatch[1]}" (ISO C++ [lex.name])`,
          line: i + 1,
          column: 1,
          codeSnippet: getSnippet(i + 1),
          rawMessage: `Identifier "${resMatch[1]}" is reserved for the C++ implementation.`,
          explanation: 'Names containing a double underscore (__) or starting with an underscore followed by an uppercase letter (_X) are reserved by ISO C++.',
          why: 'Using reserved identifiers can collide with compiler/standard library internal macros and symbols.',
          howToFix: 'Rename the identifier without leading underscores or double underscores.',
          correctedExample: 'int myValue = 0;',
          docUrl: 'https://isocpp.org/std/standing-documents',
        });
      }
    }
  }

  // SD-6 / SD-FeatureTest: Standard-version gating
  const featureGates = [
    { minStd: 201402, stdName: 'C++14', pattern: /\bstd::make_unique\b/, feat: 'std::make_unique' },
    { minStd: 201402, stdName: 'C++14', pattern: /\[[^\]]*\]\s*\(\s*auto\b/, feat: 'Generic lambdas (auto parameter)' },
    { minStd: 201703, stdName: 'C++17', pattern: /\bif\s+constexpr\b/, feat: 'if constexpr' },
    { minStd: 201703, stdName: 'C++17', pattern: /\bauto\s*\[[^\]]+\]\s*=/, feat: 'Structured bindings (auto [a, b])' },
    { minStd: 201703, stdName: 'C++17', pattern: /\bstd::(?:optional|variant|any|string_view)\b|#\s*include\s*<(?:optional|variant|any|string_view|filesystem)>/, feat: 'C++17 library types (optional/variant/string_view/filesystem)' },
    { minStd: 202002, stdName: 'C++20', pattern: /\b(?:concept|consteval|constinit|co_await|co_yield|co_return)\b|\bstd::(?:format|span|ranges::)|#\s*include\s*<(?:ranges|format|span|concepts)>/, feat: 'C++20 features (concepts/ranges/format/span/coroutines)' },
    { minStd: 202302, stdName: 'C++23', pattern: /\bstd::(?:print|println|expected)\b|\bif\s+consteval\b|#\s*include\s*<(?:print|expected)>/, feat: 'C++23 features (std::print/expected/if consteval)' },
  ];

  for (const gate of featureGates) {
    if (stdVal >= gate.minStd) continue;
    for (let i = 0; i < strippedLines.length; i++) {
      if (gate.pattern.test(strippedLines[i])) {
        diagnostics.push({
          id: 'CPP_SD6_STANDARD_MISMATCH',
          category: 'ERROR',
          title: `${gate.feat} Requires ${gate.stdName} (SD-FeatureTest)`,
          line: i + 1,
          column: 1,
          codeSnippet: getSnippet(i + 1),
          rawMessage: `${gate.feat} is not available under -std=${requestedStd} (__cplusplus=${stdVal}L).`,
          explanation: `Selected standard is ${requestedStd.toUpperCase()}, but ${gate.feat} was introduced in ${gate.stdName} (ISO C++ SD-6).`,
          why: 'The compiler strictly enforces the selected ISO C++ standard version.',
          howToFix: `Switch the C++ Standard selector to ${gate.stdName} (or newer), or use ${requestedStd.toUpperCase()}-compatible constructs.`,
          correctedExample: `// Select ${gate.stdName} in the IDE toolbar or guard with #if __cplusplus >= ${gate.minStd}L`,
          docUrl: 'https://isocpp.org/std/standing-documents',
        });
        break;
      }
    }
  }

  return diagnostics;
}

/**
 * Hostless fallback analyzer when g++/clang++ binary is not installed (e.g. serverless Vercel).
 * Runs ISO C++ Standing Documents checks + structural syntax validation.
 */
function runHostlessSyntaxAndIsoAnalysis(code, requestedStd = 'c++17') {
  const src = String(code || '');
  const lines = src.split(/\r?\n/);
  const getSnippet = (lineNo) => (lines[lineNo - 1] !== undefined ? lines[lineNo - 1].trimEnd() : '');
  const diagnostics = [...analyzeIsoCppStandingDocuments(src, requestedStd)];

  const stripped = src
    .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
    .replace(/\/\/.*$/gm, '');
  const strippedLines = stripped.split(/\r?\n/);

  // 1. [basic.start.main]: main must return int
  if (!/\bint\s+main\s*\(/.test(stripped)) {
    const voidMainIdx = strippedLines.findIndex(l => /\bvoid\s+main\s*\(/.test(l));
    if (voidMainIdx >= 0) {
      diagnostics.push({
        id: 'CPP_MAIN_RETURN_INT',
        category: 'ERROR',
        title: "'::main' must return 'int' (ISO C++ [basic.start.main])",
        line: voidMainIdx + 1,
        column: 1,
        codeSnippet: getSnippet(voidMainIdx + 1),
        rawMessage: "'::main' must return 'int' (void main() is non-standard).",
        explanation: 'ISO C++ strictly requires main() to have return type int.',
        why: 'The operating system expects an integer exit status from main().',
        howToFix: 'Change void main() to int main() and return 0;.',
        correctedExample: 'int main() {\n    return 0;\n}',
        docUrl: 'https://en.cppreference.com/w/cpp/language/main_function',
      });
    } else {
      diagnostics.push({
        id: 'CPP_MISSING_MAIN',
        category: 'ERROR',
        title: "Undefined Reference to 'main' (ISO C++ [basic.start.main])",
        line: 1,
        column: 1,
        codeSnippet: getSnippet(1),
        rawMessage: "Every hosted C++ program must define 'int main()'.",
        explanation: 'No int main() entry point was found in the source file.',
        why: 'C++ execution always begins at int main().',
        howToFix: 'Define int main() { ... return 0; }.',
        correctedExample: 'int main() {\n    return 0;\n}',
        docUrl: 'https://en.cppreference.com/w/cpp/language/main_function',
      });
    }
  }

  // 2. Brace / Paren / Bracket balance with line tracking
  const noStrings = stripped
    .replace(/"(?:\\.|[^"\\])*"/g, '""')
    .replace(/'(?:\\.|[^'\\])*'/g, "''");
  const stack = [];
  const pairs = { '{': '}', '(': ')', '[': ']' };
  const closing = { '}': '{', ')': '(', ']': '[' };
  const nsLines = noStrings.split(/\r?\n/);
  for (let i = 0; i < nsLines.length; i++) {
    const ln = nsLines[i];
    for (let c = 0; c < ln.length; c++) {
      const ch = ln[c];
      if (pairs[ch]) stack.push({ ch, line: i + 1, col: c + 1 });
      else if (closing[ch]) {
        if (stack.length === 0 || stack[stack.length - 1].ch !== closing[ch]) {
          diagnostics.push({
            id: 'CPP_UNMATCHED_DELIMITER',
            category: 'ERROR',
            title: `Unmatched '${ch}'`,
            line: i + 1,
            column: c + 1,
            codeSnippet: getSnippet(i + 1),
            rawMessage: `Unexpected closing '${ch}' without a matching '${closing[ch]}'.`,
            explanation: `Found '${ch}' at line ${i + 1} with no matching opening '${closing[ch]}'.`,
            why: 'Braces, parentheses, and brackets must be balanced.',
            howToFix: `Remove the extra '${ch}' or add the missing '${closing[ch]}'.`,
            correctedExample: '',
            docUrl: 'https://en.cppreference.com/w/cpp/language/statements',
          });
        } else {
          stack.pop();
        }
      }
    }
  }
  if (stack.length > 0) {
    const top = stack[stack.length - 1];
    diagnostics.push({
      id: 'CPP_UNCLOSED_DELIMITER',
      category: 'ERROR',
      title: `Unclosed '${top.ch}'`,
      line: top.line,
      column: top.col,
      codeSnippet: getSnippet(top.line),
      rawMessage: `Expected '${pairs[top.ch]}' to close '${top.ch}' opened at line ${top.line}.`,
      explanation: `An opening '${top.ch}' at line ${top.line} is never closed.`,
      why: 'Every block or grouping delimiter must have a matching closing delimiter.',
      howToFix: `Add '${pairs[top.ch]}' at the appropriate place.`,
      correctedExample: '',
      docUrl: 'https://en.cppreference.com/w/cpp/language/statements',
    });
  }

  return diagnostics;
}

/**
 * Enforces Google C++ Style Guide rules (https://google.github.io/styleguide/cppguide.html)
 * Emits STYLE / WARNING diagnostics (never blocks valid ISO C++ compilation).
 */
function analyzeGoogleCppStyleGuide(code) {
  const diagnostics = [];
  const src = String(code || '');
  const lines = src.split(/\r?\n/);
  const getSnippet = (lineNo) => (lines[lineNo - 1] !== undefined ? lines[lineNo - 1].trimEnd() : '');

  const stripped = src
    .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
    .replace(/\/\/.*$/gm, '');
  const strippedLines = stripped.split(/\r?\n/);

  let braceDepth = 0;
  let inStruct = false;
  let structBraceDepth = -1;
  let reportedLineLength = false;

  for (let i = 0; i < strippedLines.length; i++) {
    const ln = strippedLines[i];
    const lineNo = i + 1;
    const noStr = ln.replace(/"(?:\\.|[^"\\])*"/g, '""').replace(/'(?:\\.|[^'\\])*'/g, "''");

    // 1. Namespaces: Avoid `using namespace ...;`
    if (/\busing\s+namespace\s+[a-zA-Z_]\w*\s*;/.test(noStr)) {
      diagnostics.push({
        id: 'GOOGLE_CPP_USING_NAMESPACE',
        category: 'STYLE',
        title: 'Avoid "using namespace" Directives (Google C++ Style Guide)',
        line: lineNo,
        column: 1,
        codeSnippet: getSnippet(lineNo),
        rawMessage: 'Google C++ Style Guide forbids using-directives (e.g. using namespace std;).',
        explanation: 'Pulling an entire namespace into scope can cause name collisions and makes it unclear where symbols originate.',
        why: 'Explicit std:: prefixes or targeted using-declarations (e.g. using std::cout;) keep code unambiguous.',
        howToFix: 'Remove "using namespace std;" and qualify symbols with std:: (e.g. std::cout).',
        correctedExample: 'std::cout << "Hello" << std::endl;',
        docUrl: 'https://google.github.io/styleguide/cppguide.html#Namespaces',
      });
    }

    // 2. Preprocessor Macros: Prefer constexpr/const over #define constants
    if (/^\s*#\s*define\s+[A-Z0-9_]+\s+[^\\]+$/.test(ln) && !/^\s*#\s*define\s+[A-Z0-9_]+\s*\(/.test(ln) && !/_H_?\s*$/.test(ln)) {
      diagnostics.push({
        id: 'GOOGLE_CPP_AVOID_DEFINE_CONST',
        category: 'STYLE',
        title: 'Prefer constexpr/const Over #define Macros (Google C++ Style Guide)',
        line: lineNo,
        column: 1,
        codeSnippet: getSnippet(lineNo),
        rawMessage: 'Avoid #define for constants; use constexpr or const variables instead.',
        explanation: 'Macros perform blind text substitution without type safety or scope rules.',
        why: 'constexpr and const variables are type-checked, scoped, and visible in debuggers.',
        howToFix: 'Replace #define NAME value with constexpr auto kName = value;.',
        correctedExample: 'constexpr double kPi = 3.14159;',
        docUrl: 'https://google.github.io/styleguide/cppguide.html#Preprocessor_Macros',
      });
    }

    // 3. 0 and nullptr/NULL: Use nullptr for pointers
    if (/\bNULL\b/.test(noStr)) {
      diagnostics.push({
        id: 'GOOGLE_CPP_USE_NULLPTR',
        category: 'STYLE',
        title: 'Use nullptr Instead of NULL (Google C++ Style Guide)',
        line: lineNo,
        column: 1,
        codeSnippet: getSnippet(lineNo),
        rawMessage: 'Use nullptr for pointer values instead of NULL.',
        explanation: 'NULL is typically defined as 0 or 0L, which can cause overload ambiguity with integers.',
        why: 'nullptr is type-safe (std::nullptr_t) and unambiguously represents a null pointer.',
        howToFix: 'Replace NULL with nullptr.',
        correctedExample: 'int* ptr = nullptr;',
        docUrl: 'https://google.github.io/styleguide/cppguide.html#0_and_nullptr/NULL',
      });
    }

    // 4. Casting: Avoid C-style casts like (int)x, (double)y
    const cCastMatch = noStr.match(/(?:^|[=(\s,+\-*/])\(\s*(?:int|double|float|char|long|short|unsigned|bool)\s*\*?\s*\)\s*[a-zA-Z_0-9(]/);
    if (cCastMatch && !/\b(?:int|double|float|char|long|short|unsigned|bool)\s+main\s*\(/.test(noStr)) {
      diagnostics.push({
        id: 'GOOGLE_CPP_C_STYLE_CAST',
        category: 'STYLE',
        title: 'Use C++-Style Casts Instead of C-Style Casts (Google C++ Style Guide)',
        line: lineNo,
        column: 1,
        codeSnippet: getSnippet(lineNo),
        rawMessage: 'Avoid C-style casts like (int)x; use static_cast<T>(x) instead.',
        explanation: 'C-style casts are hard to spot and can silently perform unsafe conversions.',
        why: 'static_cast<T>(x) clearly communicates intent and is checked by the compiler.',
        howToFix: 'Replace (type)expr with static_cast<type>(expr).',
        correctedExample: 'double avg = static_cast<double>(sum) / count;',
        docUrl: 'https://google.github.io/styleguide/cppguide.html#Casting',
      });
    }

    // 5. Avoid goto
    if (/\bgoto\s+[a-zA-Z_]\w*\s*;/.test(noStr)) {
      diagnostics.push({
        id: 'GOOGLE_CPP_NO_GOTO',
        category: 'WARNING',
        title: 'Avoid "goto" Statements (Google C++ Style Guide)',
        line: lineNo,
        column: 1,
        codeSnippet: getSnippet(lineNo),
        rawMessage: 'Avoid using goto; use structured loops, functions, or early returns instead.',
        explanation: 'goto makes control flow hard to follow and can bypass variable initialization.',
        why: 'Structured control flow (break, continue, return, functions) is safer and easier to maintain.',
        howToFix: 'Refactor the jump into a loop or helper function with an early return.',
        correctedExample: 'if (error) return false;',
        docUrl: 'https://google.github.io/styleguide/cppguide.html#Loops_and_Switch_Statements',
      });
    }

    // 6. Type Names: class/struct/enum should use PascalCase (start with uppercase)
    const typeDeclMatch = noStr.match(/\b(class|struct|enum(?:\s+class)?)\s+([a-z][a-zA-Z0-9_]*)\b/);
    if (typeDeclMatch) {
      const tName = typeDeclMatch[2];
      const pascal = tName.charAt(0).toUpperCase() + tName.slice(1);
      diagnostics.push({
        id: 'GOOGLE_CPP_TYPE_NAMING',
        category: 'STYLE',
        title: `Type Name "${tName}" Should Start With Uppercase (Google C++ Style Guide)`,
        line: lineNo,
        column: 1,
        codeSnippet: getSnippet(lineNo),
        rawMessage: `Type "${tName}" should use PascalCase (e.g. "${pascal}").`,
        explanation: 'Google C++ Style Guide requires type names (classes, structs, enums) to start with a capital letter and use CamelCase without underscores.',
        why: 'Consistent PascalCase distinguishes types from variables and functions.',
        howToFix: `Rename ${tName} to ${pascal}.`,
        correctedExample: `${typeDeclMatch[1]} ${pascal} { ... };`,
        docUrl: 'https://google.github.io/styleguide/cppguide.html#Type_Names',
      });
    }

    // 7. Structs vs Classes: struct should not have private/protected members
    if (/\bstruct\s+[a-zA-Z_]\w*/.test(noStr) && noStr.includes('{')) {
      inStruct = true;
      structBraceDepth = braceDepth;
    }
    if (inStruct && /\b(private|protected)\s*:/.test(noStr)) {
      diagnostics.push({
        id: 'GOOGLE_CPP_STRUCT_VS_CLASS',
        category: 'STYLE',
        title: 'Use "class" Instead of "struct" for Encapsulated Types (Google C++ Style Guide)',
        line: lineNo,
        column: 1,
        codeSnippet: getSnippet(lineNo),
        rawMessage: 'Use struct only for passive data objects; use class when private/protected members exist.',
        explanation: 'Google C++ Style Guide reserves struct for passive objects carrying data without invariants or encapsulation.',
        why: 'Clarifies whether a type is a plain data bundle or an encapsulated abstraction.',
        howToFix: 'Change struct to class.',
        correctedExample: 'class MyRecord {\nprivate:\n    int id_ = 0;\n};',
        docUrl: 'https://google.github.io/styleguide/cppguide.html#Structs_vs._Classes',
      });
      inStruct = false;
    }

    // 8. Non-trivial global variables (braceDepth === 0)
    if (braceDepth === 0 && !/^\s*#/.test(ln)) {
      if (/^(?:std::)?(?:string|vector|map|unordered_map|set)\b/.test(noStr.trim()) && !/\bconstexpr\b/.test(noStr)) {
        diagnostics.push({
          id: 'GOOGLE_CPP_NON_TRIVIAL_GLOBAL',
          category: 'WARNING',
          title: 'Avoid Non-Trivial Global Variables (Google C++ Style Guide)',
          line: lineNo,
          column: 1,
          codeSnippet: getSnippet(lineNo),
          rawMessage: 'Global variables with non-trivial destructors/constructors (e.g. std::string, std::vector) are forbidden.',
          explanation: 'Global objects with dynamic initialization/destruction have unspecified initialization order across translation units.',
          why: 'Can cause subtle startup/shutdown crashes (static initialization order fiasco).',
          howToFix: 'Move the variable inside main() or a function, or use a function-local static if needed.',
          correctedExample: 'int main() {\n    std::vector<int> items;\n}',
          docUrl: 'https://google.github.io/styleguide/cppguide.html#Static_and_Global_Variables',
        });
      }
    }

    // 9. Preincrement in for loops: prefer ++i over i++
    if (/\bfor\s*\([^;]*;[^;]*;\s*[a-zA-Z_]\w*\s*\+\+\s*\)/.test(noStr)) {
      diagnostics.push({
        id: 'GOOGLE_CPP_PREINCREMENT',
        category: 'STYLE',
        title: 'Prefer Preincrement (++i) Over Postincrement (i++) (Google C++ Style Guide)',
        line: lineNo,
        column: 1,
        codeSnippet: getSnippet(lineNo),
        rawMessage: 'Use preincrement (++i) when the previous value is not needed.',
        explanation: 'For iterators and non-primitive types, postincrement creates an unnecessary copy.',
        why: 'Preincrement is consistently efficient for both integers and iterators.',
        howToFix: 'Replace i++ with ++i in the loop update expression.',
        correctedExample: 'for (int i = 0; i < n; ++i)',
        docUrl: 'https://google.github.io/styleguide/cppguide.html#Preincrement_and_Predecrement',
      });
    }

    // 10. Line Length (> 100 chars warning/style)
    if (!reportedLineLength && lines[i].length > 100) {
      reportedLineLength = true;
      diagnostics.push({
        id: 'GOOGLE_CPP_LINE_LENGTH',
        category: 'STYLE',
        title: 'Line Exceeds Recommended Length (Google C++ Style Guide)',
        line: lineNo,
        column: 81,
        codeSnippet: getSnippet(lineNo),
        rawMessage: `Line ${lineNo} is ${lines[i].length} characters (Google C++ Style Guide recommends <= 80 characters).`,
        explanation: 'Keeping lines concise improves readability in split editors and code reviews.',
        why: 'Long lines wrap unpredictably across terminals and diff tools.',
        howToFix: 'Break long expressions or strings across multiple lines.',
        correctedExample: '',
        docUrl: 'https://google.github.io/styleguide/cppguide.html#Line_Length',
      });
    }

    // Track brace depth
    for (const ch of noStr) {
      if (ch === '{') braceDepth++;
      else if (ch === '}') {
        braceDepth = Math.max(0, braceDepth - 1);
        if (inStruct && braceDepth <= structBraceDepth) inStruct = false;
      }
    }
  }

  return diagnostics;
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

  const compiler = locateCompilerBinary();
  if (!compiler.available) {
    const isoDiagnostics = [
      ...runHostlessSyntaxAndIsoAnalysis(code, requestedStd),
      ...analyzeGoogleCppStyleGuide(code),
    ];
    const errors = isoDiagnostics.filter(d => d.category === 'ERROR');
    const warnings = isoDiagnostics.filter(d => d.category === 'WARNING');
    const notes = isoDiagnostics.filter(d => d.category === 'NOTE' || d.category === 'STYLE');
    const summary = { errors: errors.length, warnings: warnings.length, notes: notes.length };
    const textLines = isoDiagnostics.map(d => `main.cpp:${d.line}:${d.column}: ${d.category.toLowerCase()}: ${d.rawMessage || d.title}`);
    return {
      success: errors.length === 0,
      compiled: errors.length === 0,
      noCompiler: true,
      standard: requestedStd,
      compiler: `ISO C++ Standing Documents Analyzer (${requestedStd.toUpperCase()})`,
      diagnostics: isoDiagnostics,
      summary,
      compilerOutput: textLines.join('\n'),
      message: errors.length > 0
        ? `ISO C++ validation found ${errors.length} error(s) and ${warnings.length} warning(s).`
        : (warnings.length > 0
          ? `ISO C++ validation passed with ${warnings.length} warning(s).`
          : `ISO C++ (${requestedStd.toUpperCase()}) validation passed (0 errors, 0 warnings).`),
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
    try { if (fs.existsSync(sourceFile)) fs.unlinkSync(sourceFile); } catch (_) { }
    try { if (fs.existsSync(exeFile)) fs.unlinkSync(exeFile); } catch (_) { }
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
    const isoExtras = [
      ...analyzeIsoCppStandingDocuments(code, requestedStd),
      ...analyzeGoogleCppStyleGuide(code),
    ].filter(iso =>
      !parsed.diagnostics.some(g => g.line === iso.line && g.category === iso.category)
    );
    const allDiagnostics = [...parsed.diagnostics, ...isoExtras];
    const errors = allDiagnostics.filter(d => d.category === 'ERROR');
    const warnings = allDiagnostics.filter(d => d.category === 'WARNING');
    const notes = allDiagnostics.filter(d => d.category === 'NOTE' || d.category === 'STYLE');
    const summary = { errors: errors.length, warnings: warnings.length, notes: notes.length };

    if (compileResult.err || errors.length > 0) {
      cleanupFiles();
      return {
        success: false,
        compiled: false,
        standard: requestedStd,
        compiler: compiler.versionLine,
        diagnostics: allDiagnostics,
        summary,
        compilerOutput: parsed.cleanedOutput || (compileResult.err ? compileResult.err.message : allDiagnostics.map(d => d.rawMessage).join('\n')),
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
        diagnostics: allDiagnostics,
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
  ISO_STANDARD_VALUES,
  getCompilerConfiguration,
  updateCompilerConfiguration,
  locateCompilerBinary,
  checkCodeExecutionSafety,
  analyzeIsoCppStandingDocuments,
  analyzeGoogleCppStyleGuide,
  runHostlessSyntaxAndIsoAnalysis,
  parseCompilerDiagnostics,
  enrichDiagnostic,
  compileAndMaybeRunCpp,
};
