import os
import asyncio
import logging
import json
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Request, HTTPException
from redis.asyncio import Redis

router = APIRouter()
logger = logging.getLogger(__name__)

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379")

@router.websocket("/api/v1/admin/ws")
async def admin_websocket(websocket: WebSocket):
    """
    Connects the Proctor's browser directly to the Redis Pub/Sub stream.
    """
    await websocket.accept()
    logger.info("Admin Dashboard Connected.")
    
    redis_client = Redis.from_url(REDIS_URL)
    pubsub = redis_client.pubsub()
    await pubsub.subscribe("admin_live_alerts")
    
    try:
        while True:
            # Check for new messages every 100ms
            message = await pubsub.get_message(ignore_subscribe_messages=True, timeout=0.1)
            if message and message['type'] == 'message':
                # Forward the JSON alert directly to the React/HTML frontend
                payload = message['data'].decode('utf-8')
                await websocket.send_text(payload)
            
            await asyncio.sleep(0.01) # Yield to the event loop

    except WebSocketDisconnect:
        logger.info("Admin Dashboard Disconnected.")
    except Exception as e:
        logger.error(f"WebSocket Error: {e}")
    finally:
        await pubsub.unsubscribe("admin_live_alerts")
        await pubsub.close()
        await redis_client.close()



@router.post("/api/v1/admin/emit-flag")
async def emit_flag(request: Request):
    """Helper test endpoint: publish a submission_flagged event to Redis.

    Accepts JSON body with fields: submission_id, student_id, ai_score, violation_score, flagged
    """
    redis_client = Redis.from_url(os.getenv('REDIS_URL', 'redis://localhost:6379'))
    try:
        body = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="invalid json")

    payload = {
        "type": "submission_flagged",
        "submission_id": body.get('submission_id', 'demo-sub'),
        "student_id": body.get('student_id', 'demo-stu'),
        "ai_score": float(body.get('ai_score', 0.0)),
        "violation_score": float(body.get('violation_score', 0.0)),
        "flagged": bool(body.get('flagged', True)),
    }
    await redis_client.publish('admin_live_alerts', json.dumps(payload))
    await redis_client.close()
    return {"ok": True, "payload": payload}