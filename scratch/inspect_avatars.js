const mongoose = require('mongoose');
const fs = require('fs');
const Student = require('../server/models/Student');
const Teacher = require('../server/models/Teacher');

async function inspect() {
  await mongoose.connect('mongodb://localhost:27017/nigraan');

  const studentsWithAvatar = await Student.find({ $or: [{ avatar: { $exists: true, $ne: '' } }, { profile_picture: { $exists: true, $ne: '' } }] });
  console.log('MongoDB Students with avatar/pic:', studentsWithAvatar.length);
  studentsWithAvatar.forEach(s => console.log(' - Student:', s.student_id, s.avatar || s.profile_picture));

  const teachersWithPic = await Teacher.find({ $or: [{ profile_picture: { $exists: true, $ne: '' } }, { avatar_url: { $exists: true, $ne: '' } }] });
  console.log('MongoDB Teachers with pic:', teachersWithPic.length);
  teachersWithPic.forEach(t => console.log(' - Teacher:', t.username, (t.profile_picture || t.avatar_url).substring(0, 50)));

  await mongoose.disconnect();
}

inspect().catch(console.error);

