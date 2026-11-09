// ============================================================================
// Migration Script: Organize all Student & Teacher Profiles into Backend Folders
// ============================================================================
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const storageService = require('../server/services/storageService');
const Student = require('../server/models/Student');
const Teacher = require('../server/models/Teacher');

async function migrate() {
  console.log('🚀 Starting Profile Storage Organization Migration...');

  // Ensure directories
  const studentDir = storageService.STUDENT_PROFILES_DIR;
  const teacherDir = storageService.TEACHER_PROFILES_DIR;
  console.log('Students Profile Directory:', studentDir);
  console.log('Teachers Profile Directory:', teacherDir);

  // 1. Migrate any files from legacy uploads/avatars/ to uploads/profiles/students/
  const legacyAvatarsDir = path.join(__dirname, '..', 'uploads', 'avatars');
  if (fs.existsSync(legacyAvatarsDir)) {
    const legacyFiles = fs.readdirSync(legacyAvatarsDir);
    console.log(`Found ${legacyFiles.length} legacy files in uploads/avatars/`);
    legacyFiles.forEach(file => {
      const src = path.join(legacyAvatarsDir, file);
      const dest = path.join(studentDir, file);
      fs.copyFileSync(src, dest);
      console.log(` -> Copied ${file} to uploads/profiles/students/`);
    });
  }

  // 2. Connect to MongoDB
  await mongoose.connect('mongodb://localhost:27017/nigraan');

  // 3. Migrate Teacher Profiles in MongoDB
  const teachers = await Teacher.find({});
  console.log(`Inspecting ${teachers.length} teachers in MongoDB...`);
  for (const t of teachers) {
    const rawPic = t.profile_picture || t.avatar_url;
    if (rawPic && typeof rawPic === 'string' && rawPic.startsWith('data:image/')) {
      console.log(`Extracting raw base64 profile picture for teacher: ${t.username}`);
      const saved = await storageService.saveProfilePicture({
        userType: 'teacher',
        userId: t.username,
        dataOrBuffer: rawPic
      });
      t.profile_picture = saved.relativeUrl;
      t.avatar_url = saved.relativeUrl;
      await t.save();
      console.log(` ✅ Updated teacher ${t.username} -> ${saved.relativeUrl}`);
    }
  }

  // 4. Migrate Student Profiles in MongoDB
  const students = await Student.find({});
  console.log(`Inspecting ${students.length} students in MongoDB...`);
  let updatedStudents = 0;
  for (const s of students) {
    // Check if file exists in student profiles directory
    const existingUrl = storageService.getProfilePictureUrl({ userType: 'student', userId: s.student_id });
    if (existingUrl && (!s.avatar || !s.profile_picture)) {
      s.avatar = existingUrl;
      s.profile_picture = existingUrl;
      await s.save();
      updatedStudents++;
      console.log(` ✅ Linked existing profile photo for student ${s.student_id} -> ${existingUrl}`);
    }
  }

  // 5. Update nigraan_database.json paths
  const dbPath = path.join(__dirname, '..', 'nigraan_database.json');
  if (fs.existsSync(dbPath)) {
    const raw = fs.readFileSync(dbPath, 'utf8');
    const data = JSON.parse(raw);
    let jsonUpdated = 0;

    if (Array.isArray(data.students)) {
      data.students.forEach(s => {
        if (s.avatar && s.avatar.startsWith('/uploads/avatars/')) {
          const filename = path.basename(s.avatar);
          s.avatar = `/uploads/profiles/students/${filename}`;
          s.profile_picture = s.avatar;
          jsonUpdated++;
        }
      });
    }

    if (Array.isArray(data.teachers)) {
      data.teachers.forEach(t => {
        if (t.username && t.username.toLowerCase() === 'abdulrehman') {
          const pic = storageService.getProfilePictureUrl({ userType: 'teacher', userId: t.username });
          if (pic) {
            t.profile_picture = pic;
            t.avatar_url = pic;
            jsonUpdated++;
          }
        }
      });
    }

    if (jsonUpdated > 0) {
      fs.writeFileSync(dbPath, JSON.stringify(data, null, 2), 'utf8');
      console.log(` ✅ Updated ${jsonUpdated} records in nigraan_database.json`);
    }
  }

  await mongoose.disconnect();
  console.log('🎉 Migration Completed Successfully!');
}

migrate().catch(console.error);

