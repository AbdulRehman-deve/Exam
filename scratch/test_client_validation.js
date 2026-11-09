function validateCppSyntaxClient(code) {
  const errors = [];
  if (!code || !code.trim()) return ["Editor is empty."];

  // 1. Must have main function
  if (!code.match(/\bmain\s*\(/)) {
    errors.push("main.cpp:error: '::main' must return 'int'");
  }

  // 2. Bracket balances
  const openB = (code.match(/\{/g) || []).length;
  const closeB = (code.match(/\}/g) || []).length;
  if (openB !== closeB) {
    errors.push(`main.cpp:error: expected '}' at end of input (unmatched braces: ${openB} '{' vs ${closeB} '}')`);
  }

  const openP = (code.match(/\(/g) || []).length;
  const closeP = (code.match(/\)/g) || []).length;
  if (openP !== closeP) {
    errors.push(`main.cpp:error: expected ')' in expression`);
  }

  // 3. Line-by-line syntax check
  const lines = code.split('\n');
  const declaredVars = new Set(['endl', 'cout', 'cin', 'string', 'true', 'false']);
  
  // Track declared variables and check semicolons
  let inMain = false;
  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const lineNum = i + 1;
    // Strip comments
    let line = rawLine.replace(/\/\/.*$/, '').trim();
    if (!line) continue;
    if (line.startsWith('#') || line.startsWith('using ')) continue;
    if (line.includes('main(')) { inMain = true; continue; }
    if (line === '{' || line === '}') continue;

    // Check invalid variable declaration like: int b 20
    const malformedDecl = line.match(/\b(int|double|float|char|string|bool|long|short)\s+([a-zA-Z_]\w*)\s+([^=;,{]+)/);
    if (malformedDecl) {
      errors.push(`main.cpp:${lineNum}:error: expected ',' or ';' before '${malformedDecl[3].trim().split(' ')[0]}'`);
      continue;
    }

    // Check missing semicolon at end of statement
    if (!line.endsWith(';') && !line.endsWith('{') && !line.endsWith('}') && !line.startsWith('for') && !line.startsWith('if') && !line.startsWith('while')) {
      errors.push(`main.cpp:${lineNum}:error: expected ';' before end of line`);
    }

    // Register declarations
    const declMatch = line.match(/\b(?:int|double|float|char|string|bool|long|short|unsigned|auto)\s+([a-zA-Z_]\w*)/);
    if (declMatch) {
      declaredVars.add(declMatch[1]);
    }

    // Check assignments for undeclared variables: b = g;
    const assignMatch = line.match(/^([a-zA-Z_]\w*)\s*=\s*([a-zA-Z_]\w*)\s*;/);
    if (assignMatch) {
      const left = assignMatch[1];
      const right = assignMatch[2];
      if (!declaredVars.has(left)) {
        errors.push(`main.cpp:${lineNum}:error: '${left}' was not declared in this scope`);
      }
      if (!declaredVars.has(right) && isNaN(Number(right))) {
        errors.push(`main.cpp:${lineNum}:error: '${right}' was not declared in this scope`);
      }
    }

    // Check cout tokens: cout << a << enl; cout << bery;
    if (line.startsWith('cout')) {
      const parts = line.replace(/^cout\s*<</, '').replace(/;$/, '').split('<<');
      for (const p of parts) {
        const token = p.trim();
        if (!token) continue;
        if (/^["'].*["']$/.test(token)) continue;
        if (!isNaN(Number(token))) continue;
        if (!declaredVars.has(token)) {
          errors.push(`main.cpp:${lineNum}:error: '${token}' was not declared in this scope`);
        }
      }
    }
  }

  return errors;
}

const code1 = `#include <iostream>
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

const code2 = `#include <iostream>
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

console.log("CLIENT VALIDATION 1:\n", validateCppSyntaxClient(code1).join('\n'));
console.log("\nCLIENT VALIDATION 2:\n", validateCppSyntaxClient(code2).join('\n'));
