import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import JSONResponse

from app.auth import current_user
from app.config import (
    DAILY_ATTEMPT_LIMIT,
    DAILY_LESSON_LIMIT,
    DAILY_VOICE_LIMIT,
    GLOBAL_DAILY_LESSON_LIMIT,
    LESSON_PAGE_LIMIT,
    THUMBNAIL_BUCKET,
    TOPIC_CHECK_LIMIT,
    VIDEO_BUCKET,
    VIDEO_URL_TTL_SECONDS,
)
from app.db import (
    count_last_24h,
    db,
    lesson_scenes,
    log_use,
    now_iso,
    owned_lesson,
    recent_lessons,
    thumbnail_path,
    unlog_use,
)
from app.schemas import Language, LessonCreate, LessonUpdate, VoiceCreate
from app.services import dub, llm, pipeline

router = APIRouter(prefix="/lessons")
log = logging.getLogger(__name__)

LESSON_FIELDS = ("id", "topic", "title", "audience", "status", "step", "error", "created_at")
SCENE_FIELDS = (
    "position", "title", "narration", "video_path", "duration_seconds", "word_starts_ms",
    "mcq_question", "mcq_choices", "mcq_correct_index", "fr_question", "fr_answer",
)
VOICE_FIELDS = ("position", "language", "status", "narration", "word_starts_ms", "video_path")


# `unsaved` is 1 before the new lesson is saved, so the counts include it either way.
def _limit_error(user_id: str, unsaved: int = 0) -> str | None:
    used, tries = recent_lessons(user_id)
    if len(used) + unsaved > DAILY_LESSON_LIMIT:
        return f"You can create {DAILY_LESSON_LIMIT} lessons every 24 hours. Please try again later."
    if len(tries) + unsaved > DAILY_ATTEMPT_LIMIT:
        return "Too many lessons failed in the last 24 hours. Please try again later."
    if count_last_24h("lessons") + unsaved > GLOBAL_DAILY_LESSON_LIMIT:
        return "Lerno is at capacity right now. Please try again later."
    return None


def _video_urls(paths: list[str]) -> dict[str, str | None]:
    if not paths:
        return {}
    signed = db.storage.from_(VIDEO_BUCKET).create_signed_urls(paths, VIDEO_URL_TTL_SECONDS)
    return {item["path"]: item["signedURL"] for item in signed}


# Built, not fetched: a scene's thumbnail sits at a fixed public path.
def _thumbnail_url(lesson_id: str, position: int) -> str:
    return db.storage.from_(THUMBNAIL_BUCKET).get_public_url(thumbnail_path(lesson_id, position))


@router.post("", status_code=201)
def create_lesson(body: LessonCreate, request: Request, user_id: str = Depends(current_user)):
    # Checked first, so a student over the limit hears it at once, without waiting for the topic check.
    if error := _limit_error(user_id, unsaved=1):
        raise HTTPException(429, error)
    log_id = log_use(
        "topic_checks",
        user_id,
        TOPIC_CHECK_LIMIT,
        f"You can try {TOPIC_CHECK_LIMIT} topics every 24 hours. Please try again later.",
    )
    # Before the insert, so a topic turned away is never saved. With no answer nothing is made, so the filter can't be
    # skipped by an AI slowdown.
    try:
        check = llm.check_topic(body.topic)
    except Exception:
        log.exception("Topic check failed")
        unlog_use("topic_checks", log_id)
        raise HTTPException(503, "We couldn't check this topic. Please try again.")
    if not check.is_maths:
        # Kept in the log, so wrong refusals can be found and the rule improved.
        log.warning("Not a maths topic: %r, suggested %r", body.topic, check.suggestion)
        return JSONResponse(
            {"detail": "Lerno makes maths lessons only.", "suggestion": check.suggestion}, status_code=422
        )
    fields = body.model_dump(exclude={"language"})
    lesson = None
    try:
        lesson = db.table("lessons").insert({"user_id": user_id, **fields}).execute().data[0]
        # Counting after the insert stops parallel requests from slipping past the limits.
        if error := _limit_error(user_id):
            raise HTTPException(429, error)
        # The language the user last picked: its voice is made once the lesson is ready, so they don't wait for it.
        request.app.state.start_generation(lesson["id"], body.language)
    except Exception:
        # No lesson was made, so the topic try is given back too.
        if lesson:
            db.table("lessons").delete().eq("id", lesson["id"]).execute()
        unlog_use("topic_checks", log_id)
        raise
    # The whole lesson, so its page can show the loader at once instead of asking for it first.
    return {field: lesson[field] for field in LESSON_FIELDS}


# The page after lesson `before`, not a page number, so a new lesson at the top never repeats one on the next page.
@router.get("")
def list_lessons(
    before: UUID | None = None,
    limit: int = Query(LESSON_PAGE_LIMIT, ge=1, le=LESSON_PAGE_LIMIT),
    user_id: str = Depends(current_user),
):
    query = db.table("lessons").select(*LESSON_FIELDS).eq("user_id", user_id).is_("deleted_at", "null")
    if before:
        # The id breaks ties, so two lessons made in the same instant are never skipped.
        at = owned_lesson(before, user_id, ("created_at",))["created_at"]
        query = query.or_(f'created_at.lt."{at}",and(created_at.eq."{at}",id.lt.{before})')
    return query.order("created_at", desc=True).order("id", desc=True).limit(limit).execute().data


@router.get("/{lesson_id}")
def read_lesson(lesson_id: UUID, user_id: str = Depends(current_user)):
    lesson = owned_lesson(lesson_id, user_id, LESSON_FIELDS)
    scenes = lesson_scenes(lesson["id"], SCENE_FIELDS)
    voices = db.table("scene_voices").select(*VOICE_FIELDS).eq("lesson_id", lesson["id"]).execute().data
    urls = _video_urls([row["video_path"] for row in [*scenes, *voices] if row["video_path"]])
    by_scene: dict[int, dict] = {}
    for voice in voices:
        position, language, path = voice.pop("position"), voice.pop("language"), voice.pop("video_path")
        by_scene.setdefault(position, {})[language] = voice | {"video_url": urls.get(path)}
    for scene in scenes:
        path = scene.pop("video_path")
        scene["video_url"] = urls.get(path)
        scene["thumbnail_url"] = _thumbnail_url(lesson["id"], scene["position"]) if path else None
        scene["voices"] = by_scene.get(scene["position"], {})
    return lesson | {"scenes": scenes}


# The job making a lesson still writes to it, so a change waits until it ends.
def _change_lesson(lesson_id: UUID, user_id: str, fields: dict) -> dict:
    lesson = owned_lesson(lesson_id, user_id, ("id", "status"))
    if lesson["status"] in pipeline.ACTIVE:
        raise HTTPException(409, "This lesson is still being made. Please try again when it is ready.")
    return db.table("lessons").update(fields).eq("id", lesson["id"]).select(*LESSON_FIELDS).execute().data[0]


@router.patch("/{lesson_id}")
def update_lesson(lesson_id: UUID, body: LessonUpdate, user_id: str = Depends(current_user)):
    return _change_lesson(lesson_id, user_id, body.model_dump())


# Only hidden here: a row removed at once would give its daily try back. The clean-up removes it a day later.
@router.delete("/{lesson_id}", status_code=204)
def delete_lesson(lesson_id: UUID, user_id: str = Depends(current_user)):
    _change_lesson(lesson_id, user_id, {"deleted_at": now_iso()})


# What the page asks while a voice is being made: only this language, so the lesson's own video links stay as they are.
@router.get("/{lesson_id}/voices/{language}")
def read_voices(lesson_id: UUID, language: Language, user_id: str = Depends(current_user)):
    lesson_id = owned_lesson(lesson_id, user_id, ("id",))["id"]
    voices = dub.voice_rows(db.table("scene_voices").select(*VOICE_FIELDS), lesson_id, language).execute().data
    urls = _video_urls([voice["video_path"] for voice in voices if voice["video_path"]])
    for voice in voices:
        voice["video_url"] = urls.get(voice.pop("video_path"))
    return voices


@router.post("/{lesson_id}/voices", status_code=201)
def create_voice(lesson_id: UUID, body: VoiceCreate, request: Request, user_id: str = Depends(current_user)):
    lesson_id, language = owned_lesson(lesson_id, user_id, ("id",))["id"], body.language
    try:
        dub.request_voice(lesson_id, user_id, language, request.app.state.start_dub)
    except dub.NothingToVoice:
        raise HTTPException(409, "This lesson has no voice to translate.") from None
    except dub.VoiceLimitReached:
        raise HTTPException(
            429, f"You can add {DAILY_VOICE_LIMIT} languages every 24 hours. Please try again later."
        ) from None
    return {"language": language}
