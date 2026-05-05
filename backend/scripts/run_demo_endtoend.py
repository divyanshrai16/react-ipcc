import asyncio, httpx, asyncpg, os, json, time
from datetime import datetime, timedelta

BASE='http://127.0.0.1:8000'

async def main():
    async with httpx.AsyncClient() as client:
        # Teacher login
        r = await client.post(f'{BASE}/api/v1/login', json={'username':'teacher','password':'password'})
        r.raise_for_status()
        teacher = r.json()
        ttoken = teacher['token']
        print('teacher token obtained')

        # Create exam
        exam_body = {
            'title':'Demo AutoVerify Exam',
            'description':'Demo',
            'course_name':'General',
            'duration_mins':30,
            'total_marks':100,
        }
        r = await client.post(f'{BASE}/api/v1/teacher/exams', json=exam_body, headers={'Authorization':f'Bearer {ttoken}'})
        r.raise_for_status()
        exam = r.json().get('exam')
        exam_id = exam.get('exam_id')
        print('exam created', exam_id)

        # Update exam times in DB to allow start now
        DB_URL = os.getenv('DATABASE_URL','postgresql://admin:supersecretpassword@localhost:5436/proctorshield')
        conn = await asyncpg.connect(DB_URL)
        now = datetime.utcnow()
        start = now - timedelta(minutes=1)
        end = now + timedelta(minutes=60)
        await conn.execute("UPDATE erp_exams SET start_time=$1, end_time=$2, is_published=TRUE WHERE id = $3", start, end, exam_id)
        await conn.close()
        print('exam times adjusted in DB')

        # Student login
        r = await client.post(f'{BASE}/api/v1/login', json={'username':'student','password':'password'})
        r.raise_for_status()
        student = r.json()
        stoken = student['token']
        student_id = student['student_id']
        print('student token obtained', student_id)

        # Start exam
        r = await client.post(f'{BASE}/api/v1/student/start-exam', json={'exam_id': exam_id}, headers={'Authorization':f'Bearer {stoken}'})
        r.raise_for_status()
        submission_id = r.json().get('submission_id')
        print('submission created', submission_id)

        # Submit answers (simple short answer)
        payload = {
            'exam_id': exam_id,
            'answers': {
                # fake question id placeholder - worker uses text only
                '00000000-0000-0000-0000-000000000000': {'text': 'This is a human written answer sample.'}
            }
        }
        r = await client.post(f'{BASE}/api/v1/student/submit', json=payload, headers={'Authorization':f'Bearer {stoken}'})
        r.raise_for_status()
        print('submitted answers; enqueued AI job (if worker running)')

        # Poll DB for ai_score update
        DB_URL = os.getenv('DATABASE_URL','postgresql://admin:supersecretpassword@localhost:5436/proctorshield')
        for i in range(60):
            conn = await asyncpg.connect(DB_URL)
            row = await conn.fetchrow('SELECT ai_score, violation_score, flagged FROM erp_submissions WHERE id = $1', submission_id)
            await conn.close()
            if row and row['ai_score'] is not None:
                print('Processed:', dict(row))
                return
            print('Waiting for worker...')
            time.sleep(1)
        print('Timed out waiting for AI worker')

if __name__ == '__main__':
    asyncio.run(main())
