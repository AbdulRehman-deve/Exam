# 🛡️ Nigraan — Secure Examination, Lab Evaluation & Anti-Cheat Platform with Dev-C++

Nigraan is a modern, enterprise-grade, high-integrity **Secure Examination, Practical Lab Evaluation, and Academic Assessment Platform** designed for universities, colleges, and instructors. It provides strict anti-cheat browser lockdown, single-workstation session locking, live Google SMTP email OTP authentication, an integrated Dev-C++ 5.11 workspace with interactive C++ execution, dynamic question creation with custom marks, and comprehensive subject-wise hierarchical management for both teachers and students.

---

## 🌟 Key Features

### 1. Subject-Wise Examination & Lab Hierarchy (Teacher Portal)
- **3-Level Structured Navigation:**
  - **Level 1 — Academic Classes View:** Filter by institutional class sections (`BSCS-4A`, `BSCS-3A`, `BSCS-3B`, `BSAI-5B`, etc.) with class-wise assessment count badges.
  - **Level 2 — Course Subjects View:** Browse courses under the chosen class (`CS-401 Database Systems`, `CS-301 Data Structures`, `CS-201 OOP`, etc.) with dedicated counters for **Quizzes & Theory Exams Conducted** and **Practical Lab Evaluations Conducted**.
  - **Level 3 — Exam Workspace & Submissions:**
    - **Examination Roster & History:** Lists all scheduled and conducted exams for that specific class and subject, showing titles, duration, question count, total marks, and active status.
    - **Exam Configuration Builder:** Create new quizzes and practical evaluations with custom questions, marks, and time limits.
    - **Assigned Question Manager:** Reorder, configure, and manage questions with granular point weights.
- **Single-Line Submissions Filter Bar:**
  - Clean, responsive horizontal controls bar organizing `[📚 Subject Dropdown]`, `[🔍 Real-Time Student Search]`, and `[🔢 Roll No / Score Sort Dropdown]` in a single row without duplicated or redundant controls.
  - Submissions filterable by grading status (`All Submissions`, `Graded`, `Pending Review`, `Auto-Submitted`).
  - One-click **📥 Export Class Results (CSV)** for departmental record-keeping.

---

### 2. Subject-Wise Academic Dossier & Evaluations (Student Portal)
- **Pre-Exam Gate Subject Summary:**
  - Before entering an exam access key, students view dynamic summary cards displaying their enrolled subjects and the total number of quizzes and labs conducted vs completed.
- **My Exam Records & Evaluations Dashboard:**
  - **5 Top Academic Metrics:** Total Assessments Completed, Quizzes & Exams, Practical Lab Evaluations, Cumulative Score %, and Proctoring Integrity Score.
  - **Subject Dossier Cards Grid:** Visual cards for each registered course subject detailing:
    - Quizzes Taken vs Total Quizzes Conducted
    - Practical Labs Completed vs Total Labs Conducted
    - Total Marks Obtained / Maximum Weightage
    - Percentage and Letter Grades (`A+`, `A`, `B+`, `B`, etc.)
    - Interactive "Filter Records" chip.
  - **Multi-Faceted Assessment Log:**
    - Filter records by interactive subject chips and assessment types (`All Types`, `📝 Quizzes`, `💻 Lab Evaluations`).
    - Live search by assessment title, course code, or teacher name.
    - Detailed evaluation modal to inspect submitted answers or compiled Dev-C++ source code alongside instructor remarks and forensic integrity audits.

---

### 3. Personal Email OTP Authentication & Single-Workstation Lock
- **Live Google SMTP Dispatch:**
  - Integrated with Gmail SMTP (`smtp.gmail.com:587`).
  - Verification OTP is dispatched strictly to the **student's personal email address** entered at login time.
  - Includes full support for Google 2-Step Verification and 16-character Google App Passwords.
- **Cryptographic Security & Anti-Spam Protections:**
  - 6-digit cryptographically random OTP generation.
  - 5-minute expiration countdown with visual UI timer.
  - 60-second cooldown rate limiting per email to prevent spam.
  - 5-attempt brute-force lockout: Code is instantly invalidated upon 5 incorrect attempts.
- **Strict Single Active Session Per Student ID:**
  - Prevents concurrent logins from multiple computers or tabs. If a student is active on one workstation, any second attempt is rejected immediately:
    > `⚠️ Access Denied: Student ID [FA22-BCS-005] is ALREADY LOGGED IN on another workstation. Concurrent logins are prohibited!`
  - Includes a 5-minute grace engine for accidental connection drops with automated heartbeat tracking.

---

### 4. Integrated Dev-C++ 5.11 Workspace Toolbar
- **Docked IDE Alongside Questions:**
  - Dedicated Dev-C++ 5.11 IDE panel allowing students to write, build, test, and debug code directly within the exam environment.
  - **Toolbar Shortcuts:** New File, Save, Compile (`F9`), Run (`F10`), Compile & Run (`F11`), and Rebuild All (`F12`).
  - **Interactive Terminal:** Windows CMD-style console terminal handling standard output and interactive keyboard inputs (`cin`).
  - **Insert Code into Answer:** One-click button transferring verified C++ code directly into the question paper's answer box.
  - Submissions archived to both `db.lab_submissions` and `db.submissions`.

---

### 5. Fullscreen Lockdown & Real-Time Anti-Cheat Proctoring
- **Strict Browser Lockdown:**
  - Automatic full-screen enforcement on exam start.
  - Exiting fullscreen or pressing `Esc`/`F11` triggers an immediate security alert overlay and records a violation.
  - Window blur, Alt-Tab, and tab switching detected instantly via `visibilitychange` and `window.blur` listeners.
  - Text selection, right-click context menu, and browser developer tools (`F12`, `Ctrl+Shift+I`, `Ctrl+U`) strictly disabled.
  - `beforeunload` interceptors prevent accidental browser closure or reloads.
- **Automated Forensic Violation Screenshots:**
  - High-resolution visual screenshot captured at the exact millisecond of every detected security violation.
  - Watermarked with incident type (`WINDOW_BLUR`, `TAB_SWITCH`, `FULLSCREEN_EXIT`), student credentials, timestamp, and SHA-256 evidence hash.
  - Live proctoring evidence gallery available to instructors in the Teacher Portal.

---

### 6. Continuous Auto-Save & Zero-Grace Hard Cutoff
- **Real-Time Auto-Save:**
  - Every keystroke, MCQ selection, theory response, and Dev-C++ code edit is continuously synchronized with the server.
- **Instant Auto-Submit at 00:00:**
  - No grace period: The moment the timer concludes, the exam is automatically finalized and submitted (`AUTO_SUBMITTED`).
  - Inputs and IDE are locked to prevent tampering.
  - Manual submission attempts after duration expiry are strictly rejected (`EXAM_TIME_EXPIRED`).

---

### 7. Official PDF Examination Report
- **University-Standard Forensic Transcript:**
  - Formatted with official university header, reference barcode, and timestamp.
  - Strictly named after the student's registration number (e.g. `Nigraan_Report_FA22-BCS-005.pdf`).
  - Includes student details, marks breakdown, question-by-question analysis, complete Dev-C++ source code, and embedded proctoring screenshots with timestamps.
  - Print-ready with specialized `@media print` styling and one-click PDF download.

---

### 8. Full MERN Stack Architecture
- **Backend:** Node.js & Express 5 REST API with modular routers (`/server/routes/`).
- **Database:** Dual-engine persistence supporting MongoDB (Mongoose models) and fallback atomic JSON database (`nigraan_database.json`).
- **Frontend:** Responsive, ultra-clean English user interfaces for Student Portal, Teacher Portal, and Main Examination Portal.

---

## 🛠️ Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend Runtime** | Node.js (v18+), Express 5 |
| **Database** | MongoDB / Mongoose, Local JSON Engine |
| **Email Service** | Nodemailer (Gmail SMTP with App Password) |
| **Security & Auth** | Node Crypto (OTP), Single Session Lock, Forensic Watermarking |
| **IDE & Compiler** | Dev-C++ 5.11 Emulated Environment / MinGW GCC Runner |
| **Frontend** | Vanilla JavaScript (ES6+), HTML5, CSS3 Variables, html2pdf.js |
| **Testing** | Native Node.js Test Harnesses (Urdu Check, Hierarchy, OTP, Core Suite) |

---

## 🚀 Getting Started

### 1. Prerequisites
- [Node.js](https://nodejs.org/) (v18.0.0 or higher)
- [MongoDB](https://www.mongodb.com/) (Optional: JSON engine works out-of-the-box)
- Gmail account for outgoing email OTPs

### 2. Installation
```bash
# Clone the repository
git clone https://github.com/abdulrehmanhamid107-sketch/Exam-Portal.git
cd Exam-Portal

# Install dependencies
npm install
```

### 3. Environment Configuration
Create a `.env` file in the root directory (refer to `.env.example`):
```env
PORT=3000
NODE_ENV=development

# MongoDB Connection URI
MONGO_URI=mongodb://localhost:27017/nigraan

# Gmail SMTP Configuration
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_16_char_google_app_password
SMTP_FROM="Nigraan Examination Portal <your_email@gmail.com>"
SMTP_REPLY_TO="your_email@gmail.com"

# OTP Security Parameters
OTP_SECRET=your_random_cryptographic_secret
OTP_EXPIRY_MINUTES=5
OTP_RESEND_COOLDOWN_SECONDS=60
OTP_MAX_VERIFY_ATTEMPTS=5
```

> [!NOTE]
> **Gmail App Password Setup:**
> 1. Go to [Google Account Security](https://myaccount.google.com/security) and turn **ON** 2-Step Verification.
> 2. Search for **App passwords** in the top search bar.
> 3. Generate a 16-character App Password (e.g., `xxxx xxxx xxxx xxxx`) and paste it as `SMTP_PASS` in your `.env`.

### 4. Running the Server
```bash
# Start the Nigraan server
npm start

# Or run in development mode with nodemon
npm run dev
```

The portal will be live at:
- **Student Portal:** `http://localhost:3000/student_portal.html`
- **Teacher Portal:** `http://localhost:3000/teacher_portal.html`
- **Main Portal:** `http://localhost:3000/`
- **Health Check:** `http://localhost:3000/api/health`

---

## 🧪 Automated Test Verification

Nigraan includes a comprehensive suite of automated verification scripts:

```bash
# 1. Full Examination & Proctoring Security Test Suite (22 Scenarios)
node test_suite.js

# 2. Email OTP, Rate Limiting & Lockout Tests (12 Scenarios)
node test_email_otp.js

# 3. Class/Subject Hierarchy & Submissions Filter Tests (48 Scenarios)
node test_exam_hierarchy_and_submissions.js

# 4. Strict English UI Compliance Check (0 Urdu characters in frontend code)
node test_urdu.js

# 5. Academic Question Bank & Topics Count Tests
node test_academic_topics_counts.js
```

### Test Suite Status Summary:
- ✅ **`test_suite.js`:** 22 / 22 Passed (100%)
- ✅ **`test_email_otp.js`:** 12 / 12 Passed (100%)
- ✅ **`test_exam_hierarchy_and_submissions.js`:** 48 / 48 Passed (100%)
- ✅ **`test_urdu.js`:** 0 Urdu characters across HTML/CSS/JS (100% Passed)
- ✅ **Health Check (`/api/health`):** Status Online

---

## 📁 Project Directory Structure

```
├── server.js                      # Express server, REST endpoints, and OTP dispatch
├── index.html                     # Main portal landing page
├── index.css / index.js           # Main landing styles and interactive scripts
├── student_portal.html            # Student exam gate, live test environment, & records
├── student_portal.css             # Student portal styling & responsive layouts
├── teacher_portal.html            # Faculty surveillance, exam builder, & submissions
├── teacher_portal.css             # Teacher portal styling & responsive layouts
├── server/
│   ├── config/db.js               # MongoDB connection setup
│   ├── models/                    # Mongoose schemas (Quiz, Student, Teacher, etc.)
│   ├── routes/                    # Modular Express REST API route handlers
│   └── services/                  # Email service, MAC service, storage service
├── test_suite.js                  # Core 22-test automated harness
├── test_email_otp.js              # 12-test OTP security and SMTP harness
├── test_exam_hierarchy_and_submissions.js # 48-test hierarchy and roster harness
├── test_urdu.js                   # Pure English UI compliance check
├── nigraan_database.json          # Atomic JSON database persistence
└── .env.example                   # Environment configuration template
```

---

## 🔒 Security & Academic Integrity Statement

Nigraan enforces strict academic honesty policies through automated technological controls. It is built to ensure fair, transparent, and authentic evaluations without requiring invasive third-party kernel drivers or proprietary software installations.

---

## 📄 License
This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.
