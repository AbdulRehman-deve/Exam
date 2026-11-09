const http = require('http');

http.get('http://localhost:3000/api/question-bank?limit=all', (res) => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => {
    const json = JSON.parse(data);
    console.log('Total questions in Question Bank:', json.total || json.questions?.length);
    const cs401Questions = json.questions.filter(q => q.course === 'CS-401');
    console.log('CS-401 questions count:', cs401Questions.length);
    console.log('CS-401 questions:', cs401Questions.map(q => ({ id: q.id, title: q.title, topic: q.topic })));
  });
});

