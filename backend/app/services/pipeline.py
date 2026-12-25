import logging
from collections.abc import Callable
from concurrent.futures import Future, ThreadPoolExecutor
from datetime import timedelta
from functools import partial

from app.config import (
    SCENES_PER_LESSON,
    STALE_AFTER_MINUTES,
    THUMBNAIL_BUCKET,
    THUMBNAIL_CACHE_SECONDS,
    VIDEO_BUCKET,
)
from app.db import db, now_iso, thumbnail_path, window_start
from app.schemas import ScenePlan
from app.services import dub, llm, renderer, voice
from app.services.voice import Voice

MAX_FIXES = 2
ACTIVE = ["queued", "generating"]
log = logging.getLogger(__name__)


def _update(lesson_id: str, **fields) -> None:
    # Once a lesson is ready or failed, a late job must not change it back.
    db.table("lessons").update(fields).eq("id", lesson_id).in_("status", ACTIVE).execute()


def _show_progress(lesson_id: str, **fields) -> None:
    # Losing a progress update is not worth losing the lesson over.
    try:
        _update(lesson_id, **fields)
    except Exception:
        log.exception("Saving the progress of lesson %s failed", lesson_id)


def _finish(lesson_id: str, **fields) -> None:
    _update(lesson_id, finished_at=now_iso(), **fields)


def _upload_thumbnail(lesson_id: str, position: int, thumbnail: bytes) -> None:
    options = {"content-type": "image/webp", "cache-control": str(THUMBNAIL_CACHE_SECONDS), "upsert": "true"}
    # A missing thumbnail is not worth losing a good scene over.
    try:
        db.storage.from_(THUMBNAIL_BUCKET).upload(thumbnail_path(lesson_id, position), thumbnail, options)
    except Exception:
        log.exception("Thumbnail upload for scene %s of lesson %s failed", position, lesson_id)


def _upload(lesson: dict, position: int, rendered: renderer.Rendered) -> str:
    path = f"{lesson['user_id']}/{lesson['id']}/scene_{position}.mp4"
    with ThreadPoolExecutor(max_workers=1) as pool:
        if rendered.thumbnail:
            pool.submit(_upload_thumbnail, lesson["id"], position, rendered.thumbnail)
        db.storage.from_(VIDEO_BUCKET).upload(path, rendered.video, {"content-type": "video/mp4", "upsert": "true"})
    return path


def _animate(
    lesson: dict, position: int, scene: ScenePlan, speaking: Future[Voice | None], on_code: Callable[[], object]
) -> tuple[dict, str]:
    # The code only needs estimated sentence lengths, so Murf speaks while it is written.
    sentences = voice.estimate(scene.narration)
    code = error = ""
    for attempt in range(MAX_FIXES + 1):
        with renderer.starting_sandbox() as starting:
            code = llm.fix_manim(code, error, sentences) if attempt else llm.write_manim(scene, sentences)
            spoken = speaking.result()
            sentences = spoken.sentences if spoken else sentences
            on_code()
            rendered, error = renderer.render(starting.result(), code, spoken, allow_overlap=attempt == MAX_FIXES)
        if rendered:
            return {
                "video_path": _upload(lesson, position, rendered),
                "duration_seconds": rendered.duration,
                "word_starts_ms": rendered.word_starts_ms,
            }, code
        log.warning("Scene %s render failed (attempt %s): %s", position, attempt + 1, error[-500:])
    return {}, code


def _scene_row(lesson: dict, on_code: Callable[[], object], position: int, scene: ScenePlan) -> dict:
    code, video = None, {}
    # One scene crashing must not take down the other two.
    try:
        with ThreadPoolExecutor(max_workers=1) as pool:
            speaking = pool.submit(voice.narrate, scene.narration)
            video, code = _animate(lesson, position, scene, speaking, on_code)
    except Exception:
        log.exception("Scene %s of lesson %s crashed", position, lesson["id"])
    return {
        "lesson_id": lesson["id"],
        "position": position,
        "manim_code": code,
        "video_path": None,
        "duration_seconds": None,
        "word_starts_ms": None,
        **video,
        **scene.model_dump(exclude={"animation_description"}),
    }


def _voice(lesson: dict, language: str, start_dub: Callable[[str, str], object]) -> None:
    # A voice that can't start must not fail the lesson: it stays in English.
    try:
        dub.request_voice(lesson["id"], lesson["user_id"], language, start_dub)
    except (dub.NothingToVoice, dub.VoiceLimitReached):
        log.info("No %s voice for lesson %s: nothing to voice or the limit is reached", language, lesson["id"])
    except Exception:
        log.exception("The %s voice for lesson %s did not start", language, lesson["id"])


def run(lesson_id: str, language: str | None = None, start_dub: Callable[[str, str], object] | None = None) -> None:
    lesson = db.table("lessons").select("*").eq("id", lesson_id).single().execute().data
    # Already expired before the job started, so the work would be thrown away.
    if lesson["status"] not in ACTIVE:
        return
    try:
        # Each save takes most of a second, so progress is saved in the background; one worker keeps the steps in order.
        with ThreadPoolExecutor(max_workers=1) as saver, ThreadPoolExecutor() as pool:
            progress = partial(saver.submit, _show_progress, lesson_id)
            progress(status="generating", step=1)
            plan = llm.plan_lesson(lesson["topic"], lesson["audience"])
            scenes = plan.scenes[:SCENES_PER_LESSON]
            # Empty, not blank, so the app falls back to the topic.
            progress(step=2, title=plan.title.strip() or None)
            make = partial(_scene_row, lesson, partial(progress, step=3))
            rows = list(pool.map(make, range(1, len(scenes) + 1), scenes))
        # An empty plan can't be inserted; it ends below as "couldn't animate".
        if rows:
            db.table("scenes").insert(rows).execute()
        if any(row["video_path"] for row in rows):
            # Before "ready", so the page that opens on it already knows the voice is coming.
            if language and start_dub:
                _voice(lesson, language, start_dub)
            _finish(lesson_id, status="ready")
        else:
            _finish(lesson_id, status="failed", error="We couldn't animate this topic. Try again, or change the question.")
    except Exception:
        log.exception("Lesson %s failed", lesson_id)
        _finish(lesson_id, status="failed", error="Something went wrong while creating this lesson. Please try again.")


def expire_stale_lessons() -> None:
    (
        db.table("lessons")
        .update({"status": "failed", "error": "This lesson took too long. Please try again.", "finished_at": now_iso()})
        .in_("status", ACTIVE)
        .lt("created_at", now_iso(timedelta(minutes=STALE_AFTER_MINUTES)))
        .execute()
    )


def delete_old_logs() -> None:
    # The limit logs only matter for 24 hours.
    for table in ("tutor_messages", "topic_checks"):
        db.table(table).delete().lt("created_at", window_start()).execute()


def _remove_folder(bucket: str, folder: str) -> None:
    files = db.storage.from_(bucket).list(folder)
    if files:
        db.storage.from_(bucket).remove([f"{folder}/{file['name']}" for file in files])


# Files first: the row goes only when they are gone, so a failure is tried again. It takes the notes, scenes and voices
# with it.
def _remove_lesson(lesson: dict) -> None:
    _remove_folder(VIDEO_BUCKET, f"{lesson['user_id']}/{lesson['id']}")
    _remove_folder(THUMBNAIL_BUCKET, lesson["id"])
    db.table("lessons").delete().eq("id", lesson["id"]).execute()


def remove_deleted_lessons() -> None:
    lessons = db.table("lessons").select("id, user_id").lt("deleted_at", window_start()).execute().data
    for lesson in lessons:
        try:
            _remove_lesson(lesson)
        except Exception:
            log.exception("Removing deleted lesson %s failed", lesson["id"])


def remove_deleted_accounts() -> None:
    accounts = db.table("account_deletions").select("user_id").lt("created_at", window_start()).execute().data
    for user_id in (account["user_id"] for account in accounts):
        try:
            # One query returns at most 1,000 lessons, so it asks until none are left.
            while lessons := db.table("lessons").select("id, user_id").eq("user_id", user_id).execute().data:
                for lesson in lessons:
                    _remove_lesson(lesson)
            # Last: it takes every other row of this person with it, the deletion's own row too.
            db.auth.admin.delete_user(user_id)
        except Exception:
            log.exception("Removing deleted account %s failed", user_id)


def clean_up() -> None:
    expire_stale_lessons()
    dub.expire_stale_voices()
    delete_old_logs()
    remove_deleted_lessons()
    remove_deleted_accounts()
