import React, { useEffect, useMemo, useState } from 'react';
import { useTheme } from '../contexts/ThemeContext';
import { portalService } from '../services/api';
import ProfilePage from './ProfilePage';
import TeacherFlagged from './TeacherFlagged';
import QuestionBuilder from '../components/QuestionBuilder';

export default function TeacherPage() {
  const { isDarkTheme, toggleTheme } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [teacherExams, setTeacherExams] = useState([]);
  const [status, setStatus] = useState({ api: false, db: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('dashboard');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [examForm, setExamForm] = useState({
    title: '',
    description: 'Created from teacher portal',
    course_name: 'General',
    duration_mins: 60,
    total_marks: 100,
  });
  const [examQuestions, setExamQuestions] = useState([]);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [tokenPresent, setTokenPresent] = useState(false);

  const navigationItems = [
    { id: 'dashboard', label: 'Dashboard', icon: '📊' },
    { id: 'exams', label: 'My Exams', icon: '📝' },
    { id: 'proctoring', label: 'Proctoring', icon: '🔍' },
    { id: 'flagged', label: 'Flagged', icon: '🚩' },
    { id: 'reports', label: 'Reports', icon: '📈' },
    { id: 'students', label: 'Students', icon: '👨‍🎓' },
    { id: 'support', label: 'Support', icon: '❓' },
    { id: 'profile', label: 'Profile', icon: '👤' },
  ];

  const loadData = async () => {
    try {
      setLoading(true);
      setError('');
      const [system, mine] = await Promise.all([
        portalService.getSystemStatus(),
        portalService.getTeacherExams(),
      ]);
      setStatus({ api: system?.api === 'ok', db: !!system?.database?.connected });
      setTeacherExams(Array.isArray(mine?.exams) ? mine.exams : []);
    } catch (err) {
      console.error('Teacher dashboard load failed:', err);
      setError(err.message || 'Could not load teacher data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    try { const raw = localStorage.getItem('exam_session'); setTokenPresent(!!(raw || localStorage.getItem('token') || localStorage.getItem('auth_token'))); } catch(e){}
  }, []);

  const liveExams = useMemo(
    () => teacherExams.filter((exam) => {
      const now = Date.now();
      return new Date(exam.start_time).getTime() <= now && new Date(exam.end_time).getTime() > now;
    }),
    [teacherExams]
  );

  const upcomingExams = useMemo(
    () => teacherExams.filter((exam) => new Date(exam.start_time).getTime() > Date.now()),
    [teacherExams]
  );

  const handleCreateExam = async () => {
    try {
      console.log('[TeacherPage] handleCreateExam invoked', { title: examForm.title, questions: examQuestions.length });
      setFormError('');

      // Fallback: read title from DOM if React state wasn't updated (helps when inputs are programmatically filled)
      let titleVal = examForm.title || '';
      if (!titleVal || !String(titleVal).trim()) {
        try {
          const el = document.querySelector('input[placeholder*="DBMS"]') || document.querySelector('input[placeholder*="Exam Title"]') || document.querySelector('input[type="text"]');
          if (el && el.value) titleVal = el.value;
        } catch (e) {}
      }
      if (!titleVal || !String(titleVal).trim()) {
        setFormError('Exam title is required');
        return;
      }

      // ensure state reflects title
      if (titleVal !== examForm.title) setExamForm({ ...examForm, title: titleVal });
      if (examQuestions.length === 0) {
        setFormError('Add at least one question');
        return;
      }

      setIsSubmitting(true);

      const examData = {
        title: titleVal.trim(),
        description: examForm.description,
        course_name: examForm.course_name,
        target_branch: 'ALL',
        target_section: 'ALL',
        duration_mins: parseInt(examForm.duration_mins),
        total_marks: parseInt(examForm.total_marks),
      };

      // Create exam first
      console.log('[TeacherPage] calling createTeacherExam', examData);
      let examId = null;
      try {
        const result = await portalService.createTeacherExam(examData);
        examId = result.exam_id;
      } catch (e) {
        // Try direct fetch fallback to show clearer error when portalService fails
        try {
          const apiUrl = (window && window.location && window.location.hostname ? 'http://' + window.location.hostname + ':8000' : 'http://localhost:8000') + '/api/v1/teacher/create-exam';
          const tokenRaw = localStorage.getItem('exam_session');
          let token = null;
          try { const parsed = JSON.parse(tokenRaw || '{}'); token = parsed?.token; } catch { token = tokenRaw || localStorage.getItem('token') || localStorage.getItem('auth_token'); }
          const headers = { 'Content-Type': 'application/json' };
          if (token) headers['Authorization'] = `Bearer ${token}`;
          const resp = await fetch(apiUrl, { method: 'POST', headers, body: JSON.stringify(examData) });
          if (!resp.ok) {
            const errBody = await resp.text().catch(() => null);
            throw new Error(`HTTP ${resp.status} ${resp.statusText} - ${errBody || ''}`);
          }
          const json = await resp.json();
          examId = json.exam_id;
        } catch (e2) {
          console.error('Create exam failed (fallback):', e2);
          setFormError((e2 && e2.message) ? e2.message : String(e2));
          setIsSubmitting(false);
          return;
        }
      }

      // Then create questions using portalService.addQuestion
      for (let i = 0; i < examQuestions.length; i++) {
        const q = examQuestions[i];
        const payload = {
          exam_id: examId,
          title: q.question_text || q.title || q.questionText || q.text,
          question_type: q.question_type || q.questionType || q.type,
          marks: q.marks || 1,
          order_index: i,
        };

        if (q.options && Array.isArray(q.options)) {
          // Normalize options to simple text array and provide correct options list
          payload.options = q.options.map((o) => (typeof o === 'string' ? o : o.text));
          payload.correct_options = q.options.filter((o) => (o.is_correct || false)).map((o) => (typeof o === 'string' ? o : o.text));
        }

        if (q.testcases && Array.isArray(q.testcases)) {
          payload.test_cases = q.testcases.map((tc) => ({ input: tc.input, output: tc.output, is_hidden: !!tc.is_hidden }));
        }

        await portalService.addQuestion(payload);
      }

      setFormSuccess('✅ Exam with questions created successfully!');
      setShowCreateModal(false);
      setExamForm({
        title: '',
        description: 'Created from teacher portal',
        course_name: 'General',
        duration_mins: 60,
        total_marks: 100,
      });
      setExamQuestions([]);
      
      setTimeout(() => setFormSuccess(''), 3000);
      setIsSubmitting(false);
      await loadData();
    } catch (err) {
      console.error('Create exam failed:', err);
      setFormError(err.message || 'Could not create exam');
      setIsSubmitting(false);
    }
  };

  const studentAlerts = [
    { id: 1, student: 'Alex Johnson', exam: 'CS101 Midterm', alert: 'Unusual Activity Detected', severity: 'high', time: '2 min ago' },
    { id: 2, student: 'Sarah Smith', exam: 'MATH201 Final', alert: 'Low Lighting', severity: 'medium', time: '5 min ago' },
    { id: 3, student: 'Mike Chen', exam: 'CS101 Midterm', alert: 'Face Not Visible', severity: 'medium', time: '8 min ago' },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex">
      {/* Sidebar */}
      <div className={`fixed md:relative h-screen bg-[var(--surface)] border-r border-[var(--border)] z-40 transition-all duration-300 ${sidebarOpen ? 'w-56' : 'w-20'}`}>
        {/* Logo */}
        <div className="flex items-center justify-between p-4 border-b border-[var(--border)]">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#a78bfa] to-[#7c3aed] flex items-center justify-center text-white text-lg">
              🛡️
            </div>
            {sidebarOpen && (
              <span className="font-bold font-['Syne'] text-base">
                Proctor<span className="text-[#a78bfa]">Shield</span>
              </span>
            )}
          </div>
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-1 hover:bg-[var(--surface2)] rounded"
          >
            {sidebarOpen ? '←' : '→'}
          </button>
        </div>

          {/* Debug badge */}
          <div className="fixed right-4 bottom-4 z-50 p-2 text-xs bg-[var(--surface)] border border-[var(--border)] rounded-lg shadow-md">
            <div><strong>API</strong>: http://localhost:8000</div>
            <div><strong>Token</strong>: {tokenPresent ? 'yes' : 'no'}</div>
            <div><strong>Questions</strong>: {examQuestions.length}</div>
          </div>
        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto py-4 px-2 space-y-1">
          <div className="text-[10px] font-bold uppercase tracking-widest text-[var(--muted)] px-3 mb-4">
            {sidebarOpen ? 'MENU' : ''}
          </div>
          {navigationItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${activeTab === item.id
                ? 'bg-[rgba(167,139,250,.12)] text-[#a78bfa]'
                : 'text-[var(--muted)] hover:bg-[var(--surface2)] hover:text-[var(--text)]'
              }`}
            >
              <span className="text-base">{item.icon}</span>
              {sidebarOpen && <span>{item.label}</span>}
            </button>
          ))}
        </nav>

        {/* Footer */}
        <div className="p-3 border-t border-[var(--border)] space-y-2">
          <button className="w-full flex items-center justify-center gap-2 p-2 hover:bg-[var(--surface2)] rounded-lg transition-all text-xs">
            ⚙️ {sidebarOpen && 'Settings'}
          </button>
          <button
            onClick={toggleTheme}
            className="w-full flex items-center justify-center gap-2 p-2 hover:bg-[var(--surface2)] rounded-lg transition-all text-xs"
          >
            {isDarkTheme ? '☀️' : '🌙'} {sidebarOpen && 'Theme'}
          </button>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 overflow-y-auto">
        {/* Top bar */}
        <div className="sticky top-0 bg-[var(--surface)] border-b border-[var(--border)] px-6 py-4 flex items-center justify-between z-30">
          <div>
            <h1 className="text-2xl font-bold font-['Syne']">Teacher Portal</h1>
            <p className="text-xs text-[var(--muted)] mt-1">Welcome back, Prof. Elizabeth</p>
          </div>
          <button
            onClick={toggleTheme}
            className="p-2.5 rounded-lg bg-[var(--surface2)] border border-[var(--border)] hover:border-[var(--border2)] transition-all"
          >
            {isDarkTheme ? '☀️' : '🌙'}
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-8">
          {/* Status bars - show on all tabs */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-[var(--surface)] border border-[var(--border)] rounded-lg p-4">
              <p className="text-xs font-bold uppercase tracking-widest text-[var(--muted)] mb-1">API Connection</p>
              <p className={`text-sm font-semibold ${status.api ? 'text-[#00e5a0]' : 'text-[#ff4f6a]'}`}>
                {status.api ? 'Connected' : 'Disconnected'}  
              </p>
            </div>
            <div className="bg-[var(--surface)] border border-[var(--border)] rounded-lg p-4">
              <p className="text-xs font-bold uppercase tracking-widest text-[var(--muted)] mb-1">Database Connection</p>
              <p className={`text-sm font-semibold ${status.db ? 'text-[#00e5a0]' : 'text-[#ffb84f]'}`}>
                {status.db ? 'Connected' : 'Demo Mode (DB Offline)'}
              </p>
            </div>
          </div>

          {error && (
            <div className="bg-[rgba(255,79,106,.12)] border border-[rgba(255,79,106,.35)] rounded-lg p-3 text-sm text-[#ff4f6a]">
              {error}
            </div>
          )}

          {formSuccess && (
            <div className="bg-[rgba(0,229,160,.12)] border border-[rgba(0,229,160,.35)] rounded-lg p-3 text-sm text-[#00e5a0]">
              {formSuccess}
            </div>
          )}

          {/* DASHBOARD TAB */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              {/* Live Exams Section */}
              <div className="bg-gradient-to-r from-[rgba(167,139,250,.15)] to-[rgba(79,142,255,.1)] border border-[#a78bfa] border-opacity-30 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-[#a78bfa] border-opacity-20 flex items-center justify-between">
                  <h2 className="text-lg font-bold flex items-center gap-2">
                    <span className="dot"></span> Live Exams Now
                  </h2>
                  <span className="text-xs bg-[rgba(167,139,250,.2)] text-[#a78bfa] px-3 py-1 rounded-full">
                    {liveExams.length} Active
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-6">
                  {loading && <div className="text-sm text-[var(--muted)]">Loading exams...</div>}
                  {!loading && liveExams.length === 0 && <div className="text-sm text-[var(--muted)]">No live exams currently.</div>}
                  {liveExams.map((exam) => (
                    <div
                      key={exam.exam_id}
                      className="bg-[var(--surface)] border border-[var(--border)] rounded-lg p-4 hover:border-[#a78bfa] transition-all"
                    >
                      <div className="flex items-start justify-between mb-3">
                        <div>
                          <p className="font-bold text-sm">{exam.title}</p>
                          <p className="text-xs text-[var(--muted)] mt-1">Code: {exam.exam_code}</p>
                        </div>
                        <span className="badge b-live">Live</span>
                      </div>
                      <div className="flex items-center justify-between pt-3 border-t border-[var(--border)]">
                        <span className="text-xs text-[var(--muted)]">⏱️ {exam.duration_mins} mins</span>
                        <span className="text-xs font-medium">📚 {exam.course_name}</span>
                      </div>
                      <button className="w-full mt-3 px-3 py-2 bg-[#a78bfa] hover:opacity-90 text-white text-xs font-bold rounded transition-all">
                        Monitor
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Alert Panel */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Real-time Alerts */}
            <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[var(--border)] flex items-center justify-between">
                <h2 className="text-lg font-bold">Real-time Alerts</h2>
                <span className="text-xs bg-[rgba(255,79,106,.12)] text-[#ff4f6a] px-3 py-1 rounded-full">
                  {studentAlerts.length} Active
                </span>
              </div>
              <div className="divide-y divide-[var(--border)] max-h-80 overflow-y-auto">
                {studentAlerts.map((alert) => (
                  <div key={alert.id} className="px-6 py-4 hover:bg-[var(--surface2)] transition-all">
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <p className="text-sm font-medium">{alert.student}</p>
                        <p className="text-xs text-[var(--muted)]">{alert.exam}</p>
                      </div>
                      <span className={`text-xs font-bold uppercase px-2 py-1 rounded ${alert.severity === 'high'
                        ? 'bg-[rgba(255,79,106,.12)] text-[#ff4f6a]'
                        : 'bg-[rgba(255,184,79,.12)] text-[#ffb84f]'
                      }`}>
                        {alert.severity === 'high' ? '⚠️ HIGH' : '⚡ MEDIUM'}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--muted)]">🔔 {alert.alert}</p>
                    <p className="text-xs text-[var(--muted)] mt-2">{alert.time}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Quick Stats */}
            <div className="space-y-4">
              {[
                { label: 'Total Exams', value: String(teacherExams.length), icon: '📝' },
                { label: 'Students Enrolled', value: '156', icon: '👨‍🎓' },
                { label: 'Avg. Completion', value: '94%', icon: '✓' },
                { label: 'System Health', value: 'Optimal', icon: '💚' },
              ].map((stat, i) => (
                <div
                  key={i}
                  className="bg-[var(--surface)] border border-[var(--border)] rounded-lg p-4 flex items-center justify-between hover:border-[var(--border2)] transition-all"
                >
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-[var(--muted)] mb-1">
                      {stat.label}
                    </p>
                    <p className="text-2xl font-bold font-['Syne']">{stat.value}</p>
                  </div>
                  <span className="text-3xl">{stat.icon}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Upcoming Exams */}
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--border)]">
              <h2 className="text-lg font-bold">Upcoming Exams</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[var(--surface2)] border-b border-[var(--border)]">
                  <tr>
                    <th className="px-6 py-3 text-left font-bold text-[var(--muted)]">Exam Name</th>
                    <th className="px-6 py-3 text-left font-bold text-[var(--muted)]">Date & Time</th>
                    <th className="px-6 py-3 text-left font-bold text-[var(--muted)]">Students</th>
                    <th className="px-6 py-3 text-left font-bold text-[var(--muted)]">Status</th>
                    <th className="px-6 py-3 text-left font-bold text-[var(--muted)]">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {!loading && upcomingExams.length === 0 && (
                    <tr>
                      <td className="px-6 py-6 text-[var(--muted)]" colSpan={5}>No upcoming exams. Use Create Exam.</td>
                    </tr>
                  )}
                  {upcomingExams.map((exam) => (
                    <tr key={exam.exam_id} className="border-b border-[var(--border)] hover:bg-[var(--surface2)] transition-all">
                      <td className="px-6 py-4 font-medium">{exam.title}</td>
                      <td className="px-6 py-4 text-[var(--muted)]">{new Date(exam.start_time).toLocaleString()}</td>
                      <td className="px-6 py-4 text-[var(--muted)]">ALL</td>
                      <td className="px-6 py-4">
                        <span className="badge b-upcoming">Upcoming</span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <button className="text-xs text-[#a78bfa] hover:opacity-70 transition-all">
                            Edit
                          </button>
                          <button className="text-xs text-[#ff4f6a] hover:opacity-70 transition-all">
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              { title: 'Create Exam', icon: '✏️', color: '#a78bfa' },
              { title: 'View Reports', icon: '📊', color: '#4f8eff' },
              { title: 'Manage Students', icon: '👥', color: '#00e5a0' },
            ].map((action, i) => (
              <button
                key={i}
                onClick={action.title === 'Create Exam' ? () => setShowCreateModal(true) : undefined}
                className="px-6 py-4 bg-[var(--surface)] border border-[var(--border)] rounded-lg hover:border-[var(--border2)] transition-all group"
              >
                <div className="text-3xl mb-2 group-hover:scale-110 transition-transform">{action.icon}</div>
                <p className="text-sm font-medium">{action.title}</p>
              </button>
            ))}
          </div>
            </div>
          )}

          {/* My Exams Tab */}
          {activeTab === 'exams' && (
            <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[var(--border)]">
                <h2 className="text-lg font-bold">My Exams</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-[var(--surface2)] border-b border-[var(--border)]">
                    <tr>
                      <th className="px-6 py-3 text-left font-bold text-[var(--muted)]">Exam Name</th>
                      <th className="px-6 py-3 text-left font-bold text-[var(--muted)]">Course</th>
                      <th className="px-6 py-3 text-left font-bold text-[var(--muted)]">Date</th>
                      <th className="px-6 py-3 text-left font-bold text-[var(--muted)]">Duration</th>
                      <th className="px-6 py-3 text-left font-bold text-[var(--muted)]">Students</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading && (
                      <tr>
                        <td className="px-6 py-6 text-[var(--muted)]" colSpan={5}>Loading exams...</td>
                      </tr>
                    )}
                    {!loading && teacherExams.length === 0 && (
                      <tr>
                        <td className="px-6 py-6 text-[var(--muted)]" colSpan={5}>No exams created. <button onClick={() => setShowCreateModal(true)} className="text-[#a78bfa] underline">Create one</button></td>
                      </tr>
                    )}
                    {teacherExams.map((exam) => (
                      <tr key={exam.exam_id} className="border-b border-[var(--border)] hover:bg-[var(--surface2)] transition-all">
                        <td className="px-6 py-4 font-medium">{exam.title}</td>
                        <td className="px-6 py-4 text-[var(--muted)]">{exam.course_name || 'General'}</td>
                        <td className="px-6 py-4 text-[var(--muted)]">{new Date(exam.start_time).toLocaleDateString()}</td>
                        <td className="px-6 py-4 text-[var(--muted)]">{exam.duration_mins} mins</td>
                        <td className="px-6 py-4 text-[var(--muted)]">--</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Flagged Submissions Tab */}
          {activeTab === 'flagged' && (
            <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl overflow-hidden">
              <TeacherFlagged />
            </div>
          )}

          {/* Proctoring Tab */}
          {activeTab === 'proctoring' && (
            <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6">
              <h2 className="text-lg font-bold mb-4">Proctoring Dashboard</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-[var(--surface2)] border border-[var(--border)] rounded-lg p-4">
                  <p className="text-sm font-bold text-[#a78bfa]">Real-time Monitoring</p>
                  <p className="text-xs text-[var(--muted)] mt-2">Monitor student activity during exams with live feeds</p>
                </div>
                <div className="bg-[var(--surface2)] border border-[var(--border)] rounded-lg p-4">
                  <p className="text-sm font-bold text-[#a78bfa]">Flags & Alerts</p>
                  <p className="text-xs text-[var(--muted)] mt-2">Get instant notifications for suspicious activities</p>
                </div>
              </div>
            </div>
          )}

          {/* Reports Tab */}
          {activeTab === 'reports' && (
            <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6">
              <h2 className="text-lg font-bold mb-4">Reports & Analytics</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-[var(--surface2)] border border-[var(--border)] rounded-lg p-4">
                  <p className="text-xs font-bold text-[var(--muted)] uppercase">Total Exams Conducted</p>
                  <p className="text-2xl font-bold mt-2">{teacherExams.length}</p>
                </div>
                <div className="bg-[var(--surface2)] border border-[var(--border)] rounded-lg p-4">
                  <p className="text-xs font-bold text-[var(--muted)] uppercase">Avg Completion Rate</p>
                  <p className="text-2xl font-bold mt-2">94%</p>
                </div>
                <div className="bg-[var(--surface2)] border border-[var(--border)] rounded-lg p-4">
                  <p className="text-xs font-bold text-[var(--muted)] uppercase">Total Students</p>
                  <p className="text-2xl font-bold mt-2">156</p>
                </div>
              </div>
            </div>
          )}

          {/* Students Tab */}
          {activeTab === 'students' && (
            <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[var(--border)]">
                <h2 className="text-lg font-bold">Manage Students</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-[var(--surface2)] border-b border-[var(--border)]">
                    <tr>
                      <th className="px-6 py-3 text-left font-bold text-[var(--muted)]">Student Name</th>
                      <th className="px-6 py-3 text-left font-bold text-[var(--muted)]">Roll Number</th>
                      <th className="px-6 py-3 text-left font-bold text-[var(--muted)]">Email</th>
                      <th className="px-6 py-3 text-left font-bold text-[var(--muted)]">Exams Taken</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-[var(--border)] hover:bg-[var(--surface2)]">
                      <td className="px-6 py-4 font-medium">John Doe</td>
                      <td className="px-6 py-4 text-[var(--muted)]">001</td>
                      <td className="px-6 py-4 text-[var(--muted)]">john@college.edu</td>
                      <td className="px-6 py-4">2</td>
                    </tr>
                    <tr className="border-b border-[var(--border)] hover:bg-[var(--surface2)]">
                      <td className="px-6 py-4 font-medium">Jane Smith</td>
                      <td className="px-6 py-4 text-[var(--muted)]">002</td>
                      <td className="px-6 py-4 text-[var(--muted)]">jane@college.edu</td>
                      <td className="px-6 py-4">3</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Support Tab */}
          {activeTab === 'support' && (
            <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6">
              <h2 className="text-lg font-bold mb-4">Help & Support</h2>
              <div className="space-y-4">
                <div>
                  <p className="font-medium">📞 Contact Support</p>
                  <p className="text-sm text-[var(--muted)] mt-1">Email: support@proctorshield.com</p>
                  <p className="text-sm text-[var(--muted)]">Phone: +1-800-PROCTOR</p>
                </div>
                <div>
                  <p className="font-medium">❓ Knowledge Base</p>
                  <p className="text-sm text-[var(--muted)] mt-1">Visit our documentation for quick tutorials and FAQs</p>
                </div>
              </div>
            </div>
          )}

          {/* Profile Tab */}
          {activeTab === 'profile' && (
            <ProfilePage role="teacher" />
          )}
        </div>
      </div>

      {/* Create Exam Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl max-w-4xl w-full p-6 shadow-2xl my-8 overflow-auto">
            <h2 className="text-2xl font-bold mb-4">Create New Exam</h2>

            {formError && (
              <div className="mb-4 p-3 bg-[rgba(255,79,106,.12)] border border-[rgba(255,79,106,.35)] rounded-lg text-sm text-[#ff4f6a]">
                {formError}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-bold mb-2">Exam Title *</label>
                <input
                  type="text"
                  placeholder="e.g., DBMS Midterm"
                  value={examForm.title}
                  onChange={(e) => setExamForm({ ...examForm, title: e.target.value })}
                  className="w-full bg-[var(--surface2)] border border-[var(--border)] rounded-lg px-4 py-2 text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[#a78bfa]"
                />
              </div>

              <div>
                <label className="block text-sm font-bold mb-2">Course</label>
                <input
                  type="text"
                  placeholder="e.g., Database Systems"
                  value={examForm.course_name}
                  onChange={(e) => setExamForm({ ...examForm, course_name: e.target.value })}
                  className="w-full bg-[var(--surface2)] border border-[var(--border)] rounded-lg px-4 py-2 text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[#a78bfa]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-bold mb-2">Duration (mins)</label>
                  <input
                    type="number"
                    min="1"
                    value={examForm.duration_mins}
                    onChange={(e) => setExamForm({ ...examForm, duration_mins: e.target.value })}
                    className="w-full bg-[var(--surface2)] border border-[var(--border)] rounded-lg px-4 py-2 text-[var(--text)] focus:outline-none focus:border-[#a78bfa]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold mb-2">Total Marks</label>
                  <input
                    type="number"
                    min="1"
                    value={examForm.total_marks}
                    onChange={(e) => setExamForm({ ...examForm, total_marks: e.target.value })}
                    className="w-full bg-[var(--surface2)] border border-[var(--border)] rounded-lg px-4 py-2 text-[var(--text)] focus:outline-none focus:border-[#a78bfa]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold mb-2">Description</label>
                <textarea
                  rows="3"
                  value={examForm.description}
                  onChange={(e) => setExamForm({ ...examForm, description: e.target.value })}
                  className="w-full bg-[var(--surface2)] border border-[var(--border)] rounded-lg px-4 py-2 text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[#a78bfa]"
                />
              </div>

              {/* Question Builder */}
              <QuestionBuilder onQuestionsChange={setExamQuestions} />
            </div>

            <div className="flex gap-3 mt-6">
              <button
                type="button"
                onClick={() => {
                  setShowCreateModal(false);
                  setFormError('');
                  setExamQuestions([]);
                }}
                className="flex-1 px-4 py-2 bg-[var(--surface2)] border border-[var(--border)] rounded-lg font-bold hover:border-[var(--border2)] transition-all"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateExam}
                disabled={isSubmitting}
                className={`flex-1 px-4 py-2 rounded-lg font-bold text-white ${isSubmitting ? 'bg-gray-400 cursor-not-allowed' : 'bg-gradient-to-r from-[#a78bfa] to-[#7c3aed]'}`}
              >
                {isSubmitting ? 'Creating…' : `Create Exam (${examQuestions.length})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile menu overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 md:hidden z-30"
          onClick={() => setSidebarOpen(false)}
        />
      )}
    </div>
  );
}
