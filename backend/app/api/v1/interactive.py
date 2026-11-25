from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_
from sqlalchemy.orm import selectinload
from typing import Dict, Any, List, Optional

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_role
from app.models.user import User
from app.models.lecture import Lecture
from app.models.section import CourseSection
from app.models.course import Course
from app.models.interactive import (
    LectureInteraction,
    LectureStudentResponse,
    LectureTranscript,
    LectureTranscriptChunk,
    LectureAiDoubt,
    LectureFaq
)
from app.models.enrollment import Enrollment, LectureProgress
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
from app.services.sampling_engine import stratified_sample_questions

router = APIRouter(prefix="/interactive", tags=["Interactive Learning Engine"])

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
    if not is_instructor:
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

        # Fetch progress
        enrollment_q = select(Enrollment).where(
            Enrollment.user_id == current_user.id,
            Enrollment.course_id == course.id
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

    # If student view & randomized pool is enabled, run stratified sampling
    final_interactions = raw_interactions
    if not is_instructor and lecture.randomize_pool:
        target_count = lecture.questions_per_student or 5
        seed = f"user_{current_user.id}_lec_{lecture_id}"
        final_interactions = stratified_sample_questions(raw_interactions, target_count, seed)

    # Format video URL and source
    video_url = ""
    if lecture.video_source_type == "YOUTUBE" and lecture.youtube_video_id:
        video_url = f"https://www.youtube.com/watch?v={lecture.youtube_video_id}"
    elif lecture.hls_playlist_url:
        video_url = lecture.hls_playlist_url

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
        "my_last_watched_ms": progress_info.last_watched_ms if progress_info else 0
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
    res = await db.execute(select(Lecture).where(Lecture.id == lecture_id))
    lecture = res.scalars().first()
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")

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
    res = await db.execute(select(Lecture).where(Lecture.id == payload.lecture_id))
    lecture = res.scalars().first()
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")

    duration = payload.video_duration_seconds or lecture.video_duration_seconds or 600
    suggested = await ai_gateway.convert_transcript_to_interactions(
        lecture_title=lecture.title,
        video_duration_seconds=duration,
        transcript_text=payload.transcript_text,
        target_quiz_count=payload.target_quiz_count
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
    res = await db.execute(select(Lecture).where(Lecture.id == lecture_id))
    lecture = res.scalars().first()
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")

    faqs = await ai_gateway.generate_faqs(lecture_title=lecture.title, count=payload.count)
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
        select(Enrollment).where(Enrollment.user_id == current_user.id, Enrollment.course_id == course_id)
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

    dur_sec = lecture.video_duration_seconds or (dur_ms // 1000) or 0
    threshold_sec = lecture.attendance_threshold_seconds or int(dur_sec * 0.8)
    watch_time_met = (dur_sec == 0) or (watch_sec >= threshold_sec)

    # Check required interactions
    req_q = select(LectureInteraction.id).where(
        LectureInteraction.lecture_id == target_lecture_id,
        LectureInteraction.is_required == True,
        LectureInteraction.status == "active"
    )
    req_res = await db.execute(req_q)
    req_ids = set(req_res.scalars().all())

    checkpoints_met = True
    if req_ids:
        resp_q = select(LectureStudentResponse.interaction_id).where(
            LectureStudentResponse.lecture_id == target_lecture_id,
            LectureStudentResponse.user_id == current_user.id,
            LectureStudentResponse.interaction_id.in_(req_ids)
        )
        resp_res = await db.execute(resp_q)
        answered_ids = set(resp_res.scalars().all())
        if not req_ids.issubset(answered_ids):
            checkpoints_met = False

    is_completed = (watch_time_met and checkpoints_met) if lecture.content_type == "VIDEO" else (payload.is_completed or True)
    completion_pct = min(100.0, round((watch_sec / dur_sec) * 100, 2)) if dur_sec > 0 else (100.0 if is_completed else 0.0)

    if progress:
        progress.last_watched_ms = curr_ms
        if curr_ms > progress.max_watched_ms:
            progress.max_watched_ms = curr_ms
        progress.watch_time_seconds = max(progress.watch_time_seconds, watch_sec)
        progress.completion_percentage = max(float(progress.completion_percentage), completion_pct)
        if is_completed:
            progress.is_completed = True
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

    await db.commit()

    attendance_marked = False
    if lecture.enable_attendance and lecture.attendance_threshold_seconds:
        if progress.watch_time_seconds >= lecture.attendance_threshold_seconds:
            attendance_marked = True

    return {
        "status": "success",
        "data": {
            "completion_percentage": float(progress.completion_percentage),
            "is_completed": progress.is_completed,
            "attendance_marked": attendance_marked,
            "watch_time_seconds": progress.watch_time_seconds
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
    # Total responses count & average score
    scores_res = await db.execute(
        select(
            func.count(LectureStudentResponse.id),
            func.avg(LectureStudentResponse.score),
            func.sum(func.case((LectureStudentResponse.is_correct == True, 1), else_=0))
        ).where(LectureStudentResponse.lecture_id == lecture_id)
    )
    total_answers, avg_score, correct_answers = scores_res.first()

    total_answers = total_answers or 0
    avg_score = float(avg_score or 0.0)
    correct_answers = correct_answers or 0
    accuracy_rate = round((correct_answers / total_answers * 100), 1) if total_answers > 0 else 0.0

    return {
        "status": "success",
        "data": {
            "lecture_id": lecture_id,
            "total_answers_submitted": total_answers,
            "accuracy_rate_pct": accuracy_rate,
            "average_score": round(avg_score, 2),
            "correct_answers": correct_answers
        }
    }
