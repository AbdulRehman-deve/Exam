# 🛡️ Nigraan — Secure Quiz & Evaluation Platform with Dev-C++

Nigraan is a modern, enterprise-grade, high-integrity **Secure Examination and Student Evaluation Platform** designed for universities, colleges, and instructors. It provides strict anti-cheat browser lockdown, concurrent session prevention, email OTP verification, an integrated Dev-C++ 5.11 workspace, dynamic question creation with custom marks, and complete role-based separation between students and instructors.

---

## 🌟 Key Features Implemented

### 1. Role-Based Access & Complete Student Isolation
- **Clean Student Portal (No Extra Controls):**
  - Before login, during the exam, and after submission, **students are completely isolated** from instructor controls, settings, metrics, and database managers.
  - A student ONLY sees their clean login form, their Question Paper, their countdown timer, and their sidebar Dev-C++ 5.11 workspace.
- **Instructor Portal Authentication:**
  - Instructors authenticate via a secure login modal (`admin` / `admin123`).
  - Upon authentication, full administrative controls unlock: Live Workstations Surveillance, Submissions & Grading, Exam & Question Management, and Database Manager.
  - A single-click "Exit Teacher Mode" immediately relocks the platform back to student mode.

### 2. Dynamic Question Creation & Custom Marks Management
- **Teacher Can Add Custom Questions:**
  - Instructors can add new questions directly from the dashboard:
    - **Multiple Choice Questions (MCQ):** Custom question statement, 4 choices, and designated correct answer.
    - **Theory / Descriptive Questions:** Open-ended conceptual answer fields with customizable student guidelines.
    - **Dev-C++ Coding Problems:** Problem statement and starter C++ template code.
- **Custom Marks Per Question:**
  - Instructors set custom marks for every single question (e.g. 5, 10, 15, 20 points).
  - The system automatically tallies total exam points (e.g., `50 Marks Total`).
  - The student's examination paper dynamically renders all teacher-created questions with their designated marks.
- **Edit & Delete Support:**
  - Instructors can edit existing questions or remove questions with one click.

### 3. Single-Session Lock & Personal Email OTP Authentication
- **Strict Single Active Login Per Student ID:** If a student is currently logged in on one computer/tab with their Student ID (e.g., `FA22-BCS-001`), any attempt to log in using the same ID from another machine or tab is **strictly blocked** with an immediate error:
  > `⛔ ACCESS DENIED: Student ID [FA22-BCS-001] is ALREADY LOGGED IN on another workstation. Concurrent logins are prohibited!`
- **Personal Email One-Time Password (OTP):** A secure 6-digit OTP code is generated and dispatched to the student's personal email address with a 5-minute expiration countdown. Includes a live interactive **Mailbox Simulator Modal** for instant demo and offline evaluation.
- **Placeholder Formatting:** Form fields utilize clean guidance placeholders (e.g., Student Full Name: `placeholder="e.g. Abdul Rehman"`).

### 4. Fullscreen Lockdown & Anti-Cheat System
- **Forced Fullscreen Mode:** Upon verifying OTP, the student immediately enters full-screen exam mode. Exiting fullscreen (via `Esc`, `F11`, etc.) triggers an instant full-screen alert overlay with security alarms and logs a violation to the instructor dashboard.
- **Window Minimize & Tab Switch Detection:** Utilizing `visibilitychange` and `window.blur` listeners, leaving or minimizing the exam window is immediately detected, counted, and recorded.
- **Window Close Prevention:** `beforeunload` interceptors prevent accidental closing or browser refreshes.
- **Zero Chatbots / Zero External Help:** The environment contains **strictly no external AI chatbots, no external search engines, and no helping material**. The student works only with the examination questions and the built-in Dev-C++ workspace.
- **Shortcut & Context Restrictions:** Right-click context menu, developer inspection tools (`F12`, `Ctrl+Shift+I`, `Ctrl+U`), and text selection on questions are disabled.

### 5. Integrated Dev-C++ 5.11 Workspace Toolbar
- A dedicated **Dev-C++ 5.11 IDE panel** docked directly alongside the exam questions:
  - **Toolbar Buttons:** New File, Save, Compile (`F9`), Run (`F10`), Compile & Run (`F11`), and Rebuild All (`F12`).
  - **C++ Code Editor:** Features line numbers gutter, syntax coloring for preprocessors (`#include <iostream>`, `using namespace std;`), variables, conditionals, loops, functions, and standard I/O (`cin`, `cout`, `endl`).
  - **Interactive Execution Terminal:** An interactive Windows CMD-style terminal supporting runtime simulation, standard output, and interactive user input (`cin`).
  - **📥 Insert Code into Answer:** Allows the student to transfer tested C++ source code directly into the exam question's answer box with a single click.

### 6. Continuous Auto-Save & Auto-Submit on Timer Expiry (No Grace Period)
- **Continuous Auto-Save Engine:**
  - Every keystroke, theory answer change, MCQ selection, and Dev-C++ code edit is continuously auto-saved to local state and synchronized with the backend.
  - An interactive auto-save status pill displays real-time timestamps (e.g., `💾 Auto-Saved (15:42:10)`).
- **Instant Auto-Submit at 00:00:**
  - No grace period: As per updated examination policy, the moment the countdown timer reaches `00:00`, the system automatically finalizes and auto-submits all completed answers and Dev-C++ source code.
  - Question inputs and Dev-C++ editor are immediately locked to prevent any late alterations.
  - Submissions are permanently recorded with status `AUTO_SUBMITTED` (`Auto-Submitted (Timer Concluded)`).
- **Strict Post-Expiry Rejection:** Any manual submission attempts made after the official duration has expired are strictly rejected by the server (`EXAM_TIME_EXPIRED`).

### 7. Automatic Visual Screenshot Capture on Security Violations
- **Real-Time Visual Snapshot Engine:**
  - Whenever a student triggers a security violation (window blur / alt-tab, tab switch, exiting fullscreen, devtools attempt), the platform captures an authentic, high-resolution visual screenshot of the student's exam screen at that exact instant.
  - Screenshots are digitally stamped with a forensic proctor watermark:
    - Incident Type (e.g., `[WINDOW_BLUR]`, `[TAB_SWITCH]`, `[FULLSCREEN_EXIT]`)
    - Exact Millisecond Timestamp
    - Student ID & Name
    - Active Question & Dev-C++ Editor Code State
    - Tamper-proof digital evidence hash (`SHA256`)
- **Student View:**
  - When an incident occurs, an immediate alert modal (`#violationAlertModal`) displays the captured screenshot to the student, warning them that the snapshot has been archived to the instructor surveillance portal.
  - Students can review their full incident dossier anytime via the `📷 View Captured Evidence` button in the exam toolbar.
- **Teacher Surveillance Evidence Gallery:**
  - Instructors can view all captured screenshots in real time:
    - In **Live Workstation Surveillance**, an interactive `📷 Evidence (X Shots)` button opens the **Proctoring Evidence Gallery** modal.
    - In **Submissions & Grading**, each student's submission record displays their captured screenshots side-by-side with their answers and Dev-C++ code for evaluation.
    - Full-resolution zoom and one-click "Download Screenshot" support.

### 8. Student Examination History & Session-Wise Transcripts
- **Past Records Lookup:**
  - Students can review all their historical examination sessions by clicking **"📜 My Exam Records"** in the top navigation or on the examination portal.
  - Displays session-wise records: Date & Time, Course Code, Exam Title, Exam Category (Quiz, Midterm, Lab Exam, etc.), Class/Section, Submission Status (On-Time / Auto-Submitted), Proctoring Violations count, and Score.
  - One-click access to **"📥 Official PDF Report"** for any completed exam session.

### 9. Official PDF Examination Report (Named with Registration Number)
- **Official Academic Transcript & Forensic Integrity Dossier:**
  - Automatically generates a publication-ready examination report formatted with official university header, crest, reference barcode, and timestamp.
  - **Strict Filename Standard:** Exported reports are strictly named after the student's registration number (e.g. `Nigraan_Report_FA22-BCS-001.pdf`).
  - **Embedded Evidence & Academic Content:**
    - Student particulars: Name, Registration Number, Email, Class/Section, Course Code, Assigned Examiner, Allocated Duration vs Elapsed Time.
    - Performance KPI cards: Submission Status (On-Time / Auto-Submitted), Marks Awarded vs Total Exam Weightage, and Proctor Integrity Status.
    - Complete Question-by-Question breakdown: Question statement, student's chosen answer (MCQ / Theory / Coding), correctness status, and points awarded.
    - Full Dev-C++ 5.11 source code submission.
    - Anti-cheat surveillance dossier: Embedded visual screenshots of every detected security breach with exact timestamps and incident classification.
  - Supports one-click **"🖨️ Print / Save as PDF"** (with custom `@media print` styling) and **"📥 Download Report"** (standalone offline document).

### 10. Teacher Self-Registration & Account Check Flow
- **Unregistered Faculty Detection:**
  - If an instructor enters unregistered credentials, the system informs them: *"Instructor account not found. Please register first"* and automatically redirects them to the registration tab.
- **Faculty Registration Form:**
  - Fields: Full Name & Academic Title, Official University Email, Department / Faculty, Desired Username, and Account Password.
  - Persists credentials securely to `nigraan_database.json` and client storage, simulates account confirmation email dispatch, and enables instant login.

### 11. Exam Categories, Class Sections & Strict Duration Enforcement
- **Comprehensive Exam Categories:**
  - In Exam Builder, instructors select from 5 official categories:
    1. `Quiz`
    2. `Lab Exam / Practical`
    3. `Midterm Exam`
    4. `Final Term Exam`
    5. `Class Evaluation / Assessment`
  - Supports custom `Class / Section` tagging (e.g., `BSCS-4A`, `SE-3B`).
- **Duration Boundary Validation (20m to 120m):**
  - Exam duration is strictly validated between **20 minutes and 2 hours (120 minutes)**.
  - Negative values or out-of-range durations are strictly rejected by both UI validation and server API.
- **Negative Countdown Timer Prevention:**
  - The live exam countdown timer is strictly clamped using non-negative math (`Math.max(0, ...)`), ensuring the clock **never displays negative numbers** under any condition.

### 12. Modern Dual Theme: Light Mode & Dark Mode System
- **Theme Switcher:**
  - Top navigation includes a persistent `☀️ Light Mode` / `🌙 Dark Mode` toggle button, saved in `localStorage`.
- **Crisp Text & Dropdown Contrast Fix:**
  - Form inputs, `<select>` dropdowns, and `<option>` elements have explicit foreground and background colors in both light and dark themes to prevent white-on-white or low-contrast text in all browsers.

### 13. Full MERN Stack Architecture (MongoDB, Express, React/Responsive Web, Node.js)
- **MongoDB + Mongoose Database Integration:**
  - Production-ready schema models for Teachers, Students, Quizzes, Submissions, ActiveSessions, Labs, LabSubmissions, Subjects, Notifications, Enrollments, and SentEmails.
  - Automatic JSON-to-MongoDB migration tool (`npm run db:migrate:mongo`).
- **Express 5 REST API:**
  - Modular routers under `server/routes/` for Auth, Student, Teacher, Quiz, Submission, Session, System, Lab, and Subject.
- **Portals & Single Page Web Architecture:**
  - Real-time Teacher & Student examination environments served via Express at `http://localhost:3000`.

---

## 🚀 How to Run the Application

### Option 1: Modern MERN Stack Server (Recommended)
1. Ensure MongoDB service is running (or set `MONGO_URI` in `.env`).
2. Run data migration (if importing from existing JSON):
   ```bash
   npm run db:migrate:mongo
   ```
3. Start the MERN server:
   ```bash
   npm start
   ```
4. Access the portals:
   - **Student Portal:** `http://localhost:3000/student_portal.html`
   - **Teacher Portal:** `http://localhost:3000/teacher_portal.html`
   - **Main Exam Portal:** `http://localhost:3000/`
   - **Health & DB Status:** `http://localhost:3000/api/health`

### Option 2: Legacy File-DB Server
```bash
npm run start:legacy
```

---

## 🧪 Automated Test Suite Verification

Run the comprehensive test suites to verify all functional and security criteria:
```bash
# Full Examination & Proctoring Test Suite (22 / 22 Tests Passed)
npm test

# Email OTP & Security Test Suite (12 / 12 Tests Passed)
npm run test:otp
```

### Verified Test Suite Status:
- `test_suite.js` (22 Scenarios): **100% Passed (22/22)**
- `test_email_otp.js` (12 Scenarios): **100% Passed (12/12)**
- MongoDB Database Connectivity: **Online & Verified**
- Outgoing SMTP Email Dispatch: **Connected & Verified**


