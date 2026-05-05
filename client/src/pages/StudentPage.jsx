import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../contexts/ThemeContext';
import { portalService } from '../services/api';
import ProfilePage from './ProfilePage';

export default function StudentPage() {
  const { isDarkTheme, toggleTheme } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const navigate = useNavigate();
  const [upcomingExams, setUpcomingExams] = useState([]);
  const [completedExams, setCompletedExams] = useState([]);
  const [status, setStatus] = useState({ api: false, db: false });
  const [loading, setLoading] = useState(true);
  const [tokenByCode, setTokenByCode] = useState({});
  const [tokenError, setTokenError] = useState('');
  const [activeTab, setActiveTab] = useState('dashboard');

  const navigationItems = [
    { id: 'dashboard', label: 'Dashboard', icon: '📊' },
    { id: 'exams', label: 'My Exams', icon: '📝' },
    { id: 'results', label: 'Results', icon: '✓' },
    { id: 'schedule', label: 'Schedule', icon: '📅' },
    { id: 'help', label: 'Help & Support', icon: '❓' },
    { id: 'profile', label: 'Profile', icon: '👤' },
  ];

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const [system, studentExamRes] = await Promise.all([
          portalService.getSystemStatus(),
          portalService.getStudentExams(),
        ]);

        const exams = Array.isArray(studentExamRes?.exams) ? studentExamRes.exams : [];
        const now = Date.now();

        setStatus({ api: system?.api === 'ok', db: !!system?.database?.connected });
        setUpcomingExams(
          exams
            .filter((exam) => new Date(exam.end_time).getTime() > now)
            .map((exam) => ({
              ...exam,
              status: 'b-upcoming',
              durationLabel: `${exam.duration_mins || 60} mins`,
              dateLabel: new Date(exam.start_time).toLocaleString(),
            }))
        );
        setCompletedExams(
          exams
            .filter((exam) => new Date(exam.end_time).getTime() <= now)
            .slice(0, 6)
            .map((exam) => ({
              id: exam.exam_id,
              name: exam.title,
              date: new Date(exam.end_time).toLocaleDateString(),
              score: '--',
              status: 'b-done',
            }))
        );
      } catch (err) {
        console.error('Student dashboard load failed:', err);
        setTokenError(err.message || 'Could not load exams');
      } finally {
        setLoading(false);
      }
    };

    load();
  }, []);

  const handleFetchToken = async (examCode) => {
    try {
      setTokenError('');
      const data = await portalService.getStudentExamToken(examCode);
      setTokenByCode((prev) => ({ ...prev, [examCode]: data.token }));
      return data.token;
    } catch (err) {
      console.error('Token fetch failed:', err);
      setTokenError(err.message || 'Failed to fetch token');
      return null;
    }
  };

  const handleStartExam = async (exam) => {
    let token = tokenByCode[exam.exam_code];
    if (!token) {
      token = await handleFetchToken(exam.exam_code);
      if (!token) return;
    }

    // Persist token/code for the exam setup flow
    localStorage.setItem('latest_exam_token', token);
    localStorage.setItem('latest_exam_code', exam.exam_code);

    // Construct deep link to the native Tauri shell. Include a return_url
    // so the native app can return control if needed.
    const returnUrl = `${window.location.origin}/exam-setup?code=${encodeURIComponent(exam.exam_code)}&token=${encodeURIComponent(token)}`;
    const deepLink = `proctorshield://join?exam_code=${encodeURIComponent(exam.exam_code)}&token=${encodeURIComponent(token)}&return_url=${encodeURIComponent(returnUrl)}`;

    try {
      // Best-effort protocol trigger using a hidden iframe.
      const iframe = document.createElement('iframe');
      iframe.style.display = 'none';
      document.body.appendChild(iframe);
      iframe.src = deepLink;

      // If the protocol isn't handled (desktop app not installed),
      // fallback after a short delay to the in-browser exam setup.
      setTimeout(() => {
        try { document.body.removeChild(iframe); } catch (e) {}
        navigate(`/exam-setup?code=${encodeURIComponent(exam.exam_code)}&token=${encodeURIComponent(token)}`);
      }, 800);
    } catch (err) {
      // Fallback immediate navigation if anything fails.
      navigate(`/exam-setup?code=${encodeURIComponent(exam.exam_code)}&token=${encodeURIComponent(token)}`);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex">
      {/* Sidebar */}
      <div className={`fixed md:relative h-screen bg-[var(--surface)] border-r border-[var(--border)] z-40 transition-all duration-300 ${sidebarOpen ? 'w-56' : 'w-20'}`}>
        {/* Logo */}
        <div className="flex items-center justify-between p-4 border-b border-[var(--border)]">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#4f8eff] to-[#2563eb] flex items-center justify-center text-white text-lg">
              🛡️
            </div>
            {sidebarOpen && (
              <span className="font-bold font-['Syne'] text-base">
                Proctor<span className="text-[#4f8eff]">Shield</span>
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
                ? 'bg-[rgba(79,142,255,.12)] text-[#4f8eff]'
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
            <h1 className="text-2xl font-bold font-['Syne']">Student Portal</h1>
            <p className="text-xs text-[var(--muted)] mt-1">Welcome back, John Doe</p>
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

          {tokenError && (
            <div className="bg-[rgba(255,79,106,.12)] border border-[rgba(255,79,106,.35)] rounded-lg p-3 text-sm text-[#ff4f6a]">
              {tokenError}
            </div>
          )}

          {/* Quick Stats */}
          {tokenError && (
            <div className="bg-[rgba(255,79,106,.12)] border border-[rgba(255,79,106,.35)] rounded-lg p-3 text-sm text-[#ff4f6a]">
              {tokenError}
            </div>
          )}

          {/* Dashboard Tab */}
          {activeTab === 'dashboard' && (
            <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              { label: 'Upcoming Exams', value: String(upcomingExams.length), color: '#4f8eff' },
              { label: 'Completed', value: String(completedExams.length), color: '#00e5a0' },
              { label: 'Exam Tokens Ready', value: String(Object.keys(tokenByCode).length), color: '#ffb84f' },
            ].map((stat, i) => (
              <div
                key={i}
                className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 hover:border-[var(--border2)] transition-all"
              >
                <p className="text-xs font-bold uppercase tracking-widest text-[var(--muted)] mb-2">
                  {stat.label}
                </p>
                <p className="text-3xl font-bold font-['Syne']">{stat.value}</p>
              </div>
            ))}
          </div>

          {/* Upcoming Exams */}
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--border)] flex items-center justify-between">
              <h2 className="text-lg font-bold">Upcoming Exams</h2>
              <span className="text-xs bg-[rgba(0,229,160,.12)] text-[#00e5a0] px-3 py-1 rounded-full">
                <span className="dot mr-1"></span>{upcomingExams.length} Active
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[var(--surface2)] border-b border-[var(--border)]">
                  <tr>
                    <th className="px-6 py-3 text-left font-bold text-[var(--muted)]">Exam Name</th>
                    <th className="px-6 py-3 text-left font-bold text-[var(--muted)]">Date & Time</th>
                    <th className="px-6 py-3 text-left font-bold text-[var(--muted)]">Duration</th>
                    <th className="px-6 py-3 text-left font-bold text-[var(--muted)]">Status</th>
                    <th className="px-6 py-3 text-left font-bold text-[var(--muted)]">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && (
                    <tr>
                      <td className="px-6 py-6 text-[var(--muted)]" colSpan={5}>Loading exams...</td>
                    </tr>
                  )}
                  {!loading && upcomingExams.length === 0 && (
                    <tr>
                      <td className="px-6 py-6 text-[var(--muted)]" colSpan={5}>No exams available yet. Ask your teacher to create one.</td>
                    </tr>
                  )}
                  {upcomingExams.map((exam) => (
                    <tr key={exam.exam_id} className="border-b border-[var(--border)] hover:bg-[var(--surface2)] transition-all">
                      <td className="px-6 py-4 font-medium">
                        <div>{exam.title}</div>
                        <div className="text-[10px] text-[var(--muted)] mt-1">{exam.exam_code}</div>
                        {tokenByCode[exam.exam_code] && (
                          <div className="mt-2 text-[10px] bg-[rgba(79,142,255,.12)] text-[#4f8eff] px-2 py-1 rounded break-all max-w-[420px]">
                            Token: {tokenByCode[exam.exam_code]}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4 text-[var(--muted)]">
                        {exam.dateLabel}
                      </td>
                      <td className="px-6 py-4 text-[var(--muted)]">{exam.durationLabel}</td>
                      <td className="px-6 py-4">
                        <span className={`badge ${exam.status}`}>
                          {exam.status === 'b-live' ? 'Live' : 'Upcoming'}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleFetchToken(exam.exam_code)}
                            className="px-3 py-1 border border-[#4f8eff] text-[#4f8eff] rounded text-xs font-medium transition-all hover:bg-[rgba(79,142,255,.12)]"
                          >
                            Get Token
                          </button>
                          <button
                            onClick={() => handleStartExam(exam)}
                            className="px-3 py-1 bg-[#4f8eff] hover:opacity-90 text-white rounded text-xs font-medium transition-all"
                          >
                            Start
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
            </>
          )}

          {/* My Exams Tab */}
          {activeTab === 'exams' && (
            <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6">
              <h2 className="text-lg font-bold mb-4">My Exams</h2>
              <div className="space-y-3">
                {upcomingExams.map((exam) => (
                  <div key={exam.exam_id} className="bg-[var(--surface2)] border border-[var(--border)] rounded-lg p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex-1">
                        <p className="font-medium">{exam.title}</p>
                        <p className="text-xs text-[var(--muted)] mt-1">Code: {exam.exam_code} | {exam.durationLabel}</p>
                      </div>
                      <button onClick={() => handleStartExam(exam)} className="ml-4 px-4 py-2 bg-[#4f8eff] text-white rounded text-sm font-medium">Start</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Results Tab */}
          {activeTab === 'results' && (
            <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6">
              <h2 className="text-lg font-bold mb-4">Your Results</h2>
              <div className="space-y-3">
                {completedExams.length > 0 ? completedExams.map((exam) => (
                  <div key={exam.id} className="bg-[var(--surface2)] border border-[var(--border)] rounded-lg p-4 flex items-center justify-between">
                    <div>
                      <p className="font-medium">{exam.name}</p>
                      <p className="text-xs text-[var(--muted)] mt-1">Completed on {exam.date}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-bold text-[#00e5a0]">{exam.score}</p>
                      <p className="text-xs text-[var(--muted)]">Score</p>
                    </div>
                  </div>
                )) : (
                  <p className="text-[var(--muted)] text-sm">No completed exams yet</p>
                )}
              </div>
            </div>
          )}

          {/* Schedule Tab */}
          {activeTab === 'schedule' && (
            <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6">
              <h2 className="text-lg font-bold mb-4">Exam Schedule</h2>
              <div className="space-y-3">
                {upcomingExams.length > 0 ? upcomingExams.map((exam) => (
                  <div key={exam.exam_id} className="bg-[var(--surface2)] border border-[#4f8eff] border-opacity-30 rounded-lg p-4">
                    <p className="font-medium">{exam.title}</p>
                    <p className="text-sm text-[var(--muted)] mt-2">📅 {exam.dateLabel}</p>
                    <p className="text-sm text-[var(--muted)]">⏱️ {exam.durationLabel}</p>
                  </div>
                )) : (
                  <p className="text-[var(--muted)] text-sm">No upcoming exams scheduled</p>
                )}
              </div>
            </div>
          )}

          {/* Help & Support Tab */}
          {activeTab === 'help' && (
            <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6">
              <h2 className="text-lg font-bold mb-4">Help & Support</h2>
              <div className="space-y-4">
                <div>
                  <p className="font-medium">❓ Frequently Asked Questions</p>
                  <ul className="text-sm text-[var(--muted)] mt-2 space-y-1">
                    <li>• How do I prepare for an exam?</li>
                    <li>• What technical requirements do I need?</li>
                    <li>• How is my identity verified?</li>
                    <li>• What happens if my internet disconnects?</li>
                  </ul>
                </div>
                <div>
                  <p className="font-medium">📞 Contact Support</p>
                  <p className="text-sm text-[var(--muted)] mt-2">Email: support@proctorshield.com</p>
                </div>
              </div>
            </div>
          )}

          {/* Profile Tab */}
          {activeTab === 'profile' && (
            <ProfilePage role="student" />
          )}
        </div>
      </div>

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
