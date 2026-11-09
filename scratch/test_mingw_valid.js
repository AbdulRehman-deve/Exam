const fs = require('fs');
const { execSync } = require('child_process');

const validCode = `#include <iostream>
using namespace std;
int main()
{
    int a=10;
    int b=20;
    int c=a+b;
    cout<<a;
    cout<<b;
    cout<<c;
    return 0;
}`;

fs.writeFileSync('temp_valid.cpp', validCode, 'utf8');
try {
  execSync('C:\\MinGW\\bin\\g++.exe temp_valid.cpp -o temp_valid.exe', { stdio: 'pipe' });
  const runOut = execSync('temp_valid.exe', { timeout: 3000, stdio: 'pipe' });
  console.log('PROGRAM OUTPUT:\n' + runOut.toString());
} catch (err) {
  console.log('ERROR:\n' + err.message);
} finally {
  if (fs.existsSync('temp_valid.cpp')) fs.unlinkSync('temp_valid.cpp');
  if (fs.existsSync('temp_valid.exe')) fs.unlinkSync('temp_valid.exe');
}
