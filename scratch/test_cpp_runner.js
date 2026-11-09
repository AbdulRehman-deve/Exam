function executeCppInJs(cppCode) {
  let cleanCode = cppCode || '';

  // 1. Syntax & Pre-checks
  let errors = [];
  if (!cleanCode.match(/\bmain\s*\(/)) {
    return { success: false, errors: ["main.cpp: In function 'int main()': error: '::main' must return 'int'"] };
  }

  const openBraces = (cleanCode.match(/\{/g) || []).length;
  const closeBraces = (cleanCode.match(/\}/g) || []).length;
  if (openBraces !== closeBraces) {
    return { success: false, errors: [`main.cpp:error: expected '}' at end of input (unmatched braces: ${openBraces} '{' vs ${closeBraces} '}')`] };
  }

  // 2. Transpile C++ into Safe JS
  let runner = '';
  try {
    // Strip comments
    let code = cleanCode.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

    // Strip preprocessor directives
    code = code.replace(/#\s*(include|define|pragma|ifndef|endif|ifdef)[^\n]*/g, '');
    code = code.replace(/using\s+namespace\s+std\s*;/g, '');

    // Handle user-defined functions defined before main()
    // e.g. int add(int a, int b) { return a + b; } -> function add(a, b) { return a + b; }
    code = code.replace(/\b(?:int|void|double|float|string|bool|char)\s+([a-zA-Z_]\w*)\s*\(([^)]*)\)\s*\{/g, (match, fnName, params) => {
      if (fnName === 'main') return 'function __main__() {';
      // Strip types from params: (int a, int b) -> (a, b)
      const cleanParams = params.replace(/\b(?:int|void|double|float|string|bool|char|long|auto)\s*[*&]?\s*([a-zA-Z_]\w*)/g, '$1');
      return `function ${fnName}(${cleanParams}) {`;
    });

    // Transform cout statements: cout << expr1 << expr2 << endl;
    code = code.replace(/cout\s*<<\s*([^;]+);/g, (match, expr) => {
      const tokens = [];
      let current = '';
      let inQuote = false;
      let quoteChar = '';
      for (let i = 0; i < expr.length; i++) {
        const ch = expr[i];
        if ((ch === '"' || ch === "'") && (i === 0 || expr[i - 1] !== '\\')) {
          if (!inQuote) {
            inQuote = true;
            quoteChar = ch;
          } else if (quoteChar === ch) {
            inQuote = false;
          }
        }
        if (!inQuote && ch === '<' && expr[i + 1] === '<') {
          tokens.push(current.trim());
          current = '';
          i++; // skip next <
          continue;
        }
        current += ch;
      }
      if (current.trim()) tokens.push(current.trim());

      const parts = tokens.map(t => {
        if (t === 'endl' || t === '"\\n"' || t === "'\\n'") return '"\\n"';
        if (/^(".*"|'.*')$/.test(t)) return t;
        return `(typeof ${t} !== 'undefined' ? ${t} : "")`;
      });

      return `__stdout += (${parts.join(' + ')});`;
    });

    // Replace C++ types with let:
    // int a = 10, b = 20; int val = multiply(6, 7);
    code = code.replace(/\b(?:int|float|double|char|string|bool|long|short|unsigned|auto)\s+([a-zA-Z_]\w*[^;]*);/g, (m, decls) => {
      let jsDecls = decls.replace(/\[\s*\d*\s*\]\s*=\s*\{([^}]*)\}/g, ' = [$1]');
      return `let ${jsDecls};`;
    });

    // Replace for loops: for (int i = 0; ... )
    code = code.replace(/for\s*\(\s*(?:int|float|double|char|size_t|auto)\s+([a-zA-Z_]\w*)/g, 'for (let $1');

    // Replace C++ dynamic array allocation: int* arr = new int[n];
    code = code.replace(/\b(?:int|float|double|char|string)\s*\*\s*([a-zA-Z_]\w*)\s*=\s*new\s+\w+\[([^\]]+)\];/g, 'let $1 = new Array($2).fill(0);');
    code = code.replace(/delete\s*\[\s*\]\s*[a-zA-Z_]\w*;/g, '// delete');
    code = code.replace(/delete\s+[a-zA-Z_]\w*;/g, '// delete');

    // Ensure main was transformed to __main__
    if (!code.includes('function __main__()')) {
      code = code.replace(/\b(?:int|void)\s+main\s*\([^)]*\)\s*\{/, 'function __main__() {');
    }

    runner = `
      let __stdout = "";
      let __loopLimit = 20000;
      let __loopCounter = 0;
      ${code}
      if (typeof __main__ === 'function') {
        __main__();
      }
      return __stdout;
    `;

    const fn = new Function(runner);
    let output = fn();
    return { success: true, output: output !== undefined ? String(output) : "" };
  } catch (err) {
    // Fallback: smart line-by-line interpreter for simple scripts
    try {
      const fallbackOutput = interpretCppFallback(cleanCode);
      if (fallbackOutput !== null) {
        return { success: true, output: fallbackOutput };
      }
    } catch (e) {}

    console.error(err); return { success: false, executionError: err.message };
  }
}

// Line by line fallback interpreter
function interpretCppFallback(rawCode) {
  const vars = {};
  let stdout = '';
  const lines = rawCode.split('\n');

  for (let line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('#')) continue;

    // Matches: int a = 10; or a = 20; or int c = a + b;
    const declMatch = trimmed.match(/^(?:int|double|float|string|char|bool)?\s*([a-zA-Z_]\w*)\s*=\s*([^;]+);/);
    if (declMatch) {
      const varName = declMatch[1];
      const expr = declMatch[2].trim();
      try {
        let jsExpr = expr.replace(/\b([a-zA-Z_]\w*)\b/g, (m) => {
          return vars[m] !== undefined ? vars[m] : m;
        });
        vars[varName] = new Function(`return (${jsExpr});`)();
      } catch (e) {
        vars[varName] = expr;
      }
      continue;
    }

    // Matches: cout << a; or cout << a << b << endl;
    const coutMatch = trimmed.match(/^cout\s*<<\s*([^;]+);/);
    if (coutMatch) {
      const parts = coutMatch[1].split('<<');
      for (const p of parts) {
        const t = p.trim();
        if (t === 'endl' || t === '"\\n"' || t === "'\\n'") {
          stdout += '\n';
        } else if (/^["'].*["']$/.test(t)) {
          stdout += t.slice(1, -1);
        } else if (vars[t] !== undefined) {
          stdout += String(vars[t]);
        } else {
          try {
            let jsExpr = t.replace(/\b([a-zA-Z_]\w*)\b/g, (m) => vars[m] !== undefined ? vars[m] : m);
            stdout += String(new Function(`return (${jsExpr});`)());
          } catch (e) {
            stdout += t;
          }
        }
      }
    }
  }

  return stdout || null;
}

// Test case 1: user screenshot code
const userCode = `#include<iostream>
using namespace std;
int main(){
int a=10;
int b= 20;
int c= a+b;
cout<<a;
cout<<b;
cout<<c;
return 0;
}`;

console.log("TEST 1 - USER CODE OUTPUT:", JSON.stringify(executeCppInJs(userCode)));

// Test case 2: user code with functions
const testFunc = `#include<iostream>
using namespace std;
int multiply(int x, int y) {
    return x * y;
}
int main() {
    int val = multiply(6, 7);
    cout << "6 * 7 = " << val << endl;
    return 0;
}`;

console.log("TEST 2 - FUNCTIONS:", JSON.stringify(executeCppInJs(testFunc)));

// Test case 3: two pointer array reversal
const testArray = `#include<iostream>
using namespace std;
int main() {
    int arr[] = {12, 34, 56, 78, 90};
    int start = 0, end = 4;
    while (start < end) {
        int temp = arr[start];
        arr[start] = arr[end];
        arr[end] = temp;
        start++;
        end--;
    }
    cout << "Reversed Array: ";
    for (int i = 0; i < 5; i++) {
        cout << arr[i] << " ";
    }
    cout << endl;
    return 0;
}`;

console.log("TEST 3 - ARRAY REVERSAL:", JSON.stringify(executeCppInJs(testArray)));
