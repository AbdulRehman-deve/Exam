const mongoose = require('mongoose');

async function showData() {
  await mongoose.connect('mongodb://localhost:27017/nigraan');
  const db = mongoose.connection.db;

  const collections = [
    'teachers',
    'students',
    'quizzes',
    'labs',
    'subjects',
    'enrollments',
    'sentemails',
    'notifications'
  ];

  console.log('================================================================');
  console.log('🍃 MONGODB DATABASE: nigraan (Live Collections Summary)');
  console.log('================================================================\n');

  for (const name of collections) {
    const count = await db.collection(name).countDocuments();
    const samples = await db.collection(name).find({}).limit(2).toArray();
    console.log(`📁 Collection: [${name.toUpperCase()}] (${count} Total Records)`);
    samples.forEach((s, idx) => {
      // Hide sensitive hashes for display
      delete s.password;
      delete s.otp_hash;
      console.log(`  Sample ${idx + 1}:`, JSON.stringify(s, null, 4));
    });
    console.log('\n----------------------------------------------------------------\n');
  }

  await mongoose.disconnect();
}

showData().catch(console.error);
