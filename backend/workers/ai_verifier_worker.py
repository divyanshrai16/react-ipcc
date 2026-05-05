import asyncio
import os
import json
import logging
from datetime import datetime
import asyncpg
from redis.asyncio import Redis

from ..services.ai_verifier import AIVerifier

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("ai_verifier_worker")

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379")
DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://localhost/erp")

WORKER_NAME = f"ai_verifier_{os.getpid()}"
STREAM = "ai_verify"


async def process_job(pool, redis_client, job_id, data):
    try:
        submission_id = data.get(b'submission_id').decode('utf-8')
        student_id = data.get(b'student_id').decode('utf-8')
        text = data.get(b'text').decode('utf-8') if data.get(b'text') else ''

        verifier = AIVerifier()
        ai_score, ai_details = await verifier.score_text(text)

        # read risk_score
        async with pool.acquire() as conn:
            risk_row = await conn.fetchrow(
                "SELECT risk_score FROM exam_sessions WHERE student_id = $1 ORDER BY started_at DESC LIMIT 1",
                student_id
            )
            risk_score = float(risk_row['risk_score']) if (risk_row and risk_row.get('risk_score') is not None) else 0.0
            violation_score = round(min(max(risk_score / 100.0, 0.0), 1.0), 3)

            flagged = (ai_score > 0.7) or (violation_score >= 0.3)

            await conn.execute(
                """
                UPDATE erp_submissions
                SET ai_score = $1, violation_score = $2, flagged = $3, ai_details = $4, updated_at = now()
                WHERE id = $5
                """,
                ai_score, violation_score, flagged, json.dumps(ai_details), submission_id
            )

        # publish admin alert
        payload = json.dumps({
            "type": "submission_flagged",
            "submission_id": submission_id,
            "student_id": student_id,
            "ai_score": ai_score,
            "violation_score": violation_score,
            "flagged": flagged,
        })
        await redis_client.publish("admin_live_alerts", payload)
        logger.info(f"Processed job {job_id} -> sub={submission_id} ai={ai_score:.3f} flagged={flagged}")

    except Exception as e:
        logger.exception(f"Failed processing job {job_id}: {e}")


async def main():
    redis_client = Redis.from_url(REDIS_URL)
    pool = await asyncpg.create_pool(DATABASE_URL, min_size=2, max_size=8)
    logger.info("AI verifier worker started")

    last_id = "0-0"
    while True:
        try:
            # Block for up to 1s for new messages
            resp = await redis_client.xread({STREAM: last_id}, count=10, block=1000)
            if not resp:
                await asyncio.sleep(0.1)
                continue

            for stream_name, messages in resp:
                for msg_id, fields in messages:
                    # fields is dict of bytes
                    await process_job(pool, redis_client, msg_id, fields)
                    last_id = msg_id

        except Exception as e:
            logger.exception(f"Worker loop error: {e}")
            await asyncio.sleep(1)


if __name__ == '__main__':
    asyncio.run(main())
