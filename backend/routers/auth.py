import os
import jwt
import logging
from datetime import datetime, timedelta, timezone
from uuid import uuid4
from pathlib import Path
from typing import Optional
from fastapi import APIRouter, HTTPException, Depends, status, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel
import asyncpg

# Try to import livekit, but continue if not available
try:
    from livekit import api
except ImportError:
    api = None
    logging.warning("LiveKit API not available - some features may not work")

# Initialize router
router = APIRouter()
logger = logging.getLogger(__name__)

# ─── CONFIGURATION ───
ERP_JWT_SECRET = os.getenv("ERP_JWT_SECRET", "shared-secret-with-java-erp")
LIVEKIT_API_KEY = os.getenv("LIVEKIT_API_KEY", "devkey")
LIVEKIT_API_SECRET = os.getenv("LIVEKIT_API_SECRET", "f47ac10b58cc4372a5670e02b2c3d479f47ac10b58cc4372")
LIVEKIT_URL = os.getenv("LIVEKIT_URL", "ws://localhost:7880")
BACKEND_PUBLIC_URL = os.getenv("BACKEND_PUBLIC_URL", "http://127.0.0.1:8000")
STUDENT_PHOTOS_DIR = Path(__file__).resolve().parent.parent / "student_photos"

# ─── DATABASE DEPENDENCY (High-Performance Pool) ───
async def get_db_connection(request: Request):
    """
    Grabs a fast, pre-warmed connection from the pool we initialized in main.py.
    This prevents the database from crashing when 1,000 students connect at once.
    """
    async with request.app.state.db_pool.acquire() as conn:
        yield conn

# ─── REQUEST/RESPONSE SCHEMAS ───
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


class ProctorTokenResponse(BaseModel):
    token: str
    room_name: str


# ─── LOGIN MODELS (Demo Authentication) ───
class LoginRequest(BaseModel):
    username: str
    password: str


class LoginResponse(BaseModel):
    student_id: str
    name: str
    role: str
    token: str


# ─── TEST USERS (Demo RBAC) ───
TEST_USERS = {
    'student': {'password': 'password', 'role': 'student', 'name': 'John Student', 'id': '11111111-1111-1111-1111-111111111111'},
    'teacher': {'password': 'password', 'role': 'teacher', 'name': 'Prof. Elizabeth', 'id': '22222222-2222-2222-2222-222222222222'},
    'admin': {'password': 'password', 'role': 'admin', 'name': 'Admin User', 'id': '33333333-3333-3333-3333-333333333333'}
}

# ─── DEMO PORTAL STORE (in-memory) ───
APP_JWT_SECRET = os.getenv("ERP_JWT_SECRET", "shared-secret-with-java-erp")
auth_bearer = HTTPBearer()
DEMO_EXAMS: list[dict] = []


class TeacherExamCreateRequest(BaseModel):
    title: str
    description: Optional[str] = ""
    course_name: Optional[str] = "General"
    target_branch: Optional[str] = "ALL"
    target_section: Optional[str] = "ALL"
    duration_mins: int = 60
    total_marks: float = 100


def decode_portal_token(token: str) -> dict:
    for secret in (APP_JWT_SECRET, ERP_JWT_SECRET):
        try:
            return jwt.decode(token, secret, algorithms=["HS256"])
        except jwt.InvalidTokenError:
            continue
    raise HTTPException(status_code=401, detail="Invalid token")


def get_portal_user(credentials: HTTPAuthorizationCredentials = Depends(auth_bearer)) -> dict:
    payload = decode_portal_token(credentials.credentials)
    role = payload.get("role")
    if role not in {"student", "teacher", "admin"}:
        raise HTTPException(status_code=403, detail="Unauthorized role")
    return payload


def get_teacher_or_admin(current_user: dict = Depends(get_portal_user)) -> dict:
    if current_user.get("role") not in {"teacher", "admin"}:
        raise HTTPException(status_code=403, detail="Teacher/Admin access only")
    return current_user


def get_student_user(current_user: dict = Depends(get_portal_user)) -> dict:
    if current_user.get("role") != "student":
        raise HTTPException(status_code=403, detail="Student access only")
    return current_user


# ─── LOGIN ENDPOINT ───
@router.post("/api/v1/login", response_model=LoginResponse)
async def login(login_req: LoginRequest):
    """Login endpoint with username/password - Demo/Development only"""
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
        student_id = user['id']
        secret = APP_JWT_SECRET
        token_payload = {
            "identity": student_id,
            "name": user['name'],
            "role": user['role'],
            "sub": student_id,
            "iat": int(datetime.now(timezone.utc).timestamp()),
            "exp": int((datetime.now(timezone.utc) + timedelta(hours=12)).timestamp()),
        }
        token = jwt.encode(token_payload, secret, algorithm="HS256")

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


@router.get("/api/v1/system/status")
async def get_system_status(request: Request):
    db_connected = False
    db_error = None
    pool = getattr(request.app.state, "db_pool", None)

    if pool is not None:
        try:
            async with pool.acquire() as conn:
                await conn.fetchval("SELECT 1")
            db_connected = True
        except Exception as e:
            db_error = str(e)

    return {
        "api": "ok",
        "database": {
            "connected": db_connected,
            "error": db_error,
        },
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@router.post("/api/v1/teacher/exams")
async def create_teacher_exam(
    body: TeacherExamCreateRequest,
    request: Request,
    current_user: dict = Depends(get_teacher_or_admin),
):
    now = datetime.now(timezone.utc)
    exam_id = str(uuid4())
    exam_code = f"EXAM-{str(uuid4()).split('-')[0].upper()}"
    start_at = now + timedelta(minutes=5)
    end_at = start_at + timedelta(minutes=max(5, body.duration_mins))

    pool = getattr(request.app.state, "db_pool", None)
    if pool is not None:
        try:
            async with pool.acquire() as conn:
                course_row = await conn.fetchrow(
                    """
                    SELECT id, course_name
                    FROM erp_courses
                    WHERE is_active = TRUE
                    ORDER BY created_at DESC
                    LIMIT 1
                    """
                )

                if course_row:
                    db_exam_id = await conn.fetchval(
                        """
                        INSERT INTO erp_exams (
                            exam_code, course_id, created_by,
                            title, description,
                            target_branch, target_section,
                            exam_type, duration_mins, total_marks,
                            start_time, end_time, is_published
                        )
                        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, TRUE)
                        RETURNING id
                        """,
                        exam_code,
                        course_row["id"],
                        current_user.get("sub"),
                        body.title.strip(),
                        (body.description or "").strip(),
                        (body.target_branch or "ALL").strip() or "ALL",
                        (body.target_section or "ALL").strip() or "ALL",
                        "mcq",
                        max(5, int(body.duration_mins)),
                        float(body.total_marks),
                        start_at,
                        end_at,
                    )

                    record = {
                        "exam_id": str(db_exam_id),
                        "exam_code": exam_code,
                        "title": body.title.strip(),
                        "description": (body.description or "").strip(),
                        "course_name": course_row["course_name"],
                        "target_branch": (body.target_branch or "ALL").strip() or "ALL",
                        "target_section": (body.target_section or "ALL").strip() or "ALL",
                        "duration_mins": max(5, int(body.duration_mins)),
                        "total_marks": float(body.total_marks),
                        "start_time": start_at.isoformat(),
                        "end_time": end_at.isoformat(),
                        "teacher_id": current_user.get("sub"),
                        "teacher_name": current_user.get("name", "Teacher"),
                        "created_at": now.isoformat(),
                    }
                    DEMO_EXAMS.append(record)
                    return {"message": "Exam created successfully", "exam": record}
        except Exception as e:
            logger.warning(f"Falling back to in-memory exam store: {e}")

    record = {
        "exam_id": exam_id,
        "exam_code": exam_code,
        "title": body.title.strip(),
        "description": (body.description or "").strip(),
        "course_name": (body.course_name or "General").strip() or "General",
        "target_branch": (body.target_branch or "ALL").strip() or "ALL",
        "target_section": (body.target_section or "ALL").strip() or "ALL",
        "duration_mins": max(5, int(body.duration_mins)),
        "total_marks": float(body.total_marks),
        "start_time": start_at.isoformat(),
        "end_time": end_at.isoformat(),
        "teacher_id": current_user.get("sub"),
        "teacher_name": current_user.get("name", "Teacher"),
        "created_at": now.isoformat(),
    }
    DEMO_EXAMS.append(record)

    return {
        "message": "Exam created successfully",
        "exam": record,
    }


@router.get("/api/v1/teacher/exams/mine")
async def list_teacher_exams(
    request: Request,
    current_user: dict = Depends(get_teacher_or_admin),
):
    teacher_id = current_user.get("sub")
    pool = getattr(request.app.state, "db_pool", None)

    if pool is not None:
        try:
            async with pool.acquire() as conn:
                rows = await conn.fetch(
                    """
                    SELECT
                        e.id AS exam_id,
                        e.exam_code,
                        e.title,
                        e.description,
                        e.target_branch,
                        e.target_section,
                        e.duration_mins,
                        e.total_marks,
                        e.start_time,
                        e.end_time,
                        e.is_published,
                        c.course_name,
                        u.name AS teacher_name
                    FROM erp_exams e
                    JOIN erp_courses c ON c.id = e.course_id
                    JOIN erp_users u ON u.id = e.created_by
                    WHERE e.created_by = $1
                    ORDER BY e.created_at DESC
                    """,
                    teacher_id,
                )

            return {
                "exams": [
                    {
                        "exam_id": str(r["exam_id"]),
                        "exam_code": r["exam_code"],
                        "title": r["title"],
                        "description": r["description"],
                        "course_name": r["course_name"],
                        "target_branch": r["target_branch"],
                        "target_section": r["target_section"],
                        "duration_mins": r["duration_mins"],
                        "total_marks": float(r["total_marks"]),
                        "start_time": r["start_time"].isoformat(),
                        "end_time": r["end_time"].isoformat(),
                        "teacher_id": teacher_id,
                        "teacher_name": r["teacher_name"],
                        "created_at": r["start_time"].isoformat(),
                        "is_published": r["is_published"],
                    }
                    for r in rows
                ]
            }
        except Exception as e:
            logger.warning(f"Teacher exams DB lookup failed, using demo store: {e}")

    exams = [e for e in DEMO_EXAMS if e.get("teacher_id") == teacher_id]
    exams.sort(key=lambda e: e.get("created_at", ""), reverse=True)
    return {"exams": exams}


@router.get("/api/v1/student/exams")
async def list_student_exams(
    request: Request,
    current_user: dict = Depends(get_student_user),
):
    pool = getattr(request.app.state, "db_pool", None)
    student_id = current_user.get("sub")

    if pool is not None:
        try:
            async with pool.acquire() as conn:
                profile = await conn.fetchrow(
                    """
                    SELECT u.id, s.branch, s.section
                    FROM erp_users u
                    JOIN erp_students s ON s.id = u.id
                    WHERE u.id = $1 AND u.is_active = TRUE
                    """,
                    student_id,
                )
                if profile:
                    rows = await conn.fetch(
                        """
                        SELECT
                            e.id AS exam_id,
                            e.exam_code,
                            e.title,
                            e.description,
                            e.exam_type,
                            e.duration_mins,
                            e.total_marks,
                            e.start_time,
                            e.end_time,
                            c.course_name,
                            c.course_code,
                            u.name AS teacher_name,
                            sub.status AS submission_status,
                            sub.obtained_marks,
                            sub.percentage,
                            es.state AS session_state
                        FROM erp_exams e
                        JOIN erp_courses c ON c.id = e.course_id
                        JOIN erp_users u ON u.id = e.created_by
                        LEFT JOIN erp_submissions sub
                               ON sub.exam_id = e.id AND sub.student_id = $1
                        LEFT JOIN exam_sessions es
                               ON es.exam_code = e.exam_code AND es.student_id = $2
                        WHERE e.is_published = TRUE
                          AND (e.target_branch = $3 OR e.target_branch = 'ALL')
                          AND (e.target_section = $4 OR e.target_section = 'ALL')
                        ORDER BY e.start_time DESC
                        """,
                        student_id,
                        student_id,
                        profile["branch"],
                        profile["section"],
                    )

                    return {
                        "exams": [
                            {
                                "exam_id": str(r["exam_id"]),
                                "exam_code": r["exam_code"],
                                "title": r["title"],
                                "description": r["description"],
                                "exam_type": r["exam_type"],
                                "duration_mins": r["duration_mins"],
                                "total_marks": float(r["total_marks"]),
                                "start_time": r["start_time"].isoformat(),
                                "end_time": r["end_time"].isoformat(),
                                "course_name": r["course_name"],
                                "course_code": r["course_code"],
                                "teacher_name": r["teacher_name"],
                                "submission_status": r["submission_status"],
                                "obtained_marks": float(r["obtained_marks"]) if r["obtained_marks"] else None,
                                "percentage": float(r["percentage"]) if r["percentage"] else None,
                                "session_state": r["session_state"],
                            }
                            for r in rows
                        ]
                    }
        except Exception as e:
            logger.warning(f"Student exams DB lookup failed, using demo store: {e}")

    exams = sorted(DEMO_EXAMS, key=lambda e: e.get("start_time", ""))
    return {"exams": exams}


@router.get("/api/v1/student/exam-by-code/{exam_code}")
async def get_demo_exam_by_code(
    exam_code: str,
    request: Request,
    _: dict = Depends(get_student_user),
):
    pool = getattr(request.app.state, "db_pool", None)
    if pool is not None:
        try:
            async with pool.acquire() as conn:
                row = await conn.fetchrow(
                    """
                    SELECT
                        e.id AS exam_id,
                        e.exam_code,
                        e.title,
                        e.duration_mins,
                        e.total_marks,
                        e.start_time,
                        e.end_time,
                        c.course_name
                    FROM erp_exams e
                    JOIN erp_courses c ON c.id = e.course_id
                    WHERE e.exam_code = $1 AND e.is_published = TRUE
                    """,
                    exam_code,
                )
                if row:
                    return {
                        "exam_id": str(row["exam_id"]),
                        "exam_code": row["exam_code"],
                        "title": row["title"],
                        "duration_mins": row["duration_mins"],
                        "total_marks": float(row["total_marks"]),
                        "course_name": row["course_name"],
                        "start_time": row["start_time"].isoformat(),
                        "end_time": row["end_time"].isoformat(),
                    }
        except Exception as e:
            logger.warning(f"Exam code DB lookup failed, using demo store: {e}")

    exam = next((e for e in DEMO_EXAMS if e.get("exam_code") == exam_code), None)
    if not exam:
        raise HTTPException(status_code=404, detail=f"No exam found for code: {exam_code}")

    return {
        "exam_id": exam.get("exam_id"),
        "exam_code": exam.get("exam_code"),
        "title": exam.get("title"),
        "duration_mins": exam.get("duration_mins"),
        "total_marks": exam.get("total_marks"),
        "course_name": exam.get("course_name"),
        "start_time": exam.get("start_time"),
        "end_time": exam.get("end_time"),
    }


@router.get("/api/v1/student/exam-token/{exam_code}")
async def issue_student_exam_token(
    exam_code: str,
    current_user: dict = Depends(get_student_user),
):
    exam = next((e for e in DEMO_EXAMS if e.get("exam_code") == exam_code), None)
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")

    now = datetime.now(timezone.utc)
    token_payload = {
        "sub": current_user.get("sub"),
        "name": current_user.get("name", "Student"),
        "role": "student",
        "exam_code": exam_code,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=2)).timestamp()),
    }
    erp_token = jwt.encode(token_payload, ERP_JWT_SECRET, algorithm="HS256")

    return {
        "exam_code": exam_code,
        "token": erp_token,
        "expires_in_seconds": 7200,
    }


@router.get("/api/v1/proctor-token/{exam_code}", response_model=ProctorTokenResponse)
async def get_proctor_token(exam_code: str):
    room_name = f"exam_{exam_code}"
    try:
        token = api.AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET)
        token.with_identity("PROCTOR_ADMIN")
        token.with_name("Head Proctor")
        token.with_grants(api.VideoGrants(
            room_join=True,
            room=room_name,
            can_publish=False,
            can_publish_data=False,
            can_subscribe=True,
            hidden=True,
        ))
        return ProctorTokenResponse(token=token.to_jwt(), room_name=room_name)
    except Exception as e:
        logger.error(f"Proctor Token Generation Failed: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not generate proctor token.",
        )


def decode_exam_token(erp_jwt_token: str):
    try:
        payload = jwt.decode(erp_jwt_token, ERP_JWT_SECRET, algorithms=["HS256"])
        student_id = payload.get("sub")
        student_name = payload.get("name") or student_id
        exam_code = payload.get("exam_code")

        if not exam_code:
            raise HTTPException(
                status_code=400,
                detail="Exam token required (missing exam_code claim)"
    )

        return student_id, student_name, exam_code
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Exam token has expired.")
    except (jwt.InvalidTokenError, ValueError) as e:
        logger.error(f"JWT Verification Failed: {str(e)}")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid exam token.")


def extract_join_token(join_req: ExamJoinRequest) -> str:
    jwt_token = join_req.erp_jwt_token or join_req.token
    if not jwt_token:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Missing exam token payload. Provide `erp_jwt_token` or `token`.",
        )
    return jwt_token


def resolve_student_photo_url(student_id: str) -> str:
    for ext in ("jpg", "jpeg", "png", "webp"):
        file_name = f"{student_id}.{ext}"
        if (STUDENT_PHOTOS_DIR / file_name).exists():
            return f"{BACKEND_PUBLIC_URL}/student_photos/{file_name}"

    # Let the client use /student_profile.jpg as local fallback.
    return ""


@router.post("/api/v1/preflight-context", response_model=PreflightContextResponse)
async def get_preflight_context(join_req: ExamJoinRequest):
    student_id, student_name, exam_code = decode_exam_token(extract_join_token(join_req))
    return PreflightContextResponse(
        student_id=student_id,
        student_name=student_name,
        exam_code=exam_code,
        erp_photo_url=resolve_student_photo_url(student_id),
    )

# ─── THE CORE ENDPOINT ───
@router.post("/api/v1/join-exam", response_model=ExamJoinResponse)
async def join_exam(join_req: ExamJoinRequest, db: asyncpg.Connection = Depends(get_db_connection)):
    """
    1. Verifies the Java ERP JWT.
    2. Checks PostgreSQL to ensure the student is allowed to test.
    3. Updates the State Machine.
    4. Generates a secure, scoped WebRTC token.
    """
    
    # STEP 1: Cryptographic Verification of the Java ERP Token
    student_id, student_name, exam_code = decode_exam_token(extract_join_token(join_req))

    is_mobile_client = (join_req.client_type or "desktop").lower() == "mobile"

    # STEP 2: Database State Machine Enforcement
    # Fetch the current exam session state
    session_record = await db.fetchrow(
        "SELECT id, state FROM exam_sessions WHERE exam_code = $1 AND student_id = $2",
        exam_code, student_id
    )

    if not session_record:
        # Idempotent insert prevents duplicate-key races when React dev mode fires duplicate requests.
        await db.execute(
            """
            INSERT INTO exam_sessions (exam_code, student_id, state, scheduled_at)
            VALUES ($1, $2, 'SCHEDULED', NOW())
            ON CONFLICT (exam_code, student_id) DO NOTHING
            """,
            exam_code, student_id
        )
        session_record = await db.fetchrow(
            "SELECT id, state FROM exam_sessions WHERE exam_code = $1 AND student_id = $2",
            exam_code, student_id
        )

    if not session_record:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to initialize exam session.",
        )

    current_state = session_record['state']

    # CRITICAL: Prevent completed/suspended exams from being rejoined
    if current_state in ['SUBMITTED', 'REPORT_GENERATED', 'ARCHIVED', 'SUSPENDED']:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, 
            detail=f"Cannot join exam. Current state is: {current_state}"
        )

    # STEP 3: State Transition
    # Desktop join activates exam state; mobile desk-cam token does not mutate session state.
    if not is_mobile_client:
        if current_state == 'SCHEDULED':
            await db.execute(
                "UPDATE exam_sessions SET state = 'IDENTITY_CHECK', identity_at = NOW() WHERE exam_code = $1 AND student_id = $2",
                exam_code, student_id
            )
            current_state = 'IDENTITY_CHECK'

        if current_state in ['IDENTITY_CHECK', 'PAUSED']:
            await db.execute(
                "UPDATE exam_sessions SET state = 'IN_PROGRESS' WHERE exam_code = $1 AND student_id = $2",
                exam_code, student_id
            )
            current_state = 'IN_PROGRESS'

    # STEP 4: LiveKit Room Topology (1 Room Per Exam)
    room_name = f"exam_{exam_code}"

    # STEP 5: Generate the Scoped WebRTC Token
    try:
        token = api.AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET)
        participant_identity = f"{student_id}_MOBILE" if is_mobile_client else student_id
        participant_name = f"{student_name} (Desk Cam)" if is_mobile_client else student_name
        token.with_identity(participant_identity)
        token.with_name(participant_name)
        
        # Security: The student can publish video, but CANNOT subscribe.
        # This prevents them from somehow hacking the client to view other students' exams.
        token.with_grants(api.VideoGrants(
            room_join=True,
            room=room_name,
            can_publish=True,     
            can_publish_data=True, # Allows sending behavioral telemetry via LiveKit DataChannels
            can_subscribe=False,   
            hidden=False
        ))
        
        jwt_token = token.to_jwt()
        
    except Exception as e:
        logger.error(f"LiveKit Token Generation Failed: {str(e)}")
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Could not generate video token.")

    # Update DB with the room name
    await db.execute(
        "UPDATE exam_sessions SET livekit_room = $1 WHERE exam_code = $2 AND student_id = $3",
        room_name, exam_code, student_id
    )

    return ExamJoinResponse(
        livekit_url=LIVEKIT_URL,
        token=jwt_token,
        room_name=room_name,
        state=current_state,
        student_id=student_id,
        exam_code=exam_code,
        erp_photo_url=resolve_student_photo_url(student_id),
    )