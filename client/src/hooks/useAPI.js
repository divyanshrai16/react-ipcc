import { useState } from 'react';
import { authService, examService, dashboardService } from '../services/api';

/**
 * Hook for authentication
 */
export function useAuth() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  const joinExam = async (erpToken, clientType = 'desktop') => {
    setIsLoading(true);
    setError(null);
    try {
      const session = await authService.joinExam(erpToken, clientType);
      return session;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const getPreflightContext = async (erpToken) => {
    setIsLoading(true);
    setError(null);
    try {
      return await authService.getPreflightContext(erpToken);
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    authService.clearSession();
    setError(null);
  };

  return {
    isLoading,
    error,
    joinExam,
    getPreflightContext,
    logout,
    session: authService.getStoredSession(),
  };
}

/**
 * Hook for exams
 */
export function useExams() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [exams, setExams] = useState([]);

  const fetchStudentExams = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await examService.getStudentExams();
      setExams(data);
      return data;
    } catch (err) {
      setError(err.message);
      return [];
    } finally {
      setIsLoading(false);
    }
  };

  const getExamDetails = async (examCode) => {
    setIsLoading(true);
    setError(null);
    try {
      return await examService.getExamDetails(examCode);
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const submitExam = async (examCode, answers) => {
    setIsLoading(true);
    setError(null);
    try {
      return await examService.submitExam(examCode, answers);
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  return {
    isLoading,
    error,
    exams,
    fetchStudentExams,
    getExamDetails,
    submitExam,
  };
}

/**
 * Hook for dashboard
 */
export function useDashboard(role) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [stats, setStats] = useState(null);
  const [recentExams, setRecentExams] = useState([]);
  const [alerts, setAlerts] = useState([]);

  const fetchDashboard = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [statsData, examsData, alertsData] = await Promise.all([
        dashboardService.getStats(role),
        dashboardService.getRecentExams(role),
        role !== 'student' ? dashboardService.getAlerts() : Promise.resolve([]),
      ]);

      setStats(statsData);
      setRecentExams(examsData);
      if (role !== 'student') {
        setAlerts(alertsData);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const refreshAlerts = async () => {
    try {
      const alertsData = await dashboardService.getAlerts();
      setAlerts(alertsData);
    } catch (err) {
      console.error('Failed to refresh alerts:', err);
    }
  };

  return {
    isLoading,
    error,
    stats,
    recentExams,
    alerts,
    fetchDashboard,
    refreshAlerts,
  };
}
