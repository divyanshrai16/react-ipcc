"""
Simplified ProctorShield Backend for Demo
This minimal version shows the API endpoints working without complex dependencies
"""

from fastapi import FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional
import jwt
import json
from datetime import datetime
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="ProctorShield API (Demo)")

# ─── CORS for frontend ───
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Request/Response Models ───
class ExamJoinRequest(BaseModel):
    erp_jwt_token: Optional[str] = None
    token: Optional[str] = None
    client_type: Optional[str] = "desktop"

class ExamJoinResponse(BaseModel):
    livekit_url: str
    token: str
    room_name: str
    state: str
    student_id: str
    exam_code: str
    erp_photo_url: str

class PreflightContextResponse(BaseModel):
    student_id: str
    student_name: str
    exam_code: str
    erp_photo_url: str
    # For demo RBAC: allowed roles returned by preflight
    allowed_roles: Optional[list] = None

class ProctorTokenResponse(BaseModel):
    token: str
    room_name: str

# ─── Mock Database ───
mock_sessions = {}

# Test users for demo
TEST_USERS = {
    'student': {'password': 'password', 'role': 'student', 'name': 'John Student'},
    'teacher': {'password': 'password', 'role': 'teacher', 'name': 'Prof. Elizabeth'},
    'admin': {'password': 'password', 'role': 'admin', 'name': 'Admin User'}
}

class LoginRequest(BaseModel):
    username: str
    password: str

class LoginResponse(BaseModel):
    student_id: str
    name: str
    role: str
    token: str

# ─── Helper Functions ───
def generate_mock_token(student_id: str, room_name: str) -> str:
    """Generate a mock JWT token for testing"""
    payload = {
        "identity": student_id,
        "name": f"Student {student_id}",
        "sub": student_id,
        "metadata": json.dumps({"room": room_name}),
    }
    return jwt.encode(payload, "test-secret", algorithm="HS256")

# ─── Endpoints ───

@app.get("/health")
async def health_check():
    """Health check endpoint"""
    return {
        "status": "Enterprise Core is Online",
        "version": "1.0.0-demo",
        "timestamp": datetime.now().isoformat()
    }

@app.post("/api/v1/login", response_model=LoginResponse)
async def login(login_req: LoginRequest):
    """Login endpoint with username/password"""
    try:
        username = login_req.username.lower().strip()
        password = login_req.password

        if username not in TEST_USERS:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid username or password"
            )

        user = TEST_USERS[username]
        if user['password'] != password:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid username or password"
            )

        # Generate token
        student_id = f"{username}_{hash(username + password) % 10000}"
        token = generate_mock_token(student_id, f"exam_{username}")

        logger.info(f"✓ User {username} logged in as {user['role']}")

        return LoginResponse(
            student_id=student_id,
            name=user['name'],
            role=user['role'],
            token=token
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Login error: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Login failed: {str(e)}"
        )

@app.get("/api/v1/stats")
async def get_stats(role: str):
    """Get dashboard statistics"""
    if role == "admin":
        return {
            "activeExams": 24,
            "totalStudents": 1204,
            "completionRate": "94%",
            "systemStatus": "Healthy",
            "timestamp": datetime.now().isoformat()
        }
    elif role == "teacher":
        return {
            "activeExams": 5,
            "StudentsEnrolled": 156,
            "avgCompletion": "94%",
            "systemHealth": "Optimal",
        }
    else:  # student
        return {
            "upcomingExams": 3,
            "completedExams": 12,
            "averageScore": "91%",
            "timestamp": datetime.now().isoformat()
        }

@app.get("/api/v1/exams")
async def get_exams(role: str, limit: int = 10):
    """Get exams list"""
    if role == "student":
        return [
            {"id": 1, "name": "CS101 Midterm", "date": "2025-06-15", "status": "upcoming"},
            {"id": 2, "name": "MATH201 Final", "date": "2025-06-20", "status": "upcoming"},
            {"id": 3, "name": "PHYS301 Quiz", "date": "2025-06-10", "status": "live"},
        ]
    else:
        return [
            {"id": 1, "name": "CS101 Midterm", "students": 45, "status": "live", "date": "Today"},
            {"id": 2, "name": "MATH201 Final", "students": 38, "status": "done", "date": "Yesterday"},
            {"id": 3, "name": "PHYS301 Quiz", "students": 52, "status": "upcoming", "date": "2 days ago"},
        ]

@app.get("/api/v1/alerts")
async def get_alerts():
    """Get real-time alerts"""
    return [
        {
            "id": 1,
            "student": "Alex Johnson",
            "exam": "CS101 Midterm",
            "message": "Unusual Activity Detected",
            "severity": "high",
            "time": "2 min ago"
        },
        {
            "id": 2,
            "student": "Sarah Smith",
            "exam": "MATH201 Final",
            "message": "Low Lighting",
            "severity": "medium",
            "time": "5 min ago"
        },
        {
            "id": 3,
            "student": "Mike Chen",
            "exam": "CS101 Midterm",
            "message": "Face Not Visible",
            "severity": "medium",
            "time": "8 min ago"
        }
    ]

@app.post("/api/v1/join-exam", response_model=ExamJoinResponse)
async def join_exam(join_req: ExamJoinRequest):
    """Join exam endpoint - returns LiveKit credentials"""
    try:
        # Extract token
        token_value = join_req.erp_jwt_token or join_req.token
        if not token_value:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Missing exam token payload. Provide `erp_jwt_token` or `token`."
            )
        
        # Mock JWT decode (in production, validate properly)
        student_id = f"student_{hash(token_value) % 10000}"
        exam_code = "CS101"  # Mock exam code
        student_name = "Demo Student"
        
        # Create room name
        room_name = f"exam_{exam_code}"
        
        # Generate mock token
        livekit_token = generate_mock_token(student_id, room_name)
        
        # Store session
        mock_sessions[student_id] = {
            "exam_code": exam_code,
            "room_name": room_name,
            "state": "IN_PROGRESS",
            "created_at": datetime.now().isoformat()
        }
        
        logger.info(f"✓ Student {student_id} joined exam {exam_code}")
        
        return ExamJoinResponse(
            livekit_url="ws://localhost:7880",
            token=livekit_token,
            room_name=room_name,
            state="IN_PROGRESS",
            student_id=student_id,
            exam_code=exam_code,
            erp_photo_url=""
        )
    
    except Exception as e:
        logger.error(f"Error joining exam: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to join exam: {str(e)}"
        )

@app.post("/api/v1/preflight-context", response_model=PreflightContextResponse)
async def get_preflight_context(join_req: ExamJoinRequest):
    """Get student info before joining exam"""
    try:
        token_value = join_req.erp_jwt_token or join_req.token
        if not token_value:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Missing token"
            )
        
            student_id = f"student_{hash(token_value) % 10000}"

            # Demo RBAC logic: infer allowed role from token contents for testing
            token_lower = token_value.lower() if isinstance(token_value, str) else ""
            if 'admin' in token_lower:
                allowed = ['admin']
            elif 'teacher' in token_lower:
                allowed = ['teacher']
            else:
                allowed = ['student']

            return PreflightContextResponse(
                student_id=student_id,
                student_name="Demo Student",
                exam_code="CS101",
                erp_photo_url="",
                allowed_roles=allowed
            )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to get context: {str(e)}"
        )

@app.get("/api/v1/proctor-token/{exam_code}", response_model=ProctorTokenResponse)
async def get_proctor_token(exam_code: str):
    """Get proctor token for monitoring"""
    try:
        room_name = f"exam_{exam_code}"
        token = generate_mock_token("PROCTOR_ADMIN", room_name)
        
        return ProctorTokenResponse(
            token=token,
            room_name=room_name
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to generate proctor token: {str(e)}"
        )

# ─── Catch-all for API endpoints ───
@app.post("/api/v1/exam/{exam_code}/submit")
async def submit_exam(exam_code: str):
    """Mock exam submission"""
    return {
        "status": "submitted",
        "exam_code": exam_code,
        "score": "95%",
        "timestamp": datetime.now().isoformat()
    }

@app.get("/api/v1/exam/{exam_code}")
async def get_exam(exam_code: str):
    """Mock get exam details"""
    return {
        "id": exam_code,
        "name": f"Exam {exam_code}",
        "duration": "2 hours",
        "questions": 50,
        "status": "active"
    }

@app.get("/api/v1/student/exams")
async def get_student_exams():
    """Get student's exams"""
    return [
        {
            "id": 1,
            "name": "CS101 Midterm",
            "date": "2025-06-15",
            "time": "10:00 AM",
            "duration": "2 hrs",
            "status": "upcoming"
        },
        {
            "id": 2,
            "name": "MATH201 Final",
            "date": "2025-06-20",
            "time": "2:00 PM",
            "duration": "3 hrs",
            "status": "upcoming"
        }
    ]

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8000)
