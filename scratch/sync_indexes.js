const mongoose = require('mongoose');
const QuestionBank = require('../server/models/QuestionBank');
const Topic = require('../server/models/Topic');

async function syncIndexes() {
  await mongoose.connect('mongodb://localhost:27017/nigraan');
  console.log('Building QuestionBank compound indexes...');
  await QuestionBank.syncIndexes();
  const qbIndexes = await QuestionBank.collection.indexes();
  console.log('QuestionBank Indexes successfully established:');
  qbIndexes.forEach(idx => {
    console.log(`- ${idx.name}:`, JSON.stringify(idx.key));
  });

  console.log('\nBuilding Topic indexes...');
  await Topic.syncIndexes();
  const topicIndexes = await Topic.collection.indexes();
  console.log('Topic Indexes successfully established:');
  topicIndexes.forEach(idx => {
    console.log(`- ${idx.name}:`, JSON.stringify(idx.key));
  });

  await mongoose.disconnect();
}

syncIndexes().catch(console.error);

