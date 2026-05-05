import React, { useState, useEffect } from 'react';
import { useTheme } from '../contexts/ThemeContext';
import { useNavigate } from 'react-router-dom';
import { authService } from '../services/api';

export default function LoginPage() {
  const { isDarkTheme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const current = {
    color: '#4f8eff',
    dimColor: 'rgba(79, 142, 255, .12)',
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      if (!username.trim() || !password.trim()) {
        throw new Error('Username and password are required');
      }

      const response = await fetch('http://localhost:8000/api/v1/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          password: password.trim()
        })
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || 'Login failed');
      }

      const sessionData = await response.json();
      console.log('Login successful:', sessionData);

      // Store to localStorage
      localStorage.setItem('exam_session', JSON.stringify(sessionData));
      localStorage.setItem('user_role', sessionData.role);
      
      console.log('Stored role:', sessionData.role);
      console.log('Verified in localStorage:', localStorage.getItem('user_role'));

      setError('');
      alert(`✓ Login successful!\nWelcome ${sessionData.name}!\nRole: ${sessionData.role}`);
      
      // Use React Router navigate for reliable redirect
      setTimeout(() => {
        navigate(`/${sessionData.role}`);
      }, 500);
    } catch (err) {
      console.error('Login error:', err);
      setError(err.message || 'Login failed. Please check your credentials.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] relative overflow-hidden">
      {/* Animated background meshes */}
      <div className="fixed inset-0 z-0 bg-mesh"></div>
      <div className="fixed inset-0 z-0 bg-grid"></div>

      {/* Theme toggle button */}
      <button
        onClick={toggleTheme}
        className="fixed top-6 right-6 z-50 p-3 rounded-lg bg-[var(--surface2)] border border-[var(--border)] hover:border-[var(--border2)] transition-all"
        title="Toggle theme"
      >
        {isDarkTheme ? '☀️' : '🌙'}
      </button>

      {/* Main container */}
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="login-wrap max-w-4xl w-full">
          {/* Left Panel */}
          <div className="login-left hidden md:flex" style={{ '--role-color': current.color, '--role-color-dim': current.dimColor }}>
            <div className="relative z-10 flex flex-col h-full">
              {/* Logo */}
              <div className="flex items-center gap-2.5 mb-10">
                <div
                  className="w-9 h-9 rounded-2xl flex items-center justify-center text-lg"
                  style={{
                    background: `linear-gradient(135deg, ${current.color}, #7c3aed)`,
                  }}
                >
                  🛡️
                </div>
                <div className="font-bold text-base font-[var(--font-h)]">
                  Proctor<span style={{ color: current.color }}>Shield</span>
                </div>
              </div>

              {/* Title & Description */}
              <div className="mb-9">
                <h1 className="text-3xl font-bold font-[var(--font-h)] mb-2.5 leading-tight">
                  Login
                </h1>
                <p className="text-xs text-[var(--muted)] leading-relaxed">
                  Sign in to your ProctorShield account
                </p>
              </div>

              {/* Demo credentials hint */}
              <div className="flex-1">
                <div className="text-[10px] font-bold uppercase tracking-widest text-[var(--muted)] mb-2.5">
                  Test Credentials
                </div>
                <div className="space-y-1 text-[11px] text-[var(--muted)]">
                  <p>👨‍🎓 Student: student / password</p>
                  <p>👨‍🏫 Teacher: teacher / password</p>
                  <p>⚙️ Admin: admin / password</p>
                </div>
              </div>

              {/* Footer */}
              <div className="mt-auto pt-6 border-t border-[var(--border)] text-[11px] text-[var(--muted)] leading-relaxed">
                <strong className="text-[var(--muted2)]">ProctorShield</strong> secures your exams with AI-powered proctoring and identity verification.
              </div>
            </div>
          </div>

          {/* Right Panel - Login Form */}
          <div className="login-right w-full md:flex-1">
            <div>
              <div className="mb-8">
                <h2 className="text-2xl font-bold font-[var(--font-h)] mb-1">
                  Sign In
                </h2>
                <p className="text-sm text-[var(--muted)]">
                  Enter your credentials to continue
                </p>
              </div>



              <form onSubmit={handleSubmit} className="space-y-4.5">
                {/* Username */}
                <div className="field">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted)] mb-2">
                    Username
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Enter username"
                    className="w-full px-4 py-3 bg-[var(--surface2)] border border-[var(--border)] rounded-lg text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[#4f8eff] focus:ring-2 focus:ring-[rgba(79, 142, 255, .12)] transition-all text-sm font-[var(--font-b)]"
                    required
                  />
                </div>

                {/* Password */}
                <div className="field">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted)] mb-2">
                    Password
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full px-4 py-3 bg-[var(--surface2)] border border-[var(--border)] rounded-lg text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[#4f8eff] focus:ring-2 focus:ring-[rgba(79, 142, 255, .12)] transition-all text-sm font-[var(--font-b)]"
                    required
                  />
                </div>

                {/* Error message */}
                {error && (
                  <div className="mt-3.5 p-3 bg-[var(--red-dim)] border border-red-500 border-opacity-25 rounded-lg text-[var(--red)] text-sm">
                    {error}
                  </div>
                )}

                {/* Submit button */}
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-3.5 rounded-lg text-white font-bold text-sm tracking-wider uppercase transition-all font-[var(--font-h)] mt-8 hover:opacity-90 active:scale-98 disabled:opacity-45 disabled:cursor-not-allowed"
                  style={{
                    background: `linear-gradient(135deg, ${current.color}, #7c3aed)`,
                  }}
                >
                  {isLoading ? 'Signing in...' : 'Sign In'}
                </button>

                {/* Divider */}
                <div className="flex items-center gap-3 my-5 text-[var(--muted)] text-xs">
                  <div className="flex-1 h-px bg-[var(--border)]"></div>
                  <span>or</span>
                  <div className="flex-1 h-px bg-[var(--border)]"></div>
                </div>

                {/* Secondary action */}
                <button
                  type="button"
                  className="w-full py-3 px-4 border border-[var(--border)] rounded-lg text-[var(--text)] hover:border-[var(--border2)] hover:bg-[var(--surface2)] transition-all text-sm font-medium"
                >
                  Need help? Contact support
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
