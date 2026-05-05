/**
 * Example Integration Code
 * Copy and adapt these examples for your use case
 */

// ─── EXAMPLE 1: Login in a Custom Component ───
import { useState } from 'react';
import { useAuth } from '@/hooks/useAPI';

export function LoginForm() {
  const [examCode, setExamCode] = useState('');
  const [token, setToken] = useState('');
  const { isLoading, error, joinExam } = useAuth();

  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      const session = await joinExam(token);
      console.log('Logged in:', session);
      // Redirect to exam
      window.location.href = '/exam';
    } catch (err) {
      console.error('Login failed:', err);
    }
  };

  return (
    <form onSubmit={handleLogin}>
      <input
        value={examCode}
        onChange={(e) => setExamCode(e.target.value)}
        placeholder="Exam Code"
      />
      <input
        value={token}
        onChange={(e) => setToken(e.target.value)}
        placeholder="ERP Token"
        type="password"
      />
      <button type="submit" disabled={isLoading}>
        {isLoading ? 'Logging in...' : 'Login'}
      </button>
      {error && <p style={{ color: 'red' }}>{error}</p>}
    </form>
  );
}

// ─── EXAMPLE 2: Fetch and Display Exams ───
import { useEffect } from 'react';
import { useExams } from '@/hooks/useAPI';

export function ExamsList() {
  const { exams, isLoading, fetchStudentExams } = useExams();

  useEffect(() => {
    fetchStudentExams();
  }, []);

  if (isLoading) return <p>Loading exams...</p>;

  return (
    <div>
      <h2>Your Exams</h2>
      {exams.map((exam) => (
        <div key={exam.id}>
          <h3>{exam.name}</h3>
          <p>Date: {exam.date}</p>
          <p>Status: {exam.status}</p>
        </div>
      ))}
    </div>
  );
}

// ─── EXAMPLE 3: Admin Dashboard Data ───
import { useDashboard } from '@/hooks/useAPI';

export function AdminStats() {
  const { stats, isLoading, fetchDashboard } = useDashboard('admin');

  useEffect(() => {
    fetchDashboard();
    // Refresh every 30 seconds
    const interval = setInterval(fetchDashboard, 30000);
    return () => clearInterval(interval);
  }, []);

  if (isLoading) return <p>Loading dashboard...</p>;

  return (
    <div>
      <h2>Admin Dashboard</h2>
      {stats && (
        <>
          <p>Active Exams: {stats.activeExams}</p>
          <p>Total Students: {stats.totalStudents}</p>
          <p>System Status: {stats.systemStatus}</p>
        </>
      )}
    </div>
  );
}

// ─── EXAMPLE 4: Protected Route ───
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAPI';

export function ProtectedRoute({ children, requiredRole }) {
  const { session } = useAuth();

  if (!session) {
    return <Navigate to="/login" replace />;
  }

  if (requiredRole && session.role !== requiredRole) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

// Usage in App.jsx:
// <Route
//   path="/exam"
//   element={
//     <ProtectedRoute>
//       <ExamInterface />
//     </ProtectedRoute>
//   }
// />

// ─── EXAMPLE 5: Call Custom Backend API ───
import { useState } from 'react';

export function SubmitExamAnswers({ examCode, answers }) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  const submit = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL}/api/v1/exam/${examCode}/submit`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ answers }),
        }
      );

      if (!response.ok) {
        throw new Error('Submission failed');
      }

      const result = await response.json();
      alert('Exam submitted successfully!');
      return result;
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div>
      <button onClick={submit} disabled={isLoading}>
        {isLoading ? 'Submitting...' : 'Submit Exam'}
      </button>
      {error && <p style={{ color: 'red' }}>{error}</p>}
    </div>
  );
}

// ─── EXAMPLE 6: Real-time Alerts Polling ───
import { useState, useEffect } from 'react';
import { useDashboard } from '@/hooks/useAPI';

export function AlertsPanel() {
  const { alerts, refreshAlerts } = useDashboard('teacher');

  useEffect(() => {
    // Poll for new alerts every 5 seconds
    const interval = setInterval(refreshAlerts, 5000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div>
      <h3>Active Alerts ({alerts.length})</h3>
      {alerts.map((alert) => (
        <div key={alert.id} style={{ 
          padding: '10px', 
          marginBottom: '10px',
          backgroundColor: alert.severity === 'high' ? '#ff6b6b' : '#ffa500'
        }}>
          <p>{alert.message}</p>
          <small>{alert.student}: {alert.exam}</small>
        </div>
      ))}
    </div>
  );
}

// ─── EXAMPLE 7: Handle Network Errors ───
import { useCallback } from 'react';

export function useAPIWithRetry() {
  const [retryCount, setRetryCount] = useState(0);
  const MAX_RETRIES = 3;

  const fetchWithRetry = useCallback(async (url, options = {}) => {
    try {
      const response = await fetch(url, options);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      setRetryCount(0); // Reset on success
      return response.json();
    } catch (error) {
      if (retryCount < MAX_RETRIES) {
        setRetryCount((prev) => prev + 1);
        // Exponential backoff: 1s, 2s, 4s
        const delay = Math.pow(2, retryCount) * 1000;
        await new Promise((resolve) => setTimeout(resolve, delay));
        return fetchWithRetry(url, options);
      }
      throw error;
    }
  }, [retryCount]);

  return { fetchWithRetry, retryCount };
}

// ─── EXAMPLE 8: Theme-aware Components ───
import { useTheme } from '@/contexts/ThemeContext';

export function ThemeAwareComponent() {
  const { isDarkTheme, toggleTheme } = useTheme();

  return (
    <div style={{
      backgroundColor: isDarkTheme ? '#0f1117' : '#ffffff',
      color: isDarkTheme ? '#e8eaf2' : '#1a202c',
      padding: '20px',
      borderRadius: '8px'
    }}>
      <p>Current theme: {isDarkTheme ? 'Dark' : 'Light'}</p>
      <button onClick={toggleTheme}>
        Toggle Theme
      </button>
    </div>
  );
}

// ─── EXAMPLE 9: Form with Validation ───
import { useState } from 'react';

export function ExamSubmissionForm() {
  const [formData, setFormData] = useState({
    examCode: '',
    studentName: '',
    answers: ''
  });
  const [errors, setErrors] = useState({});

  const validate = () => {
    const newErrors = {};
    if (!formData.examCode.trim()) newErrors.examCode = 'Exam code required';
    if (!formData.studentName.trim()) newErrors.studentName = 'Name required';
    if (!formData.answers.trim()) newErrors.answers = 'Answers required';
    return newErrors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const newErrors = validate();
    
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    // Call API with validated data
    console.log('Submitting:', formData);
    setErrors({});
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    // Clear error on change
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <input
        name="examCode"
        value={formData.examCode}
        onChange={handleChange}
        placeholder="Exam Code"
      />
      {errors.examCode && <p style={{ color: 'red' }}>{errors.examCode}</p>}

      <input
        name="studentName"
        value={formData.studentName}
        onChange={handleChange}
        placeholder="Student Name"
      />
      {errors.studentName && <p style={{ color: 'red' }}>{errors.studentName}</p>}

      <textarea
        name="answers"
        value={formData.answers}
        onChange={handleChange}
        placeholder="Your Answers"
      />
      {errors.answers && <p style={{ color: 'red' }}>{errors.answers}</p>}

      <button type="submit">Submit</button>
    </form>
  );
}

// ─── EXAMPLE 10: Modal for Confirmations ───
import { useState } from 'react';

export function ConfirmSubmissionModal({ onConfirm, onCancel }) {
  const [isOpen, setIsOpen] = useState(false);

  const handleConfirm = async () => {
    await onConfirm();
    setIsOpen(false);
  };

  if (!isOpen) {
    return (
      <button onClick={() => setIsOpen(true)}>
        Submit Exam
      </button>
    );
  }

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0,0,0,0.5)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center'
    }}>
      <div style={{
        backgroundColor: 'white',
        padding: '20px',
        borderRadius: '8px',
        maxWidth: '400px'
      }}>
        <h2>Confirm Submission</h2>
        <p>Are you sure you want to submit your exam? This cannot be undone.</p>
        <div style={{ display: 'flex', gap: '10px' }}>
          <button onClick={handleConfirm}>Yes, Submit</button>
          <button onClick={() => { setIsOpen(false); onCancel?.(); }}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

// ─── Usage in your pages ───
// Just import and use in your components:
// import { LoginForm } from '@/examples/integrations';
// import { ExamsList } from '@/examples/integrations';
// import { AdminStats } from '@/examples/integrations';
// etc.
