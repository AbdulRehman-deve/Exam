const fs = require('fs');
const { execSync } = require('child_process');

const code = `#include <iostream>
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

fs.writeFileSync('temp_test2.cpp', code, 'utf8');
try {
  const out = execSync('C:\\MinGW\\bin\\g++.exe temp_test2.cpp -o temp_test2.exe', { stdio: 'pipe' });
  console.log('SUCCESS:\n' + out.toString());
} catch (err) {
  console.log('COMPILER REPORT:\n' + err.stderr.toString());
} finally {
  if (fs.existsSync('temp_test2.cpp')) fs.unlinkSync('temp_test2.cpp');
  if (fs.existsSync('temp_test2.exe')) fs.unlinkSync('temp_test2.exe');
}
