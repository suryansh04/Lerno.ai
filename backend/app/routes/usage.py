from datetime import datetime, timedelta

from fastapi import APIRouter, Depends

from app.auth import current_user
from app.config import DAILY_ATTEMPT_LIMIT, DAILY_LESSON_LIMIT
from app.db import recent_lessons

router = APIRouter(prefix="/usage")


@router.get("")
def read_usage(user_id: str = Depends(current_user)):
    used, tries = recent_lessons(user_id)
    # Each full limit opens when its oldest lesson is 24 hours old.
    limits = ((used, DAILY_LESSON_LIMIT), (tries, DAILY_ATTEMPT_LIMIT))
    full = [times[0] for times, limit in limits if len(times) >= limit]
    return {
        "used": len(used),
        "limit": DAILY_LESSON_LIMIT,
        "tries": len(tries),
        "try_limit": DAILY_ATTEMPT_LIMIT,
        # Sent by the server, as the site's list has no deleted lessons, and those count too.
        "next_at": datetime.fromisoformat(max(full)) + timedelta(hours=24) if full else None,
    }
