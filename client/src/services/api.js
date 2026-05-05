/**
 * ProctorShield API Service
 * Centralized API client for backend communication
 */

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

class APIError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

const getSessionToken = () => {
  try {
    // Support multiple storage formats: full session object or raw token
    const rawSession = localStorage.getItem('exam_session');
    if (rawSession) {
      try {
        const parsed = JSON.parse(rawSession);
        if (parsed?.token) return parsed.token;
      } catch {
        // fallthrough
      }
    }

    const rawToken = localStorage.getItem('token') || localStorage.getItem('auth_token');
    if (rawToken) return rawToken;
    return null;
  } catch {
    return null;
  }
};

const getAuthHeaders = () => {
  const token = getSessionToken();
  return token
    ? {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      }
    : { 'Content-Type': 'application/json' };
};

// ─── Authentication Service ───
export const authService = {
  /**
   * Join an exam with JWT token from ERP
   */
  async joinExam(erpToken, clientType = 'desktop') {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/join-exam`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          erp_jwt_token: erpToken,
          client_type: clientType,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new APIError(response.status, error.detail || 'Failed to join exam', error);
      }

      const data = await response.json();
      // Store auth data
      localStorage.setItem('exam_session', JSON.stringify(data));
      return data;
    } catch (error) {
      console.error('Join exam error:', error);
      throw error;
    }
  },

  /**
   * Get student info before joining exam
   */
  async getPreflightContext(erpToken) {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/preflight-context`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          erp_jwt_token: erpToken,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new APIError(response.status, error.detail || 'Failed to get context', error);
      }

      return await response.json();
    } catch (error) {
      console.error('Preflight context error:', error);
      throw error;
    }
  },

  /**
   * Get proctor token for monitoring exam
   */
  async getProctorToken(examCode) {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/proctor-token/${examCode}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const error = await response.json();
        throw new APIError(response.status, error.detail || 'Failed to get proctor token', error);
      }

      return await response.json();
    } catch (error) {
      console.error('Proctor token error:', error);
      throw error;
    }
  },

  /**
   * Get stored exam session
   */
  getStoredSession() {
    const stored = localStorage.getItem('exam_session');
    return stored ? JSON.parse(stored) : null;
  },

  /**
   * Clear exam session
   */
  clearSession() {
    localStorage.removeItem('exam_session');
  },
};

// ─── Dashboard Service ───
export const dashboardService = {
  /**
   * Get dashboard stats
   */
  async getStats(role) {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/stats?role=${role}`, {
        method: 'GET',
        headers: this._getHeaders(),
      });

      if (!response.ok) {
        throw new APIError(response.status, 'Failed to fetch stats');
      }

      return await response.json();
    } catch (error) {
      console.error('Stats error:', error);
      return null;
    }
  },

  /**
   * Get recent exams
   */
  async getRecentExams(role) {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/exams?role=${role}&limit=10`, {
        method: 'GET',
        headers: this._getHeaders(),
      });

      if (!response.ok) {
        throw new APIError(response.status, 'Failed to fetch exams');
      }

      return await response.json();
    } catch (error) {
      console.error('Exams error:', error);
      return [];
    }
  },

  /**
   * Get alerts (for teacher/admin)
   */
  async getAlerts() {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/alerts`, {
        method: 'GET',
        headers: this._getHeaders(),
      });

      if (!response.ok) {
        return [];
      }

      return await response.json();
    } catch (error) {
      console.error('Alerts error:', error);
      return [];
    }
  },

  _getHeaders() {
    const session = localStorage.getItem('exam_session');
    const headers = { 'Content-Type': 'application/json' };
    if (session) {
      const { token } = JSON.parse(session);
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  },
};

// ─── Exam Service ───
export const examService = {
  /**
   * Get student exams
   */
  async getStudentExams() {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/student/exams`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });

      if (!response.ok) {
        return [];
      }

      return await response.json();
    } catch (error) {
      console.error('Student exams error:', error);
      return [];
    }
  },

  /**
   * Get exam details
   */
  async getExamDetails(examCode) {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/exam/${examCode}`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });

      if (!response.ok) {
        throw new APIError(response.status, 'Failed to fetch exam');
      }

      return await response.json();
    } catch (error) {
      console.error('Exam details error:', error);
      throw error;
    }
  },

  /**
   * Submit exam
   */
  async submitExam(examCode, answers) {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/exam/${examCode}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers }),
      });

      if (!response.ok) {
        throw new APIError(response.status, 'Failed to submit exam');
      }

      return await response.json();
    } catch (error) {
      console.error('Exam submit error:', error);
      throw error;
    }
  },
};

// ─── Role Portal Service ───
export const portalService = {
  async getSystemStatus() {
    const response = await fetch(`${API_BASE_URL}/api/v1/system/status`, {
      method: 'GET',
      headers: getAuthHeaders(),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new APIError(response.status, error.detail || 'Failed to fetch system status', error);
    }

    return response.json();
  },

  async getTeacherExams() {
    const response = await fetch(`${API_BASE_URL}/api/v1/teacher/exams/mine`, {
      method: 'GET',
      headers: getAuthHeaders(),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new APIError(response.status, error.detail || 'Failed to fetch teacher exams', error);
    }

    return response.json();
  },

  async createTeacherExam(payload) {
    // Backend expects CreateExamRequest at /teacher/create-exam
    const now = new Date();
    const start = payload.start_time || now.toISOString();
    const end = payload.end_time || new Date(now.getTime() + (payload.duration_mins || 60) * 60000).toISOString();

    const body = {
      course_id: payload.course_id || '00000000-0000-0000-0000-000000000000',
      title: payload.title,
      description: payload.description,
      target_branch: payload.target_branch || 'ALL',
      target_section: payload.target_section || 'ALL',
      exam_type: payload.exam_type || 'online',
      duration_mins: payload.duration_mins,
      total_marks: payload.total_marks,
      start_time: start,
      end_time: end,
    };

    const response = await fetch(`${API_BASE_URL}/api/v1/teacher/create-exam`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new APIError(response.status, error.detail || 'Failed to create exam', error);
    }

    return response.json();
  },

  async addQuestion(payload) {
    const response = await fetch(`${API_BASE_URL}/api/v1/teacher/add-question`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new APIError(response.status, error.detail || 'Failed to add question', error);
    }

    return response.json();
  },

  async getStudentExams() {
    const response = await fetch(`${API_BASE_URL}/api/v1/student/exams`, {
      method: 'GET',
      headers: getAuthHeaders(),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new APIError(response.status, error.detail || 'Failed to fetch student exams', error);
    }

    return response.json();
  },

  async getStudentExamToken(examCode) {
    const response = await fetch(`${API_BASE_URL}/api/v1/student/exam-token/${encodeURIComponent(examCode)}`, {
      method: 'GET',
      headers: getAuthHeaders(),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new APIError(response.status, error.detail || 'Failed to fetch exam token', error);
    }

    return response.json();
  },
};

// ─── Health Check ───
export const healthService = {
  async checkBackend() {
    try {
      const response = await fetch(`${API_BASE_URL}/health`, {
        method: 'GET',
      });
      return response.ok;
    } catch {
      return false;
    }
  },
};

export default {
  authService,
  dashboardService,
  examService,
  portalService,
  healthService,
};
