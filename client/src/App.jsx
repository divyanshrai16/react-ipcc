import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useSearchParams } from 'react-router-dom';
import { ThemeProvider } from './contexts/ThemeContext';
import './styles/proctorshield.css';

// Pages
import LoginScreen from './LoginScreen';
import ScreenShareStep from './ScreenShareStep';
import FaceVerifyStep from './FaceVerifyStep';
import MobileCam from './MobileCam';
import ProctorDashboard from './ProctorDashboard';
import ExamInterface from './components/ExamInterface';
import LoginPage from './pages/LoginPage';
import AdminPage from './pages/AdminPage';
import StudentPage from './pages/StudentPage';
import TeacherPage from './pages/TeacherPage';
import ProtectedRoute from './components/ProtectedRoute';

function ExamFlow() {
  const [currentStep, setCurrentStep] = useState('login');
  const [sessionData, setSessionData] = useState(null);

  React.useEffect(() => {
    // Detect Tauri and handle a possible deep-link launch at startup.
    const isTauri = typeof window !== 'undefined' && !!window.__TAURI_INTERNALS__;
    if (!isTauri) return;

    (async () => {
      try {
        // Dynamically load Tauri only if available (avoid static Vite analysis)
        let invoke = null;
        try {
          // Use indirect import to avoid Vite static analysis
          if (typeof window !== 'undefined' && '@tauri-apps/api' in window) {
            invoke = window['__TAURI__']?.core?.invoke;
          }
        } catch (e) {
          console.warn('Tauri not available');
        }
        
        if (!invoke) return;
        
        const launchUrl = await invoke('get_launch_args');
        if (!launchUrl) return;

        // Parse launchUrl like: proctorshield://join?exam_code=...&token=...
        const url = new URL(launchUrl);
        const params = new URLSearchParams(url.search);
        const token = params.get('token');
        const examCode = params.get('exam_code');
        if (!token || !examCode) return;

        // Ask backend to fetch exam via the provided token
        const examRes = await fetch('/api/v1/tauri/fetch-exam', {
          method: 'GET',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!examRes.ok) return;
        const examData = await examRes.json();

        setSessionData({
          studentName: examData.student_name || 'Student',
          examId: examData.exam_id,
          submissionId: examData.submission_id,
          questions: examData.questions,
          erpToken: token,
        });
        setCurrentStep('exam');
      } catch (err) {
        console.warn('Tauri launch handling failed:', err);
      }
    })();
  }, []);

  const handleLoginSuccess = (data) => {
    setSessionData(data);
    setCurrentStep('screen_share');
  };

  const handleScreenShareSuccess = (screenStream) => {
    setSessionData((prev) => ({ ...prev, screenStream }));
    setCurrentStep('face_verify');
  };

  const handleFaceVerifySuccess = async () => {
    setCurrentStep('exam');
  };

  return (
    <div style={{ backgroundColor: '#0f172a', minHeight: '100vh', color: 'white' }}>
      {currentStep === 'login' && <LoginScreen onJoin={handleLoginSuccess} />}
      {currentStep === 'screen_share' && (
        <ScreenShareStep studentData={sessionData} onNext={handleScreenShareSuccess} />
      )}
      {currentStep === 'face_verify' && (
        <FaceVerifyStep studentData={sessionData} onNext={handleFaceVerifySuccess} />
      )}
      {currentStep === 'exam' && sessionData && (
        <ExamInterface
          studentName={sessionData.studentName || 'Student'}
          sessionData={sessionData}
          cameraId={sessionData.cameraId}
        />
      )}
    </div>
  );
}

function AppRouter() {
  const [searchParams] = useSearchParams();
  
  // Legacy query param support
  const mode = searchParams.get('mode');
  if (mode === 'mobile') {
    return <MobileCam />;
  }
  if (mode === 'proctor') {
    return <ProctorDashboard />;
  }
  if (mode === 'modern') {
    return <ExamInterface studentName="Divyansh Rai" />;
  }

  return (
    <Routes>
      {/* Default entry should be the role login page */}
      <Route path="/" element={<Navigate to="/login" replace />} />
      
      {/* React-converted static pages */}
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/admin"
        element={
          <ProtectedRoute roleRequired="admin">
            <AdminPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/student"
        element={
          <ProtectedRoute roleRequired="student">
            <StudentPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/teacher"
        element={
          <ProtectedRoute roleRequired="teacher">
            <TeacherPage />
          </ProtectedRoute>
        }
      />

        {/* Student exam setup flow, launched from the student dashboard */}
        <Route
          path="/exam-setup"
          element={
            <ProtectedRoute roleRequired="student">
              <ExamFlow />
            </ProtectedRoute>
          }
        />
      
      {/* Fallback */}
        <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <AppRouter />
      </ThemeProvider>
    </BrowserRouter>
  );
}
