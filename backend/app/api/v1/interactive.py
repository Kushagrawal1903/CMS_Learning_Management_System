from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import selectinload
from typing import Dict, List

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_role
from app.models.user import User
from app.models.lecture import Lecture
from app.models.section import CourseSection
from app.models.enrollment import Enrollment, LectureProgress
from app.models.interactive import (
    LectureInteraction,
    LectureStudentResponse,
    LectureTranscript,
    LectureTranscriptChunk,
    LectureAiDoubt,
    LectureFaq
)
from app.schemas.interactive import (
    InteractionCreateRequest,
    InteractionUpdateRequest,
    StudentResponseSubmitRequest,
    LectureSettingsUpdateRequest,
    AiConvertRequest,
    AiDoubtRequest,
    FaqCreateRequest,
    FaqGenerateRequest,
    ProgressSyncRequest
)
from app.services.ai_gateway import ai_gateway
from app.services.tts_service import synthesize_tutor_speech
from app.services.sampling_engine import filter_and_sample_student_interactions
from app.services.progress_service import (
    check_required_checkpoints_met,
    recalculate_enrollment_progress,
)

router = APIRouter(prefix="/interactive", tags=["Interactive Learning Engine"])


async def _get_owned_lecture(
    db: AsyncSession, lecture_id: int, current_user: User
) -> Lecture:
    """Fetches a lecture and verifies the caller is an ADMIN or the course's instructor."""
    res = await db.execute(
        select(Lecture)
        .where(Lecture.id == lecture_id)
        .options(selectinload(Lecture.section).selectinload(CourseSection.course))
    )
    lecture = res.scalars().first()
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")

    course = lecture.section.course if lecture.section else None
    if current_user.role != "ADMIN" and (not course or course.instructor_id != current_user.id):
        raise HTTPException(status_code=403, detail="Not authorized to modify this lecture")
    return lecture

# ----------------------------------------------------
# 1. LECTURE DETAIL & SETTINGS
# ----------------------------------------------------
@router.get("/lectures/{lecture_id}")
async def get_interactive_lecture(
    lecture_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    # Fetch lecture with section and course
    q = (
        select(Lecture)
        .where(Lecture.id == lecture_id)
        .options(
            selectinload(Lecture.section).selectinload(CourseSection.course),
            selectinload(Lecture.interactions),
            selectinload(Lecture.faqs)
        )
    )
    res = await db.execute(q)
    lecture = res.scalars().first()
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")

    course = lecture.section.course if lecture.section else None
    is_instructor = current_user.role in ("INSTRUCTOR", "ADMIN")

    # Fetch student responses if not instructor
    responses_map = {}
    progress_info = None
    if not is_instructor and course:
        resp_q = select(LectureStudentResponse).where(
            LectureStudentResponse.lecture_id == lecture_id,
            LectureStudentResponse.user_id == current_user.id
        )
        resp_res = await db.execute(resp_q)
        for r in resp_res.scalars().all():
            responses_map[r.interaction_id] = {
                "response": r.response_json,
                "is_correct": r.is_correct,
                "score": r.score,
                "time_spent_seconds": r.time_spent_seconds
            }

        # Fetch progress (exclude REVOKED enrollments)
        enrollment_q = select(Enrollment).where(
            Enrollment.user_id == current_user.id,
            Enrollment.course_id == course.id,
            Enrollment.status.in_(["ACTIVE", "COMPLETED"])
        )
        enr_res = await db.execute(enrollment_q)
        enr = enr_res.scalars().first()
        if enr:
            prog_q = select(LectureProgress).where(
                LectureProgress.enrollment_id == enr.id,
                LectureProgress.lecture_id == lecture_id
            )
            prog_res = await db.execute(prog_q)
            progress_info = prog_res.scalars().first()

    # Prepare interactions
    raw_interactions = []
    for item in lecture.interactions:
        cfg = dict(item.config_json) if item.config_json else {}
        item_dict = {
            "id": item.id,
            "lecture_id": item.lecture_id,
            "type": item.type,
            "timestamp_ms": item.timestamp_ms,
            "end_timestamp_ms": item.end_timestamp_ms,
            "checkpoint_slot": item.checkpoint_slot,
            "pause_on_trigger": item.pause_on_trigger,
            "is_required": item.is_required,
            "title": item.title,
            "config_json": cfg,
            "order_index": item.order_index,
            "status": item.status,
            "student_response": responses_map.get(item.id)
        }
        raw_interactions.append(item_dict)

    # For student view, filter out inactive items and apply stratified sampling when randomize_pool is enabled
    final_interactions = raw_interactions
    if not is_instructor:
        final_interactions = filter_and_sample_student_interactions(
            interactions=raw_interactions,
            randomize_pool=bool(lecture.randomize_pool),
            questions_per_student=lecture.questions_per_student or 5,
            user_id=current_user.id,
            lecture_id=lecture_id,
        )

    # Format video URL and source
    video_url = ""
    if lecture.video_source_type == "YOUTUBE" and lecture.youtube_video_id:
        video_url = f"https://www.youtube.com/watch?v={lecture.youtube_video_id}"
    elif lecture.hls_playlist_url:
        video_url = lecture.hls_playlist_url

    attendance_marked = bool(
        progress_info
        and lecture.enable_attendance
        and lecture.attendance_threshold_seconds
        and progress_info.watch_time_seconds >= lecture.attendance_threshold_seconds
    )

    lesson_data = {
        "id": lecture.id,
        "title": lecture.title,
        "content_type": lecture.content_type,
        "video_source_type": lecture.video_source_type,
        "video_url": video_url,
        "youtube_video_id": lecture.youtube_video_id,
        "hls_playlist_url": lecture.hls_playlist_url,
        "duration_seconds": lecture.video_duration_seconds,
        "thumbnail_url": lecture.video_thumbnail_url,
        "course_id": course.id if course else None,
        "course_title": course.title if course else "Course",
        "course_slug": course.slug if course else "",
        "section_title": lecture.section.title if lecture.section else "",
        "show_checkpoints_to_students": lecture.show_checkpoints_to_students,
        "randomize_pool": lecture.randomize_pool,
        "questions_per_student": lecture.questions_per_student,
        "allow_ai_doubt": lecture.allow_ai_doubt,
        "allow_comments": lecture.allow_comments,
        "enable_attendance": lecture.enable_attendance,
        "attendance_threshold_seconds": lecture.attendance_threshold_seconds,
        "my_completion_percentage": float(progress_info.completion_percentage) if progress_info else 0.0,
        "my_last_watched_ms": progress_info.last_watched_ms if progress_info else 0,
        "my_max_watched_ms": progress_info.max_watched_ms if progress_info else 0,
        "my_watch_time_seconds": progress_info.watch_time_seconds if progress_info else 0,
        "my_attendance_marked": attendance_marked,
        "my_is_completed": progress_info.is_completed if progress_info else False,
        "student_progress": {
            "last_watched_ms": progress_info.last_watched_ms,
            "max_watched_ms": progress_info.max_watched_ms,
            "watch_time_seconds": progress_info.watch_time_seconds,
            "completion_percentage": float(progress_info.completion_percentage),
            "is_completed": progress_info.is_completed,
            "attendance_marked": attendance_marked,
        } if progress_info else None,
    }

    faqs_data = [
        {"id": f.id, "question": f.question, "answer": f.answer, "category": f.category}
        for f in lecture.faqs
    ]

    return {
        "status": "success",
        "data": {
            "lesson": lesson_data,
            "interactions": final_interactions,
            "all_interactions_count": len(raw_interactions),
            "faqs": faqs_data
        }
    }


@router.put("/lectures/{lecture_id}/settings")
async def update_lecture_settings(
    lecture_id: int,
    payload: LectureSettingsUpdateRequest,
    current_user: User = Depends(require_role("INSTRUCTOR", "ADMIN")),
    db: AsyncSession = Depends(get_db)
):
    lecture = await _get_owned_lecture(db, lecture_id, current_user)

    if payload.show_checkpoints_to_students is not None:
        lecture.show_checkpoints_to_students = payload.show_checkpoints_to_students
    if payload.randomize_pool is not None:
        lecture.randomize_pool = payload.randomize_pool
    if payload.questions_per_student is not None:
        lecture.questions_per_student = payload.questions_per_student
    if payload.allow_ai_doubt is not None:
        lecture.allow_ai_doubt = payload.allow_ai_doubt
    if payload.allow_comments is not None:
        lecture.allow_comments = payload.allow_comments
    if payload.enable_attendance is not None:
        lecture.enable_attendance = payload.enable_attendance
    if payload.attendance_threshold_seconds is not None:
        lecture.attendance_threshold_seconds = payload.attendance_threshold_seconds

    await db.commit()
    return {"message": "Lecture settings updated successfully"}


# ----------------------------------------------------
# 2. INTERACTIONS CRUD & SUBMISSIONS
# ----------------------------------------------------
@router.post("/interactions")
async def create_interaction(
    payload: InteractionCreateRequest,
    current_user: User = Depends(require_role("INSTRUCTOR", "ADMIN")),
    db: AsyncSession = Depends(get_db)
):
    await _get_owned_lecture(db, payload.lecture_id, current_user)

    interaction = LectureInteraction(
        lecture_id=payload.lecture_id,
        type=payload.type,
        timestamp_ms=payload.timestamp_ms,
        end_timestamp_ms=payload.end_timestamp_ms,
        checkpoint_slot=payload.checkpoint_slot,
        pause_on_trigger=payload.pause_on_trigger,
        is_required=payload.is_required,
        title=payload.title,
        config_json=payload.config_json,
        status="active"
    )
    db.add(interaction)
    await db.commit()
    await db.refresh(interaction)
    return {
        "status": "success",
        "message": "Interaction created successfully",
        "data": {
            "id": interaction.id,
            "lecture_id": interaction.lecture_id,
            "type": interaction.type,
            "timestamp_ms": interaction.timestamp_ms,
            "checkpoint_slot": interaction.checkpoint_slot,
            "title": interaction.title,
            "config_json": interaction.config_json
        }
    }


@router.put("/interactions/{interaction_id}")
async def update_interaction(
    interaction_id: int,
    payload: InteractionUpdateRequest,
    current_user: User = Depends(require_role("INSTRUCTOR", "ADMIN")),
    db: AsyncSession = Depends(get_db)
):
    res = await db.execute(select(LectureInteraction).where(LectureInteraction.id == interaction_id))
    interaction = res.scalars().first()
    if not interaction:
        raise HTTPException(status_code=404, detail="Interaction not found")

    await _get_owned_lecture(db, interaction.lecture_id, current_user)

    if payload.title is not None:
        interaction.title = payload.title
    if payload.timestamp_ms is not None:
        interaction.timestamp_ms = payload.timestamp_ms
    if payload.end_timestamp_ms is not None:
        interaction.end_timestamp_ms = payload.end_timestamp_ms
    if payload.checkpoint_slot is not None:
        interaction.checkpoint_slot = payload.checkpoint_slot
    if payload.pause_on_trigger is not None:
        interaction.pause_on_trigger = payload.pause_on_trigger
    if payload.is_required is not None:
        interaction.is_required = payload.is_required
    if payload.status is not None:
        interaction.status = payload.status
    if payload.config_json is not None:
        interaction.config_json = payload.config_json

    await db.commit()
    await db.refresh(interaction)
    return {
        "status": "success",
        "message": "Interaction updated successfully",
        "data": {
            "id": interaction.id,
            "title": interaction.title,
            "timestamp_ms": interaction.timestamp_ms,
            "config_json": interaction.config_json
        }
    }


@router.delete("/interactions/{interaction_id}")
async def delete_interaction(
    interaction_id: int,
    current_user: User = Depends(require_role("INSTRUCTOR", "ADMIN")),
    db: AsyncSession = Depends(get_db)
):
    res = await db.execute(select(LectureInteraction).where(LectureInteraction.id == interaction_id))
    interaction = res.scalars().first()
    if not interaction:
        raise HTTPException(status_code=404, detail="Interaction not found")

    await _get_owned_lecture(db, interaction.lecture_id, current_user)

    await db.delete(interaction)
    await db.commit()
    return {"status": "success", "message": "Interaction deleted successfully"}


@router.post("/interactions/submit")
async def submit_interaction_response(
    payload: StudentResponseSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    res = await db.execute(select(LectureInteraction).where(LectureInteraction.id == payload.interaction_id))
    interaction = res.scalars().first()
    if not interaction:
        raise HTTPException(status_code=404, detail="Interaction not found")

    cfg = interaction.config_json or {}
    correct_idx = cfg.get("correct_option_idx", 0)
    selected_idx = payload.response_json.get("selected_option")

    is_correct = None
    score = 0.0
    if selected_idx is not None:
        is_correct = (selected_idx == correct_idx)
        score = float(cfg.get("points", 1)) if is_correct else 0.0

    # Upsert response
    existing_q = select(LectureStudentResponse).where(
        LectureStudentResponse.interaction_id == payload.interaction_id,
        LectureStudentResponse.user_id == current_user.id
    )
    ex_res = await db.execute(existing_q)
    existing_resp = ex_res.scalars().first()

    if existing_resp:
        existing_resp.response_json = payload.response_json
        existing_resp.is_correct = is_correct
        existing_resp.score = score
        existing_resp.time_spent_seconds = payload.time_spent_seconds
    else:
        new_resp = LectureStudentResponse(
            interaction_id=payload.interaction_id,
            lecture_id=payload.lecture_id,
            user_id=current_user.id,
            response_json=payload.response_json,
            is_correct=is_correct,
            score=score,
            time_spent_seconds=payload.time_spent_seconds
        )
        db.add(new_resp)

    await db.commit()
    return {
        "status": "success",
        "message": "Response recorded successfully",
        "data": {
            "interaction_id": payload.interaction_id,
            "is_correct": is_correct,
            "score": score,
            "explanation": cfg.get("explanation", "")
        }
    }


# ----------------------------------------------------
# 3. AI CAPABILITIES (AUTO-CONVERT & DOUBTS)
# ----------------------------------------------------
@router.post("/ai/convert")
async def convert_lecture_ai(
    payload: AiConvertRequest,
    current_user: User = Depends(require_role("INSTRUCTOR", "ADMIN")),
    db: AsyncSession = Depends(get_db)
):
    lecture = await _get_owned_lecture(db, payload.lecture_id, current_user)

    if payload.video_duration_seconds and payload.video_duration_seconds > 0:
        duration = payload.video_duration_seconds
        if lecture.video_duration_seconds != duration:
            lecture.video_duration_seconds = duration
            await db.commit()
    else:
        duration = lecture.video_duration_seconds or 600
    suggested = await ai_gateway.convert_transcript_to_interactions(
        lecture_title=lecture.title,
        video_duration_seconds=duration,
        transcript_text=payload.transcript_text,
        target_quiz_count=payload.target_quiz_count,
        api_key=current_user.ai_api_key
    )

    return {
        "status": "success",
        "data": {
            "suggested_interactions": suggested
        }
    }


@router.post("/ai/doubt")
async def ask_lecture_ai_doubt(
    payload: AiDoubtRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    res = await db.execute(select(Lecture).where(Lecture.id == payload.lecture_id))
    lecture = res.scalars().first()
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")

    # Fetch relevant transcript context around current timestamp (±75 seconds)
    transcript_snippet = None
    ts_ms = payload.video_timestamp_ms or 0
    window_ms = 75000
    try:
        t_q = (
            select(LectureTranscriptChunk.content)
            .where(
                LectureTranscriptChunk.lecture_id == payload.lecture_id,
                LectureTranscriptChunk.start_ms <= ts_ms + window_ms,
                LectureTranscriptChunk.end_ms >= max(0, ts_ms - window_ms)
            )
            .order_by(LectureTranscriptChunk.start_ms.asc())
        )
        t_res = await db.execute(t_q)
        chunks = t_res.scalars().all()
        if chunks:
            transcript_snippet = " ".join(chunks).strip()
        else:
            # Fallback: check full transcript VTT if chunking is not available
            raw_res = await db.execute(select(LectureTranscript).where(LectureTranscript.lecture_id == payload.lecture_id))
            raw_t = raw_res.scalars().first()
            if raw_t and raw_t.raw_vtt_text:
                transcript_snippet = raw_t.raw_vtt_text[:2500]
    except Exception:
        transcript_snippet = None

    ai_result = await ai_gateway.ask_ai_doubt(
        lecture_title=lecture.title,
        video_timestamp_ms=payload.video_timestamp_ms,
        question=payload.question,
        transcript_context=transcript_snippet,
        api_key=current_user.ai_api_key,
        voice_mode=bool(payload.voice_mode),
        language=payload.language or "en"
    )

    if payload.voice_mode and ai_result.get("answer"):
        tts_audio = await synthesize_tutor_speech(
            ai_result["answer"],
            language=ai_result.get("language") or payload.language or "en",
        )
        if tts_audio:
            ai_result.update(tts_audio)

    # Log doubt query
    doubt_log = LectureAiDoubt(
        lecture_id=payload.lecture_id,
        user_id=current_user.id,
        video_timestamp_ms=payload.video_timestamp_ms,
        question=payload.question,
        answer=ai_result.get("answer", ""),
        provider=ai_result.get("provider", "gemini"),
        model=ai_result.get("model", "gemini-2.5-flash"),
        latency_ms=ai_result.get("latency_ms", 100)
    )
    db.add(doubt_log)
    await db.commit()

    return {
        "status": "success",
        "data": ai_result
    }


# ----------------------------------------------------
# 4. LECTURE FAQS
# ----------------------------------------------------
@router.get("/lectures/{lecture_id}/faqs")
async def get_lecture_faqs(
    lecture_id: int,
    db: AsyncSession = Depends(get_db)
):
    q = select(LectureFaq).where(LectureFaq.lecture_id == lecture_id).order_by(LectureFaq.sort_order.asc())
    res = await db.execute(q)
    faqs = res.scalars().all()
    return {
        "status": "success",
        "data": [
            {"id": f.id, "question": f.question, "answer": f.answer, "category": f.category}
            for f in faqs
        ]
    }


@router.post("/lectures/{lecture_id}/faqs")
async def add_lecture_faq(
    lecture_id: int,
    payload: FaqCreateRequest,
    current_user: User = Depends(require_role("INSTRUCTOR", "ADMIN")),
    db: AsyncSession = Depends(get_db)
):
    await _get_owned_lecture(db, lecture_id, current_user)

    faq = LectureFaq(
        lecture_id=lecture_id,
        question=payload.question,
        answer=payload.answer,
        category=payload.category or "General",
        sort_order=payload.sort_order or 1
    )
    db.add(faq)
    await db.commit()
    await db.refresh(faq)
    return {"status": "success", "message": "FAQ added", "data": {"id": faq.id}}


@router.delete("/lectures/{lecture_id}/faqs/{faq_id}")
async def delete_lecture_faq(
    lecture_id: int,
    faq_id: int,
    current_user: User = Depends(require_role("INSTRUCTOR", "ADMIN")),
    db: AsyncSession = Depends(get_db)
):
    await _get_owned_lecture(db, lecture_id, current_user)
    res = await db.execute(select(LectureFaq).where(LectureFaq.id == faq_id, LectureFaq.lecture_id == lecture_id))
    faq = res.scalars().first()
    if not faq:
        raise HTTPException(status_code=404, detail="FAQ not found")
    await db.delete(faq)
    await db.commit()
    return {"status": "success", "message": "FAQ deleted"}


@router.post("/lectures/{lecture_id}/faqs/generate")
async def generate_lecture_faqs(
    lecture_id: int,
    payload: FaqGenerateRequest,
    current_user: User = Depends(require_role("INSTRUCTOR", "ADMIN")),
    db: AsyncSession = Depends(get_db)
):
    lecture = await _get_owned_lecture(db, lecture_id, current_user)

    faqs = await ai_gateway.generate_faqs(
        lecture_title=lecture.title,
        count=payload.count,
        api_key=current_user.ai_api_key
    )
    created_list = []
    for f in faqs:
        new_faq = LectureFaq(
            lecture_id=lecture_id,
            question=f.get("question", ""),
            answer=f.get("answer", ""),
            category=f.get("category", "General")
        )
        db.add(new_faq)
        created_list.append(new_faq)

    await db.commit()
    return {"status": "success", "message": f"Generated {len(created_list)} FAQs", "data": faqs}


# ----------------------------------------------------
# 5. PROGRESS & REALTIME LEARNING SYNC
# ----------------------------------------------------
@router.post("/progress/sync")
async def sync_learning_progress(
    payload: ProgressSyncRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    target_lecture_id = payload.lecture_id or payload.lesson_id
    if not target_lecture_id:
        raise HTTPException(status_code=400, detail="lecture_id is required")

    curr_ms = payload.current_time_ms or payload.last_watched_ms or 0
    dur_ms = payload.duration_ms or 0

    lec_res = await db.execute(
        select(Lecture).where(Lecture.id == target_lecture_id).options(
            selectinload(Lecture.section).selectinload(CourseSection.course)
        )
    )
    lecture = lec_res.scalars().first()
    if not lecture or not lecture.section:
        raise HTTPException(status_code=404, detail="Lecture not found")

    course_id = lecture.section.course_id
    enr_res = await db.execute(
        select(Enrollment).where(
            Enrollment.user_id == current_user.id,
            Enrollment.course_id == course_id,
            Enrollment.status.in_(["ACTIVE", "COMPLETED"])
        )
    )
    enr = enr_res.scalars().first()
    if not enr:
        # Gracefully handle instructor, admin, or un-enrolled previewing students without raising 403 Forbidden
        comp_pct = min(100.0, round((curr_ms / dur_ms) * 100, 2)) if dur_ms > 0 else 0.0
        return {
            "status": "success",
            "message": "Preview mode: progress acknowledged",
            "data": {
                "completion_percentage": comp_pct,
                "is_completed": False,
                "attendance_marked": False,
                "watch_time_seconds": payload.watch_time_seconds or (curr_ms // 1000)
            }
        }

    prog_res = await db.execute(
        select(LectureProgress).where(
            LectureProgress.enrollment_id == enr.id,
            LectureProgress.lecture_id == target_lecture_id
        )
    )
    progress = prog_res.scalars().first()

    watch_sec = payload.watch_time_seconds or 0
    if progress:
        watch_sec = max(progress.watch_time_seconds, watch_sec)

    dur_sec = (dur_ms // 1000) or lecture.video_duration_seconds or 0
    threshold_sec = lecture.attendance_threshold_seconds or int(dur_sec * 0.8)
    watch_time_met = (dur_sec == 0) or (watch_sec >= threshold_sec)

    checkpoints_met = await check_required_checkpoints_met(db, target_lecture_id, current_user.id)

    if lecture.content_type == "VIDEO":
        is_completed = watch_time_met and checkpoints_met
    elif lecture.content_type in ("ARTICLE", "RESOURCE"):
        is_completed = True
    else:
        is_completed = bool(payload.is_completed)

    completion_pct = min(100.0, round((watch_sec / dur_sec) * 100, 2)) if dur_sec > 0 else (100.0 if is_completed else 0.0)

    if progress:
        progress.last_watched_ms = curr_ms
        if curr_ms > progress.max_watched_ms:
            progress.max_watched_ms = curr_ms
        progress.watch_time_seconds = max(progress.watch_time_seconds, watch_sec)
        progress.completion_percentage = max(float(progress.completion_percentage), completion_pct)
        if is_completed:
            progress.is_completed = True
        await db.commit()
    else:
        progress = LectureProgress(
            enrollment_id=enr.id,
            lecture_id=target_lecture_id,
            is_completed=is_completed,
            watch_time_seconds=watch_sec,
            last_watched_ms=curr_ms,
            max_watched_ms=curr_ms,
            completion_percentage=completion_pct
        )
        db.add(progress)
        try:
            await db.commit()
        except IntegrityError:
            await db.rollback()
            prog_res = await db.execute(
                select(LectureProgress).where(
                    LectureProgress.enrollment_id == enr.id,
                    LectureProgress.lecture_id == target_lecture_id
                )
            )
            progress = prog_res.scalars().first()
            if progress:
                progress.last_watched_ms = curr_ms
                if curr_ms > progress.max_watched_ms:
                    progress.max_watched_ms = curr_ms
                progress.watch_time_seconds = max(progress.watch_time_seconds, watch_sec)
                progress.completion_percentage = max(float(progress.completion_percentage), completion_pct)
                if is_completed:
                    progress.is_completed = True
                await db.commit()

    course_pct, is_course_completed = await recalculate_enrollment_progress(db, enr, lecture.section.course)

    attendance_marked = False
    if lecture.enable_attendance and lecture.attendance_threshold_seconds:
        if progress and progress.watch_time_seconds >= lecture.attendance_threshold_seconds:
            attendance_marked = True

    return {
        "status": "success",
        "data": {
            "completion_percentage": float(progress.completion_percentage) if progress else 0.0,
            "is_completed": progress.is_completed if progress else False,
            "attendance_marked": attendance_marked,
            "watch_time_seconds": progress.watch_time_seconds if progress else 0,
            "course_progress_percentage": course_pct,
            "is_course_completed": is_course_completed,
        }
    }


# ----------------------------------------------------
# 6. LEARNER ANALYTICS
# ----------------------------------------------------
@router.get("/analytics/{lecture_id}")
@router.get("/lectures/{lecture_id}/analytics")
async def get_lecture_analytics(
    lecture_id: int,
    current_user: User = Depends(require_role("INSTRUCTOR", "ADMIN")),
    db: AsyncSession = Depends(get_db)
):
    lecture = await _get_owned_lecture(db, lecture_id, current_user)
    course = lecture.section.course if lecture.section else None

    # 1. Fetch all active interactions for this lecture
    inter_res = await db.execute(
        select(LectureInteraction)
        .where(
            LectureInteraction.lecture_id == lecture_id,
            LectureInteraction.status == "active"
        )
        .order_by(LectureInteraction.timestamp_ms.asc(), LectureInteraction.id.asc())
    )
    interactions = inter_res.scalars().all()

    # 2. Fetch all student responses for this lecture
    resp_res = await db.execute(
        select(LectureStudentResponse)
        .where(LectureStudentResponse.lecture_id == lecture_id)
    )
    responses = resp_res.scalars().all()

    total_answers = len(responses)
    correct_answers = sum(1 for r in responses if r.is_correct is True)
    avg_score = (sum(float(r.score or 0.0) for r in responses) / total_answers) if total_answers > 0 else 0.0
    avg_response_time = (sum(int(r.time_spent_seconds or 0) for r in responses) / total_answers) if total_answers > 0 else 0.0
    accuracy_rate = round((correct_answers / total_answers * 100), 1) if total_answers > 0 else 0.0

    # 3. Fetch enrolled learners + their progress on this lecture
    enrollments = []
    if course:
        enr_res = await db.execute(
            select(Enrollment)
            .where(
                Enrollment.course_id == course.id,
                Enrollment.status.in_(["ACTIVE", "COMPLETED"])
            )
            .options(selectinload(Enrollment.user))
            .order_by(Enrollment.enrolled_at.desc())
        )
        enrollments = enr_res.scalars().all()

    enr_ids = [e.id for e in enrollments]
    prog_by_enr = {}
    if enr_ids:
        prog_res = await db.execute(
            select(LectureProgress).where(
                LectureProgress.lecture_id == lecture_id,
                LectureProgress.enrollment_id.in_(enr_ids)
            )
        )
        for p in prog_res.scalars().all():
            prog_by_enr[p.enrollment_id] = p

    # 4. Fetch AI doubts for this lecture
    doubts_res = await db.execute(
        select(LectureAiDoubt)
        .where(LectureAiDoubt.lecture_id == lecture_id)
        .options(selectinload(LectureAiDoubt.user))
        .order_by(LectureAiDoubt.created_at.desc())
    )
    doubts = doubts_res.scalars().all()

    # Group responses & doubts by user_id and interaction_id
    resp_by_user: Dict[int, List[LectureStudentResponse]] = {}
    resp_by_inter: Dict[int, List[LectureStudentResponse]] = {}
    for r in responses:
        resp_by_user.setdefault(r.user_id, []).append(r)
        resp_by_inter.setdefault(r.interaction_id, []).append(r)

    doubts_by_user: Dict[int, int] = {}
    for d in doubts:
        doubts_by_user[d.user_id] = doubts_by_user.get(d.user_id, 0) + 1

    # 5. Build per-student breakdown & overview aggregates
    dur_sec = lecture.video_duration_seconds or 0
    dur_ms = dur_sec * 1000
    att_threshold = lecture.attendance_threshold_seconds or 0

    students_out = []
    active_viewers = 0
    completed_learners = 0
    attendance_qualified = 0
    watch_times = []
    completion_pcts = []
    reached_pcts = []

    for enr in enrollments:
        u = enr.user
        if not u:
            continue
        p = prog_by_enr.get(enr.id)
        watch_sec = int(p.watch_time_seconds or 0) if p else 0
        max_ms = int(p.max_watched_ms or 0) if p else 0
        comp_pct = float(p.completion_percentage or 0.0) if p else 0.0
        is_comp = bool(p.is_completed) if p else False
        u_resps = resp_by_user.get(u.id, [])
        u_doubts = doubts_by_user.get(u.id, 0)

        has_activity = watch_sec > 0 or max_ms > 0 or is_comp or len(u_resps) > 0
        if has_activity:
            active_viewers += 1
            watch_times.append(watch_sec)
            completion_pcts.append(min(100.0, comp_pct))
            if is_comp:
                reached_pct = 100.0
            elif dur_ms > 0:
                reached_pct = min(100.0, max(comp_pct, (max_ms / dur_ms) * 100.0))
            else:
                reached_pct = min(100.0, comp_pct)
            reached_pcts.append(reached_pct)

        if is_comp:
            completed_learners += 1

        att_ok = bool(lecture.enable_attendance and att_threshold > 0 and watch_sec >= att_threshold)
        if att_ok:
            attendance_qualified += 1

        students_out.append({
            "user_id": u.id,
            "full_name": u.full_name,
            "email": u.email,
            "user_code": u.college_computer_code,
            "watch_time_seconds": watch_sec,
            "max_watched_ms": max_ms,
            "completion_percentage": round(min(100.0, comp_pct), 1),
            "is_completed": is_comp,
            "attendance_marked": att_ok,
            "checkpoints_answered": len(u_resps),
            "checkpoints_correct": sum(1 for r in u_resps if r.is_correct is True),
            "total_score": round(sum(float(r.score or 0.0) for r in u_resps), 2),
            "ai_doubts_count": u_doubts,
            "last_watched_at": p.last_watched_at.isoformat() if (p and p.last_watched_at) else None,
        })

    total_enrolled = len(students_out)
    completion_rate_pct = round((completed_learners / total_enrolled * 100), 1) if total_enrolled > 0 else 0.0
    avg_watch_sec = int(sum(watch_times) / len(watch_times)) if watch_times else 0
    avg_comp_pct = round(sum(completion_pcts) / len(completion_pcts), 1) if completion_pcts else 0.0

    # 6. Build Retention / Drop-off Funnel across active viewers
    denom = max(1, active_viewers)
    retention_buckets = [
        {
            "label": "Started (0–25%)",
            "reached_count": sum(1 for pct in reached_pcts if pct > 0),
            "reached_pct": round((sum(1 for pct in reached_pcts if pct > 0) / denom) * 100, 1) if active_viewers else 0.0,
        },
        {
            "label": "25%+",
            "reached_count": sum(1 for pct in reached_pcts if pct >= 25),
            "reached_pct": round((sum(1 for pct in reached_pcts if pct >= 25) / denom) * 100, 1) if active_viewers else 0.0,
        },
        {
            "label": "50%+",
            "reached_count": sum(1 for pct in reached_pcts if pct >= 50),
            "reached_pct": round((sum(1 for pct in reached_pcts if pct >= 50) / denom) * 100, 1) if active_viewers else 0.0,
        },
        {
            "label": "75%+",
            "reached_count": sum(1 for pct in reached_pcts if pct >= 75),
            "reached_pct": round((sum(1 for pct in reached_pcts if pct >= 75) / denom) * 100, 1) if active_viewers else 0.0,
        },
        {
            "label": "Completed",
            "reached_count": completed_learners,
            "reached_pct": round((completed_learners / denom) * 100, 1) if active_viewers else 0.0,
        },
    ]

    # 7. Checkpoint-by-checkpoint accuracy & option distribution
    checkpoints_out = []
    for inter in interactions:
        cfg = inter.config_json or {}
        options = cfg.get("options") or []
        correct_idx = cfg.get("correct_option_idx", 0)
        i_resps = resp_by_inter.get(inter.id, [])
        i_attempts = len(i_resps)
        i_correct = sum(1 for r in i_resps if r.is_correct is True)
        i_avg_time = round(sum(int(r.time_spent_seconds or 0) for r in i_resps) / i_attempts, 1) if i_attempts > 0 else 0.0

        counts_by_idx: Dict[int, int] = {}
        for r in i_resps:
            sel = (r.response_json or {}).get("selected_option")
            if isinstance(sel, int):
                counts_by_idx[sel] = counts_by_idx.get(sel, 0) + 1

        option_stats = [
            {
                "index": idx,
                "label": str(opt_text),
                "count": counts_by_idx.get(idx, 0),
                "is_correct": (idx == correct_idx),
            }
            for idx, opt_text in enumerate(options)
        ]

        checkpoints_out.append({
            "interaction_id": inter.id,
            "title": inter.title or f"Slot {inter.checkpoint_slot}",
            "question": cfg.get("question", inter.title or ""),
            "checkpoint_slot": inter.checkpoint_slot,
            "timestamp_ms": inter.timestamp_ms,
            "type": inter.type,
            "attempts": i_attempts,
            "correct_count": i_correct,
            "accuracy_pct": round((i_correct / i_attempts) * 100, 1) if i_attempts > 0 else 0.0,
            "avg_time_spent_seconds": i_avg_time,
            "option_stats": option_stats,
        })

    # 8. AI Doubt Hotspots
    doubts_out = [
        {
            "id": d.id,
            "student_name": d.user.full_name if d.user else "Student",
            "user_code": d.user.college_computer_code if d.user else None,
            "video_timestamp_ms": d.video_timestamp_ms,
            "question": d.question,
            "answer": d.answer,
            "created_at": d.created_at.isoformat() if d.created_at else None,
        }
        for d in doubts[:20]
    ]

    return {
        "status": "success",
        "data": {
            "lecture_id": lecture_id,
            "lecture_title": lecture.title,
            "total_answers_submitted": total_answers,
            "accuracy_rate_pct": accuracy_rate,
            "average_score": round(avg_score, 2),
            "correct_answers": correct_answers,
            "overview": {
                "total_enrolled": total_enrolled,
                "active_viewers": active_viewers,
                "completed_learners": completed_learners,
                "completion_rate_pct": completion_rate_pct,
                "attendance_qualified": attendance_qualified,
                "enable_attendance": bool(lecture.enable_attendance),
                "attendance_threshold_seconds": att_threshold,
                "avg_watch_time_seconds": avg_watch_sec,
                "avg_completion_pct": avg_comp_pct,
                "video_duration_seconds": dur_sec,
                "avg_response_time_seconds": round(avg_response_time, 1),
                "total_ai_doubts": len(doubts),
            },
            "retention_buckets": retention_buckets,
            "checkpoints": checkpoints_out,
            "ai_doubts": doubts_out,
            "students": students_out,
        }
    }
