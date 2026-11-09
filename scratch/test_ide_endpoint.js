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

async function run() {
  console.log("--- TESTING CODE 1 (Screenshot 1 errors) ---");
  const r1 = await fetch('http://localhost:3000/api/ide/compile-and-run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: code1 })
  }).then(r => r.json());
  console.log("Result 1:", r1);

  console.log("\n--- TESTING CODE 2 (Screenshot 2 errors) ---");
  const r2 = await fetch('http://localhost:3000/api/ide/compile-and-run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: code2 })
  }).then(r => r.json());
  console.log("Result 2:", r2);

  console.log("\n--- TESTING VALID CODE ---");
  const r3 = await fetch('http://localhost:3000/api/ide/compile-and-run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: validCode })
  }).then(r => r.json());
  console.log("Result 3:", r3);
}

run().catch(console.error);
