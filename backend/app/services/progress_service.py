from datetime import datetime
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.course import Course
from app.models.section import CourseSection
from app.models.lecture import Lecture
from app.models.quiz import Quiz
from app.models.enrollment import Enrollment, LectureProgress
from app.models.interactive import LectureInteraction, LectureStudentResponse
from app.services.certificate_service import CertificateService
from app.services.sampling_engine import filter_and_sample_student_interactions


async def check_required_checkpoints_met(
    db: AsyncSession,
    lecture_id: int,
    user_id: int,
) -> bool:
    """Returns True if all active required checkpoints delivered to this student have a response."""
    lec_res = await db.execute(
        select(Lecture.randomize_pool, Lecture.questions_per_student).where(Lecture.id == lecture_id)
    )
    lec_row = lec_res.first()
    randomize_pool = bool(lec_row[0]) if lec_row else False
    questions_per_student = (lec_row[1] or 5) if lec_row else 5

    inter_q = (
        select(LectureInteraction)
        .where(
            LectureInteraction.lecture_id == lecture_id,
            LectureInteraction.status == "active",
        )
        .order_by(LectureInteraction.timestamp_ms.asc(), LectureInteraction.id.asc())
    )
    inter_res = await db.execute(inter_q)
    active_interactions = inter_res.scalars().all()
    if not active_interactions:
        return True

    items = [
        {
            "id": item.id,
            "timestamp_ms": item.timestamp_ms,
            "checkpoint_slot": item.checkpoint_slot,
            "is_required": item.is_required,
            "status": item.status,
            "config_json": item.config_json or {},
        }
        for item in active_interactions
    ]
    delivered = filter_and_sample_student_interactions(
        interactions=items,
        randomize_pool=randomize_pool,
        questions_per_student=questions_per_student,
        user_id=user_id,
        lecture_id=lecture_id,
    )
    req_ids = {item["id"] for item in delivered if item.get("is_required", True)}
    if not req_ids:
        return True

    resp_q = select(LectureStudentResponse.interaction_id).where(
        LectureStudentResponse.lecture_id == lecture_id,
        LectureStudentResponse.user_id == user_id,
        LectureStudentResponse.interaction_id.in_(req_ids),
    )
    resp_res = await db.execute(resp_q)
    answered_ids = set(resp_res.scalars().all())
    return req_ids.issubset(answered_ids)


async def recalculate_enrollment_progress(
    db: AsyncSession,
    enrollment: Enrollment,
    course: Course,
) -> tuple[int, bool]:
    """Recalculates enrollment progress percentage and issues a certificate on 100% completion when no quizzes gate it."""
    total_lectures_res = await db.execute(
        select(func.count(Lecture.id))
        .join(CourseSection, CourseSection.id == Lecture.section_id)
        .where(CourseSection.course_id == course.id)
    )
    total_lectures = total_lectures_res.scalar() or 0

    completed_count_res = await db.execute(
        select(func.count(LectureProgress.id))
        .join(Lecture, Lecture.id == LectureProgress.lecture_id)
        .join(CourseSection, CourseSection.id == Lecture.section_id)
        .where(
            LectureProgress.enrollment_id == enrollment.id,
            LectureProgress.is_completed == True,
            CourseSection.course_id == course.id,
        )
    )
    completed_count = completed_count_res.scalar() or 0

    if total_lectures > 0:
        new_pct = min(100, int((completed_count / total_lectures) * 100))
    else:
        new_pct = 0

    enrollment.progress_percentage = new_pct
    is_all_lectures_done = total_lectures > 0 and completed_count >= total_lectures

    if is_all_lectures_done:
        if enrollment.status != "COMPLETED":
            enrollment.status = "COMPLETED"
            enrollment.completed_at = datetime.utcnow()

        if course.has_certificate:
            quiz_count_res = await db.execute(
                select(func.count(Quiz.id)).where(Quiz.course_id == course.id)
            )
            quiz_count = quiz_count_res.scalar() or 0
            if quiz_count == 0:
                await CertificateService.ensure_certificate_for_enrollment(
                    db=db,
                    enrollment=enrollment,
                    user_id=enrollment.user_id,
                    course_id=course.id,
                    grade_percentage=100.0,
                )
                return enrollment.progress_percentage, True

    await db.commit()
    return enrollment.progress_percentage, (enrollment.status == "COMPLETED")
