import os
import jwt
import uuid
import logging
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Request, HTTPException, Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1/tauri", tags=["tauri"])
bearer = HTTPBearer()

# Short-lived launch token secret
LAUNCH_SECRET = os.getenv("LAUNCH_SECRET", os.getenv("ERP_JWT_SECRET", "shared-secret-with-java-erp"))
ERP_JWT_SECRET = os.getenv("ERP_JWT_SECRET", "shared-secret-with-java-erp")


def decode_erp_jwt(token: str) -> dict:
    try:
        return jwt.decode(token, ERP_JWT_SECRET, algorithms=["HS256"])
    except Exception as e:
        raise HTTPException(status_code=401, detail="Invalid ERP token")


@router.post("/launch-token")
async def create_launch_token(body: dict, request: Request, credentials: HTTPAuthorizationCredentials = Depends(bearer)):
    """Create a short-lived launch JWT for Tauri to authenticate and fetch exam data.

    Body: { "exam_id": "<uuid>" }
    Requires Authorization: Bearer <ERP_JWT_TOKEN>
    """
    token = credentials.credentials
    payload = decode_erp_jwt(token)
    student_id = payload.get("sub")
    exam_id = body.get("exam_id")
    if not exam_id:
        raise HTTPException(status_code=400, detail="Missing exam_id")

    pool = getattr(request.app.state, "db_pool", None)
    if pool is None:
        raise HTTPException(status_code=503, detail="Database unavailable")

    # Ensure student is allowed and create (or fetch) submission row
    async with pool.acquire() as conn:
        # Verify exam and student eligibility (same checks as start-exam)
        exam = await conn.fetchrow(
            """
            SELECT e.id, e.exam_code, e.title, e.total_marks, e.start_time, e.end_time
            FROM erp_exams    e
            JOIN erp_students s ON s.id = $1
            WHERE e.id = $2
              AND e.is_published = TRUE
              AND (e.target_branch  = s.branch OR e.target_branch = 'ALL')
              AND (e.target_section = s.section OR e.target_section = 'ALL')
            """,
            uuid.UUID(student_id),
            uuid.UUID(exam_id),
        )
        if not exam:
            raise HTTPException(status_code=404, detail="Exam not found or not available for your branch/section")

        now = datetime.now(timezone.utc)
        if now < exam["start_time"] or now > exam["end_time"]:
            raise HTTPException(status_code=400, detail="Exam not active")

        submission_id = await conn.fetchval(
            """
            INSERT INTO erp_submissions (exam_id, student_id, status, total_marks)
            VALUES ($1, $2, 'in_progress', $3)
            ON CONFLICT (exam_id, student_id) DO UPDATE
                SET updated_at = now()
            RETURNING id
            """,
            uuid.UUID(exam_id),
            uuid.UUID(student_id),
            exam["total_marks"],
        )

    # Issue a short-lived launch token
    launch_payload = {
        "sub": student_id,
        "exam_id": exam_id,
        "submission_id": str(submission_id),
        "iat": int(datetime.now(timezone.utc).timestamp()),
        "exp": int((datetime.now(timezone.utc) + timedelta(minutes=5)).timestamp()),
        "jti": str(uuid.uuid4()),
    }
    token = jwt.encode(launch_payload, LAUNCH_SECRET, algorithm="HS256")

    return {"launch_token": token, "expires_in": 300}


def decode_launch_token(token: str) -> dict:
    try:
        return jwt.decode(token, LAUNCH_SECRET, algorithms=["HS256"])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Launch token expired")
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid launch token")


@router.get("/fetch-exam")
async def tauri_fetch_exam(request: Request, credentials: HTTPAuthorizationCredentials = Depends(bearer)):
    """Tauri calls this with Authorization: Bearer <launch_token> to fetch exam questions and submission id."""
    token = credentials.credentials
    payload = decode_launch_token(token)
    student_id = payload.get("sub")
    exam_id = payload.get("exam_id")
    submission_id = payload.get("submission_id")

    pool = getattr(request.app.state, "db_pool", None)
    if pool is None:
        raise HTTPException(status_code=503, detail="Database unavailable")

    async with pool.acquire() as conn:
        # Reuse question fetch logic from student router
        rows = await conn.fetch(
            """
            SELECT
                id, question_type, title, marks, order_index, is_required,
                options, description, input_format, output_format,
                constraints, time_limit_ms, memory_limit_mb,
                left_items, right_items
            FROM erp_questions
            WHERE exam_id = $1
            ORDER BY order_index ASC
            """,
            uuid.UUID(exam_id),
        )

    questions = []
    for r in rows:
        q = {
            "id": str(r["id"]),
            "question_type": r["question_type"],
            "title": r["title"],
            "marks": float(r["marks"]),
            "order_index": r["order_index"],
            "is_required": r["is_required"],
        }
        if r["options"]: q["options"] = r["options"]
        if r["description"]: q["description"] = r["description"]
        if r["input_format"]: q["input_format"] = r["input_format"]
        if r["output_format"]: q["output_format"] = r["output_format"]
        if r["constraints"]: q["constraints"] = r["constraints"]
        if r["time_limit_ms"]: q["time_limit_ms"] = r["time_limit_ms"]
        if r["memory_limit_mb"]: q["memory_limit_mb"] = r["memory_limit_mb"]
        if r["left_items"]: q["left_items"] = r["left_items"]
        if r["right_items"]: q["right_items"] = r["right_items"]
        questions.append(q)

    return {
        "exam_id": exam_id,
        "submission_id": submission_id,
        "questions": questions,
    }


@router.post("/submit")
async def tauri_submit(body: dict, request: Request, credentials: HTTPAuthorizationCredentials = Depends(bearer)):
    """Tauri submits answers. Body: { answers: { question_id: answer_data } }"""
    token = credentials.credentials
    payload = decode_launch_token(token)
    student_id = payload.get("sub")
    exam_id = payload.get("exam_id")

    answers = body.get("answers") or {}
    if not isinstance(answers, dict):
        raise HTTPException(status_code=400, detail="Invalid answers payload")

    pool = getattr(request.app.state, "db_pool", None)
    if pool is None:
        raise HTTPException(status_code=503, detail="Database unavailable")

    async with pool.acquire() as conn:
        async with conn.transaction():
            submission = await conn.fetchrow(
                """
                SELECT id, status
                FROM erp_submissions
                WHERE exam_id = $1 AND student_id = $2
                FOR UPDATE
                """,
                uuid.UUID(exam_id),
                uuid.UUID(student_id),
            )
            if not submission:
                raise HTTPException(status_code=404, detail="No active submission found")
            if submission["status"] != "in_progress":
                raise HTTPException(status_code=400, detail=f"Cannot submit — status is '{submission['status']}'")

            for question_id, answer_data in answers.items():
                await conn.execute(
                    """
                    INSERT INTO erp_submission_answers
                        (submission_id, question_id, answer_data, answered_at)
                    VALUES ($1, $2, $3, now())
                    ON CONFLICT (submission_id, question_id) DO UPDATE
                        SET answer_data = EXCLUDED.answer_data,
                            answered_at = now()
                    """,
                    submission["id"],
                    uuid.UUID(question_id),
                    json.dumps(answer_data),
                )

            await conn.execute(
                """
                UPDATE erp_submissions
                SET status = 'submitted', submitted_at = now(), updated_at = now()
                WHERE id = $1
                """,
                submission["id"],
            )

    return {"message": "Submitted via Tauri", "submission_id": str(submission["id"]) }
