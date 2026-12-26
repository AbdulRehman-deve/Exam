import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import HomePage from './pages/HomePage';
import StudentPortal from './pages/StudentPortal';
import TeacherPortal from './pages/TeacherPortal';
import LoginSecurityPage from './pages/LoginSecurityPage';
import Profile from './pages/Profile';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/student" element={<StudentPortal />} />
        <Route path="/student-portal" element={<StudentPortal />} />
        <Route path="/student_portal" element={<StudentPortal />} />
        <Route path="/teacher" element={<TeacherPortal />} />
        <Route path="/teacher-portal" element={<TeacherPortal />} />
        <Route path="/teacher_portal" element={<TeacherPortal />} />
        <Route path="/login" element={<LoginSecurityPage />} />
        <Route path="/security" element={<LoginSecurityPage />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
