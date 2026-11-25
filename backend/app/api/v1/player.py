from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import selectinload
from typing import Optional, List
from datetime import datetime

from app.core.database import get_db
from app.core.dependencies import get_current_user
from app.models.user import User
from app.models.course import Course
from app.models.section import CourseSection
from app.models.lecture import Lecture
from app.models.quiz import Quiz
from app.models.enrollment import Enrollment, LectureProgress
from app.models.certificate import Certificate
from app.models.interactive import LectureInteraction, LectureStudentResponse
from app.schemas.player import (
    EnrolledCoursePlayerResponse,
    PlayerSectionDetail,
    PlayerLectureDetail,
    LectureProgressHeartbeatRequest,
    LectureProgressResponse,
    EnrolledCourseCardResponse
)

router = APIRouter(prefix="/player", tags=["Learning Player"])

@router.get("/my-courses", response_model=List[EnrolledCourseCardResponse])
async def get_my_enrolled_courses(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    query = (
        select(Enrollment)
        .where(Enrollment.user_id == current_user.id)
        .options(
            selectinload(Enrollment.course).selectinload(Course.instructor),
            selectinload(Enrollment.certificate)
        )
        .order_by(Enrollment.enrolled_at.desc())
    )
    result = await db.execute(query)
    enrollments = result.scalars().all()

    cards = []
    for enr in enrollments:
        c = enr.course
        cert_hash = enr.certificate.verification_hash if enr.certificate else None
        cards.append(
            EnrolledCourseCardResponse(
                enrollment_id=enr.id,
                course_id=c.id,
                title=c.title,
                slug=c.slug,
                thumbnail_url=c.thumbnail_url,
                instructor_name=c.instructor.full_name if c.instructor else "Campus Faculty",
                progress_percentage=enr.progress_percentage,
                status=enr.status,
                enrolled_at=enr.enrolled_at,
                has_certificate=c.has_certificate,
                certificate_hash=cert_hash
            )
        )
    return cards

@router.get("/course/{course_id_or_slug}", response_model=EnrolledCoursePlayerResponse)
async def get_course_player_data(
    course_id_or_slug: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    # Fetch course
    c_query = (
        select(Course)
        .options(
            selectinload(Course.instructor),
            selectinload(Course.sections).selectinload(CourseSection.lectures).selectinload(Lecture.quiz)
        )
    )
    if course_id_or_slug.isdigit():
        c_query = c_query.where(Course.id == int(course_id_or_slug))
    else:
        c_query = c_query.where(Course.slug == course_id_or_slug)

    c_res = await db.execute(c_query)
    course = c_res.scalars().first()

    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    # Check enrollment
    enr_res = await db.execute(
        select(Enrollment)
        .where(Enrollment.user_id == current_user.id, Enrollment.course_id == course.id)
        .options(selectinload(Enrollment.certificate), selectinload(Enrollment.lecture_progress))
    )
    enrollment = enr_res.scalars().first()

    if not enrollment:
        raise HTTPException(status_code=403, detail="You are not enrolled in this course")

    # Map existing progress
    progress_map = {p.lecture_id: p for p in enrollment.lecture_progress}

    sections_out = []
    first_incomplete_lecture_id = None
    all_lectures_flat = []

    for s in sorted(course.sections, key=lambda x: x.sort_order):
        lectures_out = []
        for l in sorted(s.lectures, key=lambda x: x.sort_order):
            prog = progress_map.get(l.id)
            is_done = prog.is_completed if prog else False
            watch_sec = prog.watch_time_seconds if prog else 0

            if not is_done and first_incomplete_lecture_id is None:
                first_incomplete_lecture_id = l.id

            all_lectures_flat.append(l.id)

            lectures_out.append(
                PlayerLectureDetail(
                    id=l.id,
                    section_id=s.id,
                    title=l.title,
                    content_type=l.content_type,
                    video_source_type=getattr(l, "video_source_type", "YOUTUBE") or "YOUTUBE",
                    youtube_video_id=l.youtube_video_id,
                    hls_playlist_url=getattr(l, "hls_playlist_url", None),
                    video_thumbnail_url=getattr(l, "video_thumbnail_url", None),
                    video_status=getattr(l, "video_status", "READY") or "READY",
                    video_processing_progress=getattr(l, "video_processing_progress", 100) or 100,
                    video_duration_seconds=l.video_duration_seconds,
                    article_body=l.article_body,
                    resource_url=l.resource_url,
                    is_previewable=l.is_previewable,
                    sort_order=l.sort_order,
                    is_completed=is_done,
                    watch_time_seconds=watch_sec,
                    quiz_id=l.quiz.id if l.quiz else None
                )
            )
        sections_out.append(
            PlayerSectionDetail(
                id=s.id,
                title=s.title,
                sort_order=s.sort_order,
                lectures=lectures_out
            )
        )

    current_lecture_id = first_incomplete_lecture_id or (all_lectures_flat[0] if all_lectures_flat else None)

    cert_no = enrollment.certificate.certificate_no if enrollment.certificate else None
    cert_hash = enrollment.certificate.verification_hash if enrollment.certificate else None

    return EnrolledCoursePlayerResponse(
        course_id=course.id,
        title=course.title,
        slug=course.slug,
        thumbnail_url=course.thumbnail_url,
        instructor_name=course.instructor.full_name if course.instructor else "Campus Faculty",
        progress_percentage=enrollment.progress_percentage,
        is_completed=(enrollment.status == "COMPLETED"),
        has_certificate=course.has_certificate,
        certificate_no=cert_no,
        certificate_hash=cert_hash,
        sections=sections_out,
        current_lecture_id=current_lecture_id
    )

@router.post("/progress", response_model=LectureProgressResponse)
async def update_lecture_progress(
    payload: LectureProgressHeartbeatRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    # Find lecture and course
    l_res = await db.execute(
        select(Lecture)
        .where(Lecture.id == payload.lecture_id)
        .options(selectinload(Lecture.section).selectinload(CourseSection.course))
    )
    lecture = l_res.scalars().first()
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")

    course = lecture.section.course

    # Find enrollment
    enr_res = await db.execute(
        select(Enrollment)
        .where(Enrollment.user_id == current_user.id, Enrollment.course_id == course.id)
    )
    enrollment = enr_res.scalars().first()
    if not enrollment:
        raise HTTPException(status_code=403, detail="Not enrolled in this course")

    # Find or create lecture_progress
    prog_res = await db.execute(
        select(LectureProgress).where(
            LectureProgress.enrollment_id == enrollment.id,
            LectureProgress.lecture_id == payload.lecture_id
        )
    )
    progress_rec = prog_res.scalars().first()

    watch_sec = payload.watch_time_seconds or 0
    if progress_rec:
        watch_sec = max(progress_rec.watch_time_seconds, watch_sec)

    dur_sec = lecture.video_duration_seconds or 0
    threshold_sec = lecture.attendance_threshold_seconds or int(dur_sec * 0.8)
    watch_time_met = (dur_sec == 0) or (watch_sec >= threshold_sec)

    # Check required interactions
    req_q = select(LectureInteraction.id).where(
        LectureInteraction.lecture_id == payload.lecture_id,
        LectureInteraction.is_required == True,
        LectureInteraction.status == "active"
    )
    req_res = await db.execute(req_q)
    req_ids = set(req_res.scalars().all())

    checkpoints_met = True
    if req_ids:
        resp_q = select(LectureStudentResponse.interaction_id).where(
            LectureStudentResponse.lecture_id == payload.lecture_id,
            LectureStudentResponse.user_id == current_user.id,
            LectureStudentResponse.interaction_id.in_(req_ids)
        )
        resp_res = await db.execute(resp_q)
        answered_ids = set(resp_res.scalars().all())
        if not req_ids.issubset(answered_ids):
            checkpoints_met = False

    should_mark_complete = False
    if lecture.content_type == "VIDEO":
        should_mark_complete = watch_time_met and checkpoints_met
    elif lecture.content_type == "ARTICLE":
        should_mark_complete = True
    elif lecture.content_type == "QUIZ":
        should_mark_complete = bool(payload.is_completed)

    if not progress_rec:
        progress_rec = LectureProgress(
            enrollment_id=enrollment.id,
            lecture_id=payload.lecture_id,
            watch_time_seconds=payload.watch_time_seconds,
            is_completed=bool(should_mark_complete)
        )
        db.add(progress_rec)
        try:
            await db.commit()
            await db.refresh(progress_rec)
        except IntegrityError:
            # Race condition: another concurrent heartbeat inserted this record
            await db.rollback()
            prog_res = await db.execute(
                select(LectureProgress).where(
                    LectureProgress.enrollment_id == enrollment.id,
                    LectureProgress.lecture_id == payload.lecture_id
                )
            )
            progress_rec = prog_res.scalars().first()
            if progress_rec:
                progress_rec.watch_time_seconds = max(progress_rec.watch_time_seconds, payload.watch_time_seconds)
                if should_mark_complete:
                    progress_rec.is_completed = True
                await db.commit()
                await db.refresh(progress_rec)
    else:
        progress_rec.watch_time_seconds = max(progress_rec.watch_time_seconds, payload.watch_time_seconds)
        if should_mark_complete:
            progress_rec.is_completed = True
        await db.commit()
        await db.refresh(progress_rec)

    # Recalculate total course progress
    all_lectures_count_res = await db.execute(
        select(func.count(Lecture.id))
        .join(CourseSection, CourseSection.id == Lecture.section_id)
        .where(CourseSection.course_id == course.id)
    )
    total_lectures = all_lectures_count_res.scalar() or 1

    completed_count_res = await db.execute(
        select(func.count(LectureProgress.id))
        .where(
            LectureProgress.enrollment_id == enrollment.id,
            LectureProgress.is_completed == True
        )
    )
    completed_count = completed_count_res.scalar() or 0

    new_pct = min(100, int((completed_count / total_lectures) * 100))
    enrollment.progress_percentage = new_pct

    is_all_lectures_done = (completed_count >= total_lectures)
    if is_all_lectures_done and enrollment.status != "COMPLETED":
        enrollment.status = "COMPLETED"
        enrollment.completed_at = datetime.utcnow()

    await db.commit()

    return LectureProgressResponse(
        lecture_id=payload.lecture_id,
        is_completed=progress_rec.is_completed,
        watch_time_seconds=progress_rec.watch_time_seconds,
        course_progress_percentage=enrollment.progress_percentage,
        is_course_completed=(enrollment.status == "COMPLETED")
    )
