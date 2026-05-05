# ProctorShield Frontend - Quick Start Guide

## 🚀 Quick Setup (5 minutes)

### Step 1: Navigate to Client Directory
```bash
cd client
```

### Step 2: Install Dependencies
```bash
npm install
```

### Step 3: Configure Environment
Create or edit `client/.env`:
```env
VITE_API_URL=http://localhost:8000
VITE_LIVEKIT_URL=ws://localhost:7880
VITE_ENV=development
```

### Step 4: Start Dev Server
```bash
npm run dev
```

Output should show:
```
  VITE v7.3.1  ready in 125 ms

  ➜  Local:   http://localhost:5173/
  ➜  Network: use --host to expose
```

### Step 5: Open in Browser
Navigate to: `http://localhost:5173/login`

You'll see the **Login page** with role selector.

---

## 📋 What's New in React Version

### ✅ All 4 Pages Converted
- `LoginPage` - Role selector + login form
- `AdminPage` - Full admin dashboard
- `StudentPage` - Student exam portal
- `TeacherPage` - Teacher monitoring portal

### ✅ API Integration Ready
- Authentication endpoints connected
- Error handling implemented
- Loading states working
- Session management implemented

### ✅ Dark/Light Theme
- Theme toggle in top-right corner
- Preference saved to localStorage
- All pages support both themes

### ✅ Routing
```
/login       → Login page
/admin       → Admin portal
/student     → Student portal
/teacher     → Teacher portal
/            → Default exam flow (legacy)
```

---

## 🧪 Testing Login Flow

### Test Data
Use any values:
- **Exam Code**: `CS101`
- **ERP Token**: `demo_token_12345`

### What Happens
1. Click role (Student/Teacher/Admin)
2. Enter exam code and token
3. Click "Sign In"
4. Backend validates and returns LiveKit credentials
5. Success message shows

### Expected Response (if backend running)
```json
{
  "livekit_url": "ws://localhost:7880",
  "token": "...",
  "room_name": "exam_CS101",
  "state": "IDENTITY_CHECK",
  "student_id": "student_123",
  "exam_code": "CS101",
  "erp_photo_url": ""
}
```

---

## 🔌 Backend Connection

### Ensure Backend is Running
```bash
# In backend directory
python -m uvicorn backend.main:app --reload
```

Should show:
```
Uvicorn running on http://127.0.0.1:8000
```

### Test Backend Health
```bash
curl http://localhost:8000/health
# Response: {"status":"Enterprise Core is Online","version":"1.0.0"}
```

### Common Issues

**Issue**: "Failed to connect to API"
- ✓ Ensure backend is running on port 8000
- ✓ Check `VITE_API_URL` in `.env`
- ✓ Check firewall isn't blocking port 8000

**Issue**: "CORS error"
- ✓ Backend already has CORS enabled
- ✓ Check browser console for exact error

**Issue**: "JWT validation failed"
- ✓ Backend expects valid JWT format
- ✓ Check your ERP token generation

---

## 📱 Testing on Different Pages

### 1. Admin Page
```
http://localhost:5173/admin
```
Shows:
- Dashboard with stats cards
- Recent exams table
- Sidebar navigation
- Real-time alerts

### 2. Student Page
```
http://localhost:5173/student
```
Shows:
- Upcoming exams list
- Completed exams cards
- Quick stats
- Exam guidelines

### 3. Teacher Page
```
http://localhost:5173/teacher
```
Shows:
- Live exams monitoring
- Real-time alerts
- Upcoming exams
- Quick actions

---

## 🛠️ Development Commands

### Run Dev Server
```bash
npm run dev
```

### Build for Production
```bash
npm run build
```

### Preview Production Build
```bash
npm run preview
```

### Run with Tauri (Desktop)
```bash
npm run tauri dev
```

---

## 🎨 Customization

### Change Colors
Edit `client/src/styles/proctorshield.css`:
```css
:root {
  --student: #4f8eff;      /* Student pages */
  --teacher: #a78bfa;      /* Teacher pages */
  --admin: #ff6b35;        /* Admin pages */
  --green: #00e5a0;        /* Success/live */
  --red: #ff4f6a;          /* Errors */
}
```

### Add Custom API Endpoint
1. Add to `client/src/services/api.js`:
```javascript
export const myService = {
  async myEndpoint(data) {
    const response = await fetch(`${API_BASE_URL}/api/v1/my-endpoint`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return response.json();
  }
};
```

2. Create hook in `client/src/hooks/useAPI.js`:
```javascript
export function useMyAPI() {
  const [data, setData] = useState(null);
  const fetch = async () => {
    setData(await myService.myEndpoint());
  };
  return { data, fetch };
}
```

3. Use in component:
```jsx
import { useMyAPI } from './hooks/useAPI';

function Component() {
  const { data, fetch } = useMyAPI();
  return <button onClick={fetch}>Load</button>;
}
```

---

## 📚 Project Structure

```
client/
├── src/
│   ├── pages/
│   │   ├── LoginPage.jsx          ← Login with role selector
│   │   ├── AdminPage.jsx          ← Admin dashboard
│   │   ├── StudentPage.jsx        ← Student portal
│   │   └── TeacherPage.jsx        ← Teacher portal
│   ├── services/
│   │   └── api.js                 ← API client
│   ├── hooks/
│   │   └── useAPI.js              ← React hooks
│   ├── contexts/
│   │   └── ThemeContext.jsx       ← Dark/light theme
│   ├── styles/
│   │   └── proctorshield.css      ← Custom CSS
│   ├── App.jsx                    ← Main app + routing
│   └── main.jsx
├── .env                           ← Environment variables
├── .env.example                   ← Template
├── vite.config.js
└── package.json
```

---

## 🔐 How Authentication Works

### Flow
1. User selects role (Student/Teacher/Admin)
2. Enters exam code and ERP token
3. Frontend calls `POST /api/v1/join-exam`
4. Backend validates JWT token
5. Backend creates exam session in database
6. Returns LiveKit credentials
7. Frontend stores session in localStorage

### Session Storage
```javascript
// Stored in localStorage as 'exam_session'
{
  "livekit_url": "ws://localhost:7880",
  "token": "...",
  "room_name": "exam_CS101",
  "state": "IN_PROGRESS",
  "student_id": "student_123",
  "exam_code": "CS101",
  "erp_photo_url": "http://..."
}
```

### Logout
Session cleared when:
- User clicks logout button
- Browser localStorage cleared
- Session expires

---

## 🚨 Debugging

### Enable Console Logs
All API calls logged to browser console:
```javascript
// Shows all requests/responses
console.log('Login attempt:', { role, examCode, erpToken });
console.log('Login successful:', sessionData);
```

### Check Network Requests
1. Open browser DevTools (F12)
2. Go to Network tab
3. Perform login
4. See `POST /api/v1/join-exam` request
5. Inspect response

### Test API with curl
```bash
# Test backend health
curl http://localhost:8000/health

# Test join-exam endpoint
curl -X POST http://localhost:8000/api/v1/join-exam \
  -H "Content-Type: application/json" \
  -d '{
    "erp_jwt_token": "your_token",
    "client_type": "desktop"
  }'
```

---

## ✅ Checklist for First Run

- [ ] Backend running on port 8000
- [ ] `VITE_API_URL` set to backend URL in `.env`
- [ ] Frontend running on port 5173
- [ ] Can access http://localhost:5173/login
- [ ] Can select role
- [ ] Can enter exam code and token
- [ ] Can see success/error message
- [ ] Theme toggle works
- [ ] Can navigate between pages using URL

---

## 📞 Need Help?

Check:
1. **Backend Logs** - See what backend is doing
2. **Browser Console** - See frontend errors
3. **Network Tab** - See API requests/responses
4. **API_INTEGRATION_GUIDE.md** - Full documentation

---

## 🎯 Next Steps

1. ✅ Get frontend running
2. ✅ Ensure backend is running
3. ✅ Test login flow
4. ✅ Connect your actual ERP
5. ✅ Connect dashboard APIs
6. ✅ Deploy to production

---

## 📝 Production Deployment

Before deploying:

1. **Update `.env` for production:**
```env
VITE_API_URL=https://api.yourdomain.com
VITE_LIVEKIT_URL=wss://livekit.yourdomain.com
VITE_ENV=production
```

2. **Build for production:**
```bash
npm run build
```

3. **Deploy `dist/` folder to your server**

4. **Enable HTTPS on frontend and backend**

5. **Update backend CORS in `main.py`:**
```python
allow_origins=["https://yourdomain.com"],
```

---

Happy building! 🚀
