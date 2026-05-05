import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../contexts/ThemeContext';

export default function AdminPage() {
  const { isDarkTheme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [activeNav, setActiveNav] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const navigationItems = [
    { id: 'dashboard', label: 'Dashboard', icon: '📊' },
    { id: 'exams', label: 'Exams', icon: '📝' },
    { id: 'users', label: 'Users', icon: '👥' },
    { id: 'reports', label: 'Reports', icon: '📈' },
    { id: 'proctors', label: 'Proctors', icon: '🔍' },
    { id: 'settings', label: 'Settings', icon: '⚙️' },
  ];

  const stats = [
    { label: 'Active Exams', value: '24', change: '+12%', icon: '📊' },
    { label: 'Total Students', value: '1,204', change: '+8%', icon: '👨‍🎓' },
    { label: 'Completion Rate', value: '94%', change: '+2%', icon: '✓' },
    { label: 'System Status', value: 'Healthy', change: '✓', icon: '💚' },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex">
      {/* Sidebar */}
      <div className={`fixed md:relative h-screen bg-[var(--surface)] border-r border-[var(--border)] z-40 transition-all duration-300 ${sidebarOpen ? 'w-56' : 'w-20'}`}>
        {/* Logo */}
        <div className="flex items-center justify-between p-4 border-b border-[var(--border)]">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#ff6b35] to-[#e85d04] flex items-center justify-center text-white text-lg">
              🛡️
            </div>
            {sidebarOpen && (
              <span className="font-bold font-['Syne'] text-base">
                Proctor<span className="text-[#ff6b35]">Shield</span>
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
              onClick={() => setActiveNav(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                activeNav === item.id
                  ? 'bg-[rgba(255,107,53,.12)] text-[#ff6b35]'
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
          <button className="w-full flex items-center justify-center gap-2 p-2 hover:bg-[var(--surface2)] rounded-lg transition-all">
            {isDarkTheme ? '☀️' : '🌙'}
            {sidebarOpen && <span className="text-xs">Theme</span>}
          </button>
          <button
            onClick={toggleTheme}
            className="w-full flex items-center justify-center gap-2 p-2 hover:bg-[var(--surface2)] rounded-lg transition-all text-xs"
          >
            👤 {sidebarOpen && 'Profile'}
          </button>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 overflow-y-auto">
        {/* Top bar */}
        <div className="sticky top-0 bg-[var(--surface)] border-b border-[var(--border)] px-6 py-4 flex items-center justify-between z-30">
          <div>
            <h1 className="text-2xl font-bold font-['Syne']">Admin Dashboard</h1>
            <p className="text-xs text-[var(--muted)] mt-1">Welcome back, Administrator</p>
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
          {/* Stats grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {stats.map((stat, i) => (
              <div
                key={i}
                className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 hover:border-[var(--border2)] transition-all"
              >
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-[var(--muted)] mb-1">
                      {stat.label}
                    </p>
                    <p className="text-3xl font-bold font-['Syne']">{stat.value}</p>
                  </div>
                  <span className="text-2xl">{stat.icon}</span>
                </div>
                <div className="flex items-center gap-1 text-xs">
                  <span className="text-[var(--green)]">{stat.change}</span>
                  <span className="text-[var(--muted)]">from last week</span>
                </div>
              </div>
            ))}
          </div>

          {/* Recent Activity Table */}
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--border)]">
              <h2 className="text-lg font-bold">Recent Exams</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[var(--surface2)] border-b border-[var(--border)]">
                  <tr>
                    <th className="px-6 py-3 text-left font-bold text-[var(--muted)]">Exam</th>
                    <th className="px-6 py-3 text-left font-bold text-[var(--muted)]">Students</th>
                    <th className="px-6 py-3 text-left font-bold text-[var(--muted)]">Status</th>
                    <th className="px-6 py-3 text-left font-bold text-[var(--muted)]">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    { exam: 'CS101 Midterm', students: '45', status: 'b-live', date: 'Today', statusLabel: 'Live' },
                    { exam: 'MATH201 Final', students: '38', status: 'b-done', date: 'Yesterday', statusLabel: 'Done' },
                    { exam: 'PHYS301 Quiz', students: '52', status: 'b-up', date: '2 days ago', statusLabel: 'Upcoming' },
                    { exam: 'CHEM101 Lab', students: '41', status: 'b-draft', date: '3 days ago', statusLabel: 'Draft' },
                  ].map((row, i) => (
                    <tr key={i} className="border-b border-[var(--border)] hover:bg-[var(--surface2)] transition-all">
                      <td className="px-6 py-4 font-medium">{row.exam}</td>
                      <td className="px-6 py-4 text-[var(--muted)]">{row.students}</td>
                      <td className="px-6 py-4">
                        <span className={`badge ${row.status}`}>{row.statusLabel}</span>
                      </td>
                      <td className="px-6 py-4 text-[var(--muted)]">{row.date}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Quick actions */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { title: 'View Reports', icon: '📊', color: '#4f8eff' },
              { title: 'Manage Users', icon: '👥', color: '#00e5a0' },
              { title: 'System Logs', icon: '📋', color: '#ffb84f' },
              { title: 'Export Data', icon: '💾', color: '#a78bfa' },
            ].map((action, i) => (
              <button
                key={i}
                className="px-4 py-6 bg-[var(--surface)] border border-[var(--border)] rounded-lg hover:border-[var(--border2)] transition-all group"
              >
                <div className="text-3xl mb-2 group-hover:scale-110 transition-transform">{action.icon}</div>
                <p className="text-sm font-medium">{action.title}</p>
              </button>
            ))}
          </div>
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
