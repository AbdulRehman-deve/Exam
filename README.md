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
npm test
# Or: node tests/test_suite.js

# 2. Email OTP, Rate Limiting & Lockout Tests (12 Scenarios)
npm run test:otp
# Or: node tests/test_email_otp.js

# 3. Class/Subject Hierarchy & Submissions Filter Tests (48 Scenarios)
npm run test:exams
# Or: node tests/test_exam_hierarchy_and_submissions.js

# 4. Strict English UI Compliance Check (0 Urdu characters in frontend code)
npm run test:urdu
# Or: node tests/test_urdu.js

# 5. Run All Core Tests Combined
npm run test:all
```

### Test Suite Status Summary:
- ✅ **`test_suite.js`:** 22 / 22 Passed (100%)
- ✅ **`test_email_otp.js`:** 12 / 12 Passed (100%)
- ✅ **`test_exam_hierarchy_and_submissions.js`:** 48 / 48 Passed (100%)
- ✅ **`test_urdu.js`:** 0 Urdu characters across HTML/CSS/JS (100% Passed)
- ✅ **Health Check (`/api/health`):** Status Online

---

## 📁 Clean Monorepo Project Structure

```text
Exam-Portal/
├── frontend/                      # Client-Side UI & Portals
│   ├── index.html                 # Unified Portal Gate & Landing Page
│   ├── index.css                  # Theme & Global Layout Styles
│   ├── student_portal.html        # Candidate Exam Gate, Dev-C++ Workspace & Dossier
│   ├── student_portal.css         # Student Portal Dual Theme Styles
│   ├── teacher_portal.html        # Faculty Surveillance, 3-Level Hierarchy & Submissions
│   ├── teacher_portal.css         # Faculty Dashboard Styles
│   ├── nigraan_pro_secure_quiz... # Dedicated Proctoring & IDE Workspace
│   ├── html2pdf.bundle.min.js     # Client-Side PDF Transcripts Exporter
│   ├── package.json               # Standalone Frontend Scripts (npm start)
│   └── README.md                  # Frontend Architecture & Guide
│
├── backend/                       # Server Engines, APIs & Data Stores
│   ├── server.js                  # Core High-Integrity Server (Single-ID, Anti-Cheat, OTP)
│   ├── index.js                   # Modular Express MERN Application
│   ├── nigraan_database.json      # Atomic Database Store (290+ Quizzes & Records)
│   ├── config/                    # Database Configuration (db.js)
│   ├── models/                    # Mongoose Models (Quiz, Student, Teacher, Lab, etc.)
│   ├── routes/                    # REST API Endpoints (12 Route Modules)
│   ├── services/                  # Email OTP, Storage, and MAC Address Services
│   ├── scripts/                   # Migration & Maintenance Scripts
│   ├── package.json               # Backend Standalone Package Config
│   ├── README.md                  # Backend API Reference & Guide
│   └── .env.example               # Environment Configuration Template
│
├── tests/                         # Automated Test Suites & Verification
│   ├── test_helper.js             # Unified Path Resolution & Asset Loader
│   ├── test_suite.js              # 22 End-to-End System Tests
│   ├── test_email_otp.js          # 12 Email OTP & SMTP Tests
│   ├── test_exam_hierarchy_and... # 48 Hierarchy & Submissions Tests
│   ├── test_urdu.js               # Pure English UI Compliance Test
│   └── ...                        # Specialized Component Tests
│
├── api/                           # Vercel Serverless Function Adapter
│   └── index.js                   # Serverless Lambda Handler
│
├── uploads/                       # Persistent Student Avatars & Files
├── .env                           # Local Environment Secrets
├── package.json                   # Unified Root Scripts (npm start, npm test, etc.)
├── server.js                      # Root Delegation Bridge
├── vercel.json                    # Vercel Deployment Configuration
└── README.md                      # Complete Project Documentation
```

---

## 🔒 Security & Academic Integrity Statement

Nigraan enforces strict academic honesty policies through automated technological controls. It is built to ensure fair, transparent, and authentic evaluations without requiring invasive third-party kernel drivers or proprietary software installations.

---

## 📄 License
This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.
"# Nigraan" 
