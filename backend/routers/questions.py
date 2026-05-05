"""
Backend router for exam questions management
"""

from fastapi import APIRouter, HTTPException, Depends
from typing import List, Optional
import asyncpg
from uuid import UUID
import os

router = APIRouter(prefix="/api/v1/exam", tags=["questions"])

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://localhost:5432/proctorshield")


async def get_pool():
    """Get database connection pool"""
    pool = await asyncpg.create_pool(DATABASE_URL, min_size=2, max_size=5)
    yield pool
    await pool.close()


# ============= QUESTION MANAGEMENT =============

@router.post("/{exam_id}/questions")
async def create_question(
    exam_id: str,
    question_data: dict,
    pool = Depends(get_pool)
):
    """
    Create a new question for an exam
    
    question_data = {
        "question_text": "What is...",
        "question_type": "mcq_single",  # or 'mcq_multiple', 'coding'
        "marks": 1,
        "options": [  # for MCQ only
            {"text": "Option A", "is_correct": true},
            {"text": "Option B", "is_correct": false}
        ],
        "testcases": [  # for coding only
            {"input": "5", "output": "10", "is_hidden": false}
        ]
    }
    """
    async with pool.acquire() as conn:
        try:
            # Create question
            q_id = await conn.fetchval("""
                INSERT INTO exam_questions (exam_id, question_text, question_type, marks)
                VALUES ($1, $2, $3, $4)
                RETURNING id
            """, exam_id, question_data["question_text"], question_data["question_type"], 
            question_data.get("marks", 1))
            
            # Add options if MCQ
            if question_data["question_type"] in ["mcq_single", "mcq_multiple"]:
                for idx, opt in enumerate(question_data.get("options", [])):
                    await conn.execute("""
                        INSERT INTO question_options (question_id, option_text, is_correct, sort_order)
                        VALUES ($1, $2, $3, $4)
                    """, q_id, opt["text"], opt.get("is_correct", False), idx)
            
            # Add testcases if coding
            elif question_data["question_type"] == "coding":
                for idx, tc in enumerate(question_data.get("testcases", [])):
                    await conn.execute("""
                        INSERT INTO coding_testcases (question_id, input_value, expected_output, is_hidden, sort_order)
                        VALUES ($1, $2, $3, $4, $5)
                    """, q_id, tc["input"], tc["output"], tc.get("is_hidden", False), idx)
            
            return {"question_id": str(q_id), "message": "Question created"}
            
        except Exception as e:
            raise HTTPException(status_code=400, detail=str(e))


@router.get("/{exam_id}/questions")
async def get_exam_questions(exam_id: str, pool = Depends(get_pool)):
    """Get all questions for an exam with their options/testcases"""
    async with pool.acquire() as conn:
        questions = await conn.fetch("""
            SELECT id, question_text, question_type, marks, sort_order
            FROM exam_questions
            WHERE exam_id = $1
            ORDER BY sort_order ASC
        """, exam_id)
        
        result = []
        for q in questions:
            q_dict = {
                "id": str(q["id"]),
                "question_text": q["question_text"],
                "question_type": q["question_type"],
                "marks": q["marks"]
            }
            
            if q["question_type"] in ["mcq_single", "mcq_multiple"]:
                options = await conn.fetch("""
                    SELECT id, option_text, is_correct
                    FROM question_options
                    WHERE question_id = $1
                    ORDER BY sort_order ASC
                """, q["id"])
                q_dict["options"] = [{
                    "id": str(o["id"]),
                    "text": o["option_text"],
                    "is_correct": o["is_correct"]
                } for o in options]
            
            elif q["question_type"] == "coding":
                testcases = await conn.fetch("""
                    SELECT id, input_value, expected_output, is_hidden
                    FROM coding_testcases
                    WHERE question_id = $1 AND is_hidden = FALSE
                    ORDER BY sort_order ASC
                """, q["id"])
                q_dict["testcases"] = [{
                    "id": str(tc["id"]),
                    "input": tc["input_value"],
                    "expected_output": tc["expected_output"]
                } for tc in testcases]
            
            result.append(q_dict)
        
        return {"questions": result}


@router.put("/{exam_id}/questions/{question_id}")
async def update_question(
    exam_id: str,
    question_id: str,
    updates: dict,
    pool = Depends(get_pool)
):
    """Update a question"""
    async with pool.acquire() as conn:
        await conn.execute("""
            UPDATE exam_questions
            SET question_text = COALESCE($1, question_text),
                marks = COALESCE($2, marks)
            WHERE id = $3 AND exam_id = $4
        """, updates.get("question_text"), updates.get("marks"), question_id, exam_id)
        
        return {"message": "Question updated"}


@router.delete("/{exam_id}/questions/{question_id}")
async def delete_question(exam_id: str, question_id: str, pool = Depends(get_pool)):
    """Delete a question"""
    async with pool.acquire() as conn:
        await conn.execute("""
            DELETE FROM exam_questions
            WHERE id = $1 AND exam_id = $2
        """, question_id, exam_id)
        
        return {"message": "Question deleted"}


# ============= STUDENT SUBMISSION (ANSWERS) =============

@router.post("/{exam_id}/submit-question-response")
async def submit_question_response(
    exam_id: str,
    response_data: dict,
    pool = Depends(get_pool)
):
    """
    Submit answer to a question
    
    response_data = {
        "submission_id": "<uuid>",
        "question_id": "<uuid>",
        "response_text": "Student's answer"  # for coding/text
        "response_json": [...]  # for multiple choice (array of selected option IDs)
    }
    """
    async with pool.acquire() as conn:
        try:
            await conn.execute("""
                INSERT INTO student_question_responses 
                (submission_id, question_id, response_text, response_json)
                VALUES ($1, $2, $3, $4)
                ON CONFLICT (submission_id, question_id) DO UPDATE SET
                response_text = $3,
                response_json = $4,
                updated_at = NOW()
            """, 
            response_data["submission_id"],
            response_data["question_id"],
            response_data.get("response_text"),
            response_data.get("response_json")
            )
            return {"message": "Response recorded"}
        except Exception as e:
            raise HTTPException(status_code=400, detail=str(e))
