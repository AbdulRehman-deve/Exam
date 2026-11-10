# ⚙️ Nigraan Backend

This directory houses the backend server engines, database persistence, REST API routes, real-time proctoring monitors, and outgoing Google SMTP email OTP dispatch for Nigraan.

## 📂 Structure
- `server.js` — Core REST API server, Single ID Lock, session heartbeats, and atomic JSON database synchronization.
- `index.js` — MERN Express entry point with MongoDB connection integration.
- `config/` — Database configuration (`db.js`).
- `models/` — Mongoose schemas for Students, Teachers, Quizzes, Submissions, ActiveSessions, Labs, and Enrollments.
- `routes/` — Modular REST endpoint handlers:
  - `auth.js` — Student and faculty credential verification.
  - `quiz.js` — Exam creation, retrieval, and 3-level academic roster lookups.
  - `student.js` — Candidate profile management and past exam history records.
  - `teacher.js` — Faculty profile management, class lists, and question banks.
  - `submission.js` — Paper finalization, auto-submission on timer expiry, and grading.
  - `session.js` — Real-time workstation heartbeats and violation evidence reporting.
  - `system.js` — Outgoing SMTP test dispatch and configuration.
  - `health.js` — Health status and database connectivity check.
- `services/` — Nodemailer SMTP email service, MAC verification, and file storage service.
- `nigraan_database.json` — High-integrity local JSON database store.
- `.env.example` — Environment template for PORT, MONGO_URI, and SMTP credentials.

## 🚀 Running Independently
From the backend directory:
```bash
# Core Server (Recommended)
node server.js

# Or MERN Express Server
node index.js
```

