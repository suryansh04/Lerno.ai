from datetime import datetime, timedelta, timezone
from uuid import UUID

import httpx
from fastapi import HTTPException
from supabase import Client, create_client
from supabase.lib.client_options import SyncClientOptions

from app.config import SUPABASE_SERVICE_KEY, SUPABASE_URL

# The default HTTP/2 connection drops under parallel requests; HTTP/1.1 pools safely.
db: Client = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY, SyncClientOptions(httpx_client=httpx.Client(timeout=30)))


def owned_lesson(lesson_id: UUID, user_id: str, fields: tuple[str, ...] = ("*",)) -> dict:
    query = db.table("lessons").select(*fields).eq("id", str(lesson_id)).eq("user_id", user_id)
    rows = query.is_("deleted_at", "null").execute().data
    if not rows:
        raise HTTPException(404, "Lesson not found")
    return rows[0]


def lesson_scenes(lesson_id: str, fields: tuple[str, ...]) -> list[dict]:
    return db.table("scenes").select(*fields).eq("lesson_id", lesson_id).order("position").execute().data


# No user id in the path: thumbnails are public, and the lesson id alone can't be guessed.
def thumbnail_path(lesson_id: str, position: int) -> str:
    return f"{lesson_id}/scene_{position}.webp"


def now_iso(ago: timedelta = timedelta()) -> str:
    return (datetime.now(timezone.utc) - ago).isoformat()


def window_start() -> str:
    return now_iso(timedelta(hours=24))


def count_last_24h(table: str, user_id: str | None = None) -> int:
    query = db.table(table).select("id", count="exact", head=True).gte("created_at", window_start())
    return (query.eq("user_id", user_id) if user_id else query).execute().count


def log_use(table: str, user_id: str, limit: int, message: str) -> str:
    # Logging before counting stops parallel requests from slipping past the limit.
    log_id = db.table(table).insert({"user_id": user_id}).execute().data[0]["id"]
    # A use turned away, or a count that failed, gives the try back.
    try:
        if count_last_24h(table, user_id) > limit:
            raise HTTPException(429, message)
    except Exception:
        unlog_use(table, log_id)
        raise
    return log_id


def unlog_use(table: str, log_id: str) -> None:
    db.table(table).delete().eq("id", log_id).execute()


# When the user's lessons of the last 24 hours were made, oldest first: the ones that count, then all tries.
def recent_lessons(user_id: str) -> tuple[list[str], list[str]]:
    query = db.table("lessons").select("status, created_at").eq("user_id", user_id).gte("created_at", window_start())
    rows = query.order("created_at").execute().data
    # Failed lessons are free: they don't count against the user's daily limit.
    return [row["created_at"] for row in rows if row["status"] != "failed"], [row["created_at"] for row in rows]
