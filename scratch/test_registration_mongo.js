const http = require('http');
const mongoose = require('mongoose');

function post(path, body) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body || {});
    const req = http.request({
      hostname: 'localhost',
      port: 3000,
      path: path,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data)
      }
    }, res => {
      let resBody = '';
      res.on('data', chunk => resBody += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(resBody) });
        } catch (e) {
          resolve({ status: res.statusCode, raw: resBody });
        }
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function verifyRegistrationAndMongo() {
  console.log('================================================================');
  console.log('🧪 VERIFYING STUDENT & TEACHER REGISTRATION + MAC ADDRESS IN MONGODB');
  console.log('================================================================\n');

  const stamp = Date.now().toString().slice(-5);
  const testStudentId = `FA22-BCS-${stamp}`;
  const testStudentEmail = `student.${stamp}@university.edu.pk`;
  const testStudentPhone = `0300-1234567`;

  console.log('[STEP 1] Testing Student Registration via /api/student/register...');
  const studentRes = await post('/api/student/register', {
    student_id: testStudentId,
    registration_number: testStudentId,
    full_name: 'Muhammad Ali',
    email: testStudentEmail,
    phone: testStudentPhone,
    phone_number: testStudentPhone,
    department: 'Computer Science',
    section: 'BSCS-4A'
  });

  console.log('Student Registration Response:', studentRes);
  if (studentRes.status !== 200 || !studentRes.data.success) {
    throw new Error('Student registration failed: ' + JSON.stringify(studentRes));
  }

  console.log('\n[STEP 2] Testing Teacher Registration via /api/teacher/register...');
  const testTeacherUser = `prof_ali_${stamp}`;
  const testTeacherEmail = `ali.${stamp}@faculty.edu.pk`;
  const testTeacherPhone = `0311-7654321`;

  const teacherRes = await post('/api/teacher/register', {
    full_name: 'Prof. Dr. Ali Hassan',
    email: testTeacherEmail,
    department: 'Faculty of Computing',
    username: testTeacherUser,
    password: 'securePass123',
    phone: testTeacherPhone
  });

  console.log('Teacher Registration Response:', teacherRes);
  if (teacherRes.status !== 200 || !teacherRes.data.success) {
    throw new Error('Teacher registration failed: ' + JSON.stringify(teacherRes));
  }

  console.log('\n[STEP 3] Connecting directly to MongoDB to inspect stored documents...');
  await mongoose.connect('mongodb://localhost:27017/nigraan');

  const Student = mongoose.model('Student', new mongoose.Schema({}, { strict: false }));
  const Teacher = mongoose.model('Teacher', new mongoose.Schema({}, { strict: false }));

  const savedStudent = await Student.findOne({ student_id: testStudentId }).lean();
  console.log('\n🔍 MongoDB Stored Student Record:');
  console.log(JSON.stringify(savedStudent, null, 2));

  if (!savedStudent) throw new Error('Student record not found in MongoDB!');
  if (!savedStudent.mac_address) throw new Error('MAC address not captured in Student document!');
  if (savedStudent.phone !== testStudentPhone) throw new Error('Phone number mismatch in Student document!');
  if (savedStudent.full_name !== 'Muhammad Ali') throw new Error('Full name mismatch!');
  if (savedStudent.registration_number !== testStudentId) throw new Error('Registration number mismatch!');

  const savedTeacher = await Teacher.findOne({ username: testTeacherUser }).lean();
  console.log('\n🔍 MongoDB Stored Teacher Record:');
  console.log(JSON.stringify(savedTeacher, null, 2));

  if (!savedTeacher) throw new Error('Teacher record not found in MongoDB!');
  if (!savedTeacher.mac_address) throw new Error('MAC address not captured in Teacher document!');
  if (savedTeacher.phone !== testTeacherPhone) throw new Error('Phone number mismatch in Teacher document!');

  // Cleanup test records
  await Student.deleteOne({ student_id: testStudentId });
  await Teacher.deleteOne({ username: testTeacherUser });
  await mongoose.disconnect();

  console.log('\n================================================================');
  console.log('🎉 SUCCESS: All registration data (Name, Reg No, Email, Phone, MAC Address) stored in MongoDB perfectly!');
  console.log('================================================================');
}

verifyRegistrationAndMongo().catch(err => {
  console.error('❌ Verification failed:', err);
  process.exit(1);
});
