# ProctorShield Frontend React Integration Guide

## Overview
All 4 static HTML pages have been converted to React components with full API integration support. The components are connected to your backend via JWT-based authentication and LiveKit for real-time communication.

---

## ✅ Files Created

### API Layer
- **`client/src/services/api.js`** - API service client
  - `authService.joinExam()` - Join exam with JWT
  - `authService.getPreflightContext()` - Get student info
  - `authService.getProctorToken()` - Get proctor credentials
  - `dashboardService.getStats()` - Get dashboard stats
  - `examService.getStudentExams()` - Get student exams
  - `examService.submitExam()` - Submit exam answers

### Hooks
- **`client/src/hooks/useAPI.js`** - React hooks for API calls
  - `useAuth()` - Authentication hook
  - `useExams()` - Exams hook
  - `useDashboard()` - Dashboard hook

### Environment
- **`client/.env`** - Environment variables (local)
- **`client/.env.example`** - Template for environment variables

### React Pages
- **`client/src/pages/LoginPage.jsx`** - Login with role selector
- **`client/src/pages/AdminPage.jsx`** - Admin dashboard
- **`client/src/pages/StudentPage.jsx`** - Student portal
- **`client/src/pages/TeacherPage.jsx`** - Teacher portal

### Theme & Styling
- **`client/src/contexts/ThemeContext.jsx`** - Dark/Light theme
- **`client/src/styles/proctorshield.css`** - Custom CSS with animations

### Routing
- Updated **`client/src/App.jsx`** with React Router integration

---

## 🚀 Getting Started

### 1. Install Dependencies (if needed)
```bash
cd client
npm install react-router-dom
```

### 2. Configure Environment
Create/edit `client/.env`:
```env
VITE_API_URL=http://localhost:8000
VITE_LIVEKIT_URL=ws://localhost:7880
VITE_ENV=development
```

Change these values for production.

### 3. Start Development Server
```bash
npm run dev
```

### 4. Access Pages
```
http://localhost:5173/login     → Login page
http://localhost:5173/admin     → Admin portal
http://localhost:5173/student   → Student portal
http://localhost:5173/teacher   → Teacher portal
```

---

## 🔐 Authentication Flow

### Current Implementation (Demo)
The `LoginPage.jsx` accepts:
- **Exam Code**: `CS101` (example)
- **ERP Token**: JWT token from your Java ERP system

### What Happens:
1. User enters exam code and token
2. `authService.joinExam()` sends to backend
3. Backend validates JWT and creates exam session
4. Returns LiveKit credentials
5. Session stored in localStorage

### Integration with Your ERP
Replace the hardcoded JWT construction in `handleSubmit()`:

**Current (Demo):**
```javascript
const tokenPayload = {
  sub: `student_${Date.now()}`,
  name: 'Student User',
  exam_code: examCode.trim(),
  iat: Math.floor(Date.now() / 1000),
};
```

**Your ERP Should Provide:**
```javascript
// Get JWT directly from your Java ERP
const erpToken = await yourERPService.generateToken(studentId, examCode);
const sessionData = await authService.joinExam(erpToken, 'desktop');
```

---

## 📡 Backend Endpoints Used

### Authentication
```
POST /api/v1/join-exam
  Body: { erp_jwt_token: string, client_type?: 'desktop'|'mobile' }
  Response: { livekit_url, token, room_name, state, student_id, exam_code, erp_photo_url }

POST /api/v1/preflight-context
  Body: { erp_jwt_token: string }
  Response: { student_id, student_name, exam_code, erp_photo_url }

GET /api/v1/proctor-token/{exam_code}
  Response: { token, room_name }
```

### Health Check
```
GET /health
  Response: { status: "Enterprise Core is Online", version: "1.0.0" }
```

---

## 🎨 Using React Pages

### Example 1: Using LoginPage
```jsx
import LoginPage from './pages/LoginPage';

function App() {
  return <LoginPage />;
}
```

### Example 2: Using Hooks in Custom Component
```jsx
import { useAuth } from './hooks/useAPI';

function MyComponent() {
  const { isLoading, error, joinExam, session } = useAuth();

  const handleLogin = async (token) => {
    try {
      const session = await joinExam(token);
      console.log('Session:', session);
    } catch (err) {
      console.error('Login failed:', err);
    }
  };

  return (
    <div>
      {session && <p>Logged in as: {session.student_id}</p>}
    </div>
  );
}
```

### Example 3: Using Dashboard Hook
```jsx
import { useDashboard } from './hooks/useAPI';

function AdminDashboard() {
  const { stats, recentExams, fetchDashboard } = useDashboard('admin');

  useEffect(() => {
    fetchDashboard();
  }, []);

  return (
    <div>
      {stats && <p>Active Exams: {stats.activeExams}</p>}
    </div>
  );
}
```

---

## 🔌 Connecting Custom APIs

To add new API endpoints:

### 1. Add to `api.js`
```javascript
export const customService = {
  async myEndpoint(data) {
    const response = await fetch(`${API_BASE_URL}/api/v1/my-endpoint`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error('Failed');
    return response.json();
  }
};
```

### 2. Create Hook in `useAPI.js`
```javascript
export function useCustom() {
  const [data, setData] = useState(null);
  
  const fetchData = async () => {
    const result = await customService.myEndpoint({...});
    setData(result);
  };

  return { data, fetchData };
}
```

### 3. Use in Component
```jsx
import { useCustom } from './hooks/useAPI';

function MyComponent() {
  const { data, fetchData } = useCustom();

  useEffect(() => {
    fetchData();
  }, []);

  return <div>{data?.result}</div>;
}
```

---

## 🎭 Theme Switching

### Usage
- Click theme toggle button (☀️/🌙) in top-right
- Preference saved to localStorage
- Works across all pages

### Custom Theme Colors
Edit `client/src/styles/proctorshield.css`:

```css
:root {
  --student: #4f8eff;
  --teacher: #a78bfa;
  --admin: #ff6b35;
  --green: #00e5a0;
  --red: #ff4f6a;
  /* ... more colors ... */
}
```

---

## 🚨 Error Handling

All API calls include error handling:

```javascript
try {
  const session = await authService.joinExam(token);
} catch (error) {
  if (error instanceof APIError) {
    console.error(`Status: ${error.status}, Message: ${error.message}`);
  }
}
```

Error messages shown to user:
- Backend validation errors
- Network errors
- Authentication failures

---

## 📊 Routing Architecture

```
/ (root)          → Exam flow (legacy, default)
/login            → Login page (role selector)
/admin            → Admin dashboard
/student          → Student portal
/teacher          → Teacher portal
/exam             → Exam interface (when session active)
```

To add protected routes:

```jsx
import { useAuth } from './hooks/useAPI';

function ProtectedRoute({ children }) {
  const { session } = useAuth();
  return session ? children : <Navigate to="/login" />;
}

// Usage:
<Route path="/admin" element={<ProtectedRoute><AdminPage /></ProtectedRoute>} />
```

---

## 🔄 Deployment Checklist

- [ ] Update `VITE_API_URL` in `.env` to production backend
- [ ] Update `VITE_LIVEKIT_URL` to production LiveKit server
- [ ] Test authentication flow end-to-end
- [ ] Test exam join flow
- [ ] Test dashboard data loading
- [ ] Verify theme persistence works
- [ ] Check responsive design on mobile
- [ ] Test dark/light theme on all pages
- [ ] Verify error messages display correctly

---

## 📝 Notes

1. **JWT Token Format**: Backend expects `erpToken` in format your ERP provides
2. **Session Storage**: Exam session stored in localStorage, cleared on logout
3. **CORS**: Backend has CORS enabled for all origins (change in production)
4. **No Breaking Changes**: Existing exam flow continues to work
5. **Backwards Compatible**: Legacy query params (?mode=mobile, etc.) still work

---

## 🆘 Troubleshooting

### Pages load but API calls fail
- Check `VITE_API_URL` in `.env`
- Ensure backend is running on correct port
- Check browser console for CORS errors

### Theme not persisting
- Check localStorage isn't disabled
- Verify ThemeProvider wraps entire app

### Login always fails
- Verify JWT token format matches backend expectations
- Check backend logs for validation errors
- Test with curl: `curl -X POST http://localhost:8000/api/v1/join-exam -H "Content-Type: application/json" -d '{"erp_jwt_token":"your_token"}'`

### Sidebar not responding on mobile
- Check Tailwind responsive classes working
- Verify `md:` breakpoint applied correctly

---

## 📚 Additional Resources

- [React Router Docs](https://reactrouter.com/)
- [Tailwind CSS Docs](https://tailwindcss.com/)
- [LiveKit Docs](https://docs.livekit.io/)
- [Your Backend API Docs](../backend/README.md)

---

## 🎯 Next Steps

1. ✅ **Environment Setup** - Configure `.env` with your backend URL
2. ✅ **Test Login Flow** - Verify JWT token generation
3. ✅ **Connect Dashboards** - Update API endpoints for your data
4. ✅ **Add Protected Routes** - Implement role-based access
5. ✅ **Test End-to-End** - Full exam flow from login to submission
6. ✅ **Deploy** - Push to production with proper environment variables
