# 🖥️ Nigraan Frontend

This directory contains the user interface and browser portals for the Nigraan Examination & Proctoring Platform.

## 📂 Structure
- `student_portal.html` — The main candidate examination gate, OTP login, live test view with Dev-C++ toolbar, and past records dossier.
- `student_portal.css` — High-performance responsive styling with light and dark theme variables for the Student Portal.
- `teacher_portal.html` — Faculty surveillance dashboard, 3-level class & subject exam hierarchy roster, exam builder, and submissions manager.
- `teacher_portal.css` — Modern styling for the Faculty surveillance and evaluation dashboard.
- `index.html` — Main institutional landing and unified portal selector.
- `index.css` — Landing page styling.
- `nigraan_pro_secure_quiz_evaluation_with_dev_c.html` — Legacy standalone secure test view.
- `html2pdf.bundle.min.js` — Client-side official PDF generation engine.

## 🚀 Running Independently
To preview the frontend locally with any static server:
```bash
npx serve -p 3000 .
```
Or run the full-stack server from the root directory:
```bash
npm start
```

