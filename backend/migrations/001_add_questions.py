"""
Database migration: Add exam_questions and question_options tables
"""

MIGRATION = """

-- Create exam_questions table for all question types
CREATE TABLE IF NOT EXISTS exam_questions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    exam_id UUID NOT NULL REFERENCES exams(exam_id) ON DELETE CASCADE,
    question_text TEXT NOT NULL,
    question_type VARCHAR(50) NOT NULL,  -- 'mcq_single', 'mcq_multiple', 'coding'
    marks INT DEFAULT 1,
    sort_order INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    CONSTRAINT question_type_check CHECK (question_type IN ('mcq_single', 'mcq_multiple', 'coding'))
);

-- Create table for MCQ options
CREATE TABLE IF NOT EXISTS question_options (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_id UUID NOT NULL REFERENCES exam_questions(id) ON DELETE CASCADE,
    option_text TEXT NOT NULL,
    is_correct BOOLEAN DEFAULT FALSE,
    sort_order INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Create table for coding question test cases
CREATE TABLE IF NOT EXISTS coding_testcases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_id UUID NOT NULL REFERENCES exam_questions(id) ON DELETE CASCADE,
    input_value TEXT NOT NULL,
    expected_output TEXT NOT NULL,
    is_hidden BOOLEAN DEFAULT FALSE,  -- hidden from student
    sort_order INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Create student submissions for questions
CREATE TABLE IF NOT EXISTS student_question_responses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id UUID NOT NULL REFERENCES erp_submissions(id) ON DELETE CASCADE,
    question_id UUID NOT NULL REFERENCES exam_questions(id),
    response_text TEXT,  -- for MCQ/coding
    response_json JSONB,  -- for multiple answer MCQ (array of selected option IDs)
    marks_obtained INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Create indices for performance
CREATE INDEX idx_questions_exam ON exam_questions(exam_id);
CREATE INDEX idx_options_question ON question_options(question_id);
CREATE INDEX idx_testcases_question ON coding_testcases(question_id);
CREATE INDEX idx_responses_submission ON student_question_responses(submission_id);
"""

print("Migration ready. Run: psql -U admin -d proctorshield < migration.sql")
