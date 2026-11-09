async function debugTest6() {
  const BASE_URL = 'http://localhost:3000';
  const resLab = await fetch(`${BASE_URL}/api/labs`);
  const dataLab = await resLab.json();
  const targetLab = dataLab.labs[0];
  const originalQuestions = [...(targetLab.questions || [])];
  const initialTaskCount = originalQuestions.length;

  const importedTask = {
    id: Date.now() + 100,
    title: 'Imported Floyd Cycle Task',
    type: 'coding',
    marks: 15,
    statement: 'Imported from Question Bank: Detect cycle in linked list.',
    hints: 'O(1) auxiliary space.'
  };
  targetLab.questions.push(importedTask);

  const resSave = await fetch(`${BASE_URL}/api/labs/save`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(targetLab)
  });
  console.log('STATUS:', resSave.status);
  const dataSave = await resSave.json();
  console.log('RESPONSE:', dataSave);
}
debugTest6();

