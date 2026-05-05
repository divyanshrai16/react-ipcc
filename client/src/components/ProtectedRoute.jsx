import React from 'react';
import { Navigate } from 'react-router-dom';

// roleRequired: 'student'|'teacher'|'admin' or array of roles
export default function ProtectedRoute({ children, roleRequired }) {
  // Try session first
  const session = localStorage.getItem('exam_session');
  const storedRole = localStorage.getItem('user_role');

  const role = storedRole || (session ? (() => { try { return JSON.parse(session).role } catch { return null } })() : null);

  const allowed = Array.isArray(roleRequired) ? roleRequired : [roleRequired];

  if (!role) {
    // Not logged in
    return <Navigate to="/login" replace />;
  }

  if (allowed && allowed.length > 0 && !allowed.includes(role)) {
    // Logged in but not authorized for this route
    return <Navigate to="/login" replace />;
  }

  return children;
}
