// ============================================================================
// Nigraan — JSON → MongoDB Migration Script
// Imports all existing nigraan_database.json data into MongoDB
// Usage: node server/scripts/migrate_to_mongo.js
// ============================================================================
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');

// Models
const Teacher       = require('../models/Teacher');
const Student       = require('../models/Student');
const Quiz          = require('../models/Quiz');
const Submission    = require('../models/Submission');
const Lab           = require('../models/Lab');
const LabSubmission = require('../models/LabSubmission');
const Subject       = require('../models/Subject');
const SentEmail     = require('../models/SentEmail');

const DB_FILE = path.join(__dirname, '../../nigraan_database.json');

async function migrate() {
  const uri = process.env.MONGO_URI || 'mongodb://localhost:27017/nigraan';
  console.log(`\n🔗 Connecting to MongoDB at ${uri}...`);
  await mongoose.connect(uri);
  console.log('✅ Connected to MongoDB\n');

  // Drop conflicting legacy index on quizzes & labs if present
  try {
    const qIdx = await mongoose.connection.db.collection('quizzes').indexes();
    if (qIdx.some(idx => idx.name === 'id_1')) {
      console.log('🧹 Dropping legacy index `id_1` on quizzes...');
      await mongoose.connection.db.collection('quizzes').dropIndex('id_1');
    }
    const lIdx = await mongoose.connection.db.collection('labs').indexes();
    if (lIdx.some(idx => idx.name === 'id_1')) {
      console.log('🧹 Dropping legacy index `id_1` on labs...');
      await mongoose.connection.db.collection('labs').dropIndex('id_1');
    }
  } catch (err) {
    // collection might not exist yet
  }

  if (!fs.existsSync(DB_FILE)) {
    console.warn('⚠️  nigraan_database.json not found. Nothing to migrate.');
    return;
  }
  const raw = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  let counts = { teachers: 0, students: 0, quizzes: 0, submissions: 0, labs: 0, lab_submissions: 0, subjects: 0, emails: 0 };

  // ── Teachers ──────────────────────────────────────────────────────────────
  if (raw.teachers && raw.teachers.length > 0) {
    for (const t of raw.teachers) {
      try {
        await Teacher.findOneAndUpdate(
          { username: (t.username || '').toLowerCase() },
          {
            teacher_id: t.id || t.teacher_id,
            username: (t.username || '').toLowerCase(),
            full_name: t.full_name,
            email: (t.email || '').toLowerCase(),
            department: t.department || 'Computer Science',
            password: t.password,
            created_at: t.created_at,
          },
          { upsert: true }
        );
        counts.teachers++;
      } catch (e) { console.warn(`  ⚠️ Teacher skip (${t.username}): ${e.message}`); }
    }
    console.log(`✅ Teachers migrated: ${counts.teachers}`);
  }

  // ── Students ──────────────────────────────────────────────────────────────
  if (raw.students && raw.students.length > 0) {
    for (const s of raw.students) {
      try {
        const normId = (s.student_id || '').trim().toUpperCase();
        await Student.findOneAndUpdate(
          { student_id: normId },
          {
            student_id: normId,
            full_name: s.full_name,
            email: (s.email || '').toLowerCase(),
            department: s.department || 'Computer Science',
          },
          { upsert: true }
        );
        counts.students++;
      } catch (e) { console.warn(`  ⚠️ Student skip (${s.student_id}): ${e.message}`); }
    }
    console.log(`✅ Students migrated: ${counts.students}`);
  }

  // ── Quizzes ───────────────────────────────────────────────────────────────
  if (raw.quizzes && raw.quizzes.length > 0) {
    for (const q of raw.quizzes) {
      try {
        const qid = q.id || q.quiz_id;
        await Quiz.findOneAndUpdate(
          { quiz_id: qid },
          {
            id: qid,
            quiz_id: qid,
            title: q.title,
            course_code: q.course_code || 'CS-201',
            quiz_type: q.quiz_type || 'Midterm Exam',
            class_section: q.class_section || 'BSCS-4A',
            teacher_name: q.teacher_name,
            access_code: q.access_code,
            duration_minutes: q.duration_minutes || 30,
            grace_period_minutes: q.grace_period_minutes || 0,
            instructions: q.instructions,
            questions: q.questions || [],
            is_active: q.is_active !== false,
          },
          { upsert: true }
        );
        counts.quizzes++;
      } catch (e) { console.warn(`  ⚠️ Quiz skip (${q.id}): ${e.message}`); }
    }
    console.log(`✅ Quizzes migrated: ${counts.quizzes}`);
  }

  // ── Submissions ───────────────────────────────────────────────────────────
  if (raw.submissions && raw.submissions.length > 0) {
    for (const s of raw.submissions) {
      try {
        const subId = s.id || s.submission_id;
        await Submission.findOneAndUpdate(
          { submission_id: subId },
          {
            submission_id: subId,
            student_id: (s.student_id || '').toUpperCase(),
            student_name: s.student_name,
            student_email: s.student_email,
            quiz_id: s.quiz_id,
            teacher_name: s.teacher_name,
            answers: s.answers || [],
            total_marks: s.total_marks || 0,
            obtained_marks: s.obtained_marks || 0,
            percentage: s.percentage || 0,
            grade: s.grade,
            is_late: s.is_late || false,
            tab_switches: s.tab_switches || 0,
            flagged: s.flagged || false,
            submitted_at: s.submitted_at || new Date(),
            time_taken_minutes: s.time_taken_minutes || 0,
          },
          { upsert: true }
        );
        counts.submissions++;
      } catch (e) { console.warn(`  ⚠️ Submission skip (${s.id}): ${e.message}`); }
    }
    console.log(`✅ Submissions migrated: ${counts.submissions}`);
  }

  // ── Labs ──────────────────────────────────────────────────────────────────
  if (raw.labs && raw.labs.length > 0) {
    for (const l of raw.labs) {
      try {
        const labId = l.id || l.lab_id;
        await Lab.findOneAndUpdate(
          { lab_id: labId },
          {
            id: labId,
            lab_id: labId,
            title: l.title,
            subject_id: l.subject_id,
            subject_name: l.subject_name,
            class_id: l.class_id,
            class_name: l.class_name,
            course_code: l.course_code,
            class_section: l.class_section,
            teacher_name: l.teacher_name,
            lab_number: l.lab_number,
            description: l.description,
            duration_minutes: l.duration_minutes || 60,
            total_marks: l.total_marks || 20,
            questions: l.questions || [],
            is_active: l.is_active !== false,
          },
          { upsert: true }
        );
        counts.labs++;
      } catch (e) { console.warn(`  ⚠️ Lab skip (${l.id}): ${e.message}`); }
    }
    console.log(`✅ Labs migrated: ${counts.labs}`);
  }

  // ── Lab Submissions ───────────────────────────────────────────────────────
  if (raw.lab_submissions && raw.lab_submissions.length > 0) {
    for (const ls of raw.lab_submissions) {
      try {
        const subId = ls.id || ls.submission_id;
        await LabSubmission.findOneAndUpdate(
          { submission_id: subId },
          {
            id: subId,
            submission_id: subId,
            lab_id: ls.lab_id,
            lab_number: ls.lab_number,
            lab_title: ls.lab_title,
            course_code: ls.course_code,
            class_section: ls.class_section,
            student_id: (ls.student_id || '').toUpperCase(),
            student_name: ls.student_name,
            student_email: ls.student_email,
            class_id: ls.class_id,
            questions_progress: ls.questions_progress || {},
            status: ls.status || 'SUBMITTED',
            submitted_at: ls.submitted_at_iso ? new Date(ls.submitted_at_iso) : (ls.submitted_at ? new Date() : null),
            submitted_at_iso: ls.submitted_at_iso,
            total_marks: ls.total_marks || 0,
            obtained_marks: ls.obtained_marks || 0,
            feedback: ls.feedback,
          },
          { upsert: true }
        );
        counts.lab_submissions++;
      } catch (e) { console.warn(`  ⚠️ Lab submission skip (${ls.id}): ${e.message}`); }
    }
    console.log(`✅ Lab Submissions migrated: ${counts.lab_submissions}`);
  }

  // ── Subjects ──────────────────────────────────────────────────────────────
  const rawSubjects = raw.lab_subjects || raw.subjects || [];
  if (rawSubjects.length > 0) {
    for (const s of rawSubjects) {
      try {
        await Subject.findOneAndUpdate(
          { subject_id: s.id || s.subject_id },
          {
            subject_id: s.id || s.subject_id,
            code: s.code,
            name: s.name,
            department: s.department,
            icon: s.icon || '📚',
            description: s.description,
            classes: s.classes || [],
          },
          { upsert: true }
        );
        counts.subjects++;
      } catch (e) { console.warn(`  ⚠️ Subject skip (${s.code}): ${e.message}`); }
    }
    console.log(`✅ Subjects migrated: ${counts.subjects}`);
  }

  // ── Sent Emails ───────────────────────────────────────────────────────────
  if (raw.sent_emails && raw.sent_emails.length > 0) {
    for (const e of raw.sent_emails.slice(0, 60)) {
      try {
        await SentEmail.findOneAndUpdate(
          { email_id: e.id },
          {
            email_id: e.id,
            from: e.from,
            reply_to: e.reply_to,
            to: e.to,
            subject: e.subject,
            text: e.text,
            html: e.html,
            smtp_delivered: e.smtp_delivered,
            delivery_method: e.delivery_method || 'simulated',
            message_id: e.message_id,
            sent_at: e.sent_at,
          },
          { upsert: true }
        );
        counts.emails++;
      } catch (e2) {}
    }
    console.log(`✅ Sent emails migrated: ${counts.emails}`);
  }

  console.log('\n🎉 Migration complete!');
  console.log('   Summary:', counts);
  await mongoose.disconnect();
}

migrate().catch(err => { console.error('❌ Migration failed:', err.message); process.exit(1); });
