from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.orm import selectinload
from datetime import datetime

from app.core.database import get_db
from app.core.dependencies import get_current_user
from app.models.user import User
from app.models.course import Course
from app.models.quiz import Quiz, QuizQuestion
from app.models.enrollment import Enrollment, LectureProgress, QuizAttempt
from app.schemas.quiz import (
    QuizDetailResponse,
    QuizQuestionResponse,
    QuizOptionResponse,
    QuizSubmissionRequest,
    QuizSubmissionResponse,
    QuizQuestionResult
)
from app.services.certificate_service import CertificateService

router = APIRouter(prefix="/quizzes", tags=["Assessment Engine"])

@router.get("/{quiz_id}", response_model=QuizDetailResponse)
async def get_quiz_detail(
    quiz_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    # Fetch quiz with questions and options
    q_res = await db.execute(
        select(Quiz)
        .where(Quiz.id == quiz_id)
        .options(
            selectinload(Quiz.course),
            selectinload(Quiz.questions).selectinload(QuizQuestion.options)
        )
    )
    quiz = q_res.scalars().first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found")

    # Check enrollment (exclude REVOKED)
    enr_res = await db.execute(
        select(Enrollment).where(
            Enrollment.user_id == current_user.id,
            Enrollment.course_id == quiz.course_id,
            Enrollment.status.in_(["ACTIVE", "COMPLETED"])
        )
    )
    enrollment = enr_res.scalars().first()
    if not enrollment:
        raise HTTPException(status_code=403, detail="You must be enrolled in the course to take this quiz")

    # Fetch attempts
    att_res = await db.execute(
        select(QuizAttempt).where(
            QuizAttempt.enrollment_id == enrollment.id,
            QuizAttempt.quiz_id == quiz.id
        ).order_by(QuizAttempt.attempt_number.asc())
    )
    attempts = att_res.scalars().all()
    attempts_used = len(attempts)
    highest_score = max([float(a.score_percentage) for a in attempts]) if attempts else None
    has_passed = any(a.is_passed for a in attempts)

    # Sanitize questions (do NOT send is_correct to client)
    questions_out = []
    for q in sorted(quiz.questions, key=lambda x: x.sort_order):
        options_out = [
            QuizOptionResponse(
                id=opt.id,
                option_text=opt.option_text,
                sort_order=opt.sort_order
            )
            for opt in sorted(q.options, key=lambda x: x.sort_order)
        ]
        questions_out.append(
            QuizQuestionResponse(
                id=q.id,
                question_text=q.question_text,
                question_type=q.question_type,
                points=q.points,
                sort_order=q.sort_order,
                options=options_out
            )
        )

    return QuizDetailResponse(
        id=quiz.id,
        course_id=quiz.course_id,
        lecture_id=quiz.lecture_id,
        title=quiz.title,
        description=quiz.description,
        passing_percentage=quiz.passing_percentage,
        time_limit_minutes=quiz.time_limit_minutes,
        max_attempts=quiz.max_attempts,
        total_questions=len(quiz.questions),
        attempts_used=attempts_used,
        highest_score=highest_score,
        has_passed=has_passed,
        questions=questions_out
    )

@router.post("/{quiz_id}/submit", response_model=QuizSubmissionResponse)
async def submit_quiz_attempt(
    quiz_id: int,
    payload: QuizSubmissionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    q_res = await db.execute(
        select(Quiz)
        .where(Quiz.id == quiz_id)
        .options(
            selectinload(Quiz.course).selectinload(Course.instructor),
            selectinload(Quiz.questions).selectinload(QuizQuestion.options)
        )
    )
    quiz = q_res.scalars().first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found")

    enr_res = await db.execute(
        select(Enrollment).where(
            Enrollment.user_id == current_user.id,
            Enrollment.course_id == quiz.course_id,
            Enrollment.status.in_(["ACTIVE", "COMPLETED"])
        ).options(selectinload(Enrollment.certificate))
    )
    enrollment = enr_res.scalars().first()
    if not enrollment:
        raise HTTPException(status_code=403, detail="Not enrolled in this course")

    # Check attempt limit
    att_res = await db.execute(
        select(func.count(QuizAttempt.id)).where(
            QuizAttempt.enrollment_id == enrollment.id,
            QuizAttempt.quiz_id == quiz.id
        )
    )
    attempts_count = att_res.scalar() or 0
    if attempts_count >= quiz.max_attempts:
        raise HTTPException(status_code=400, detail=f"Maximum attempt limit ({quiz.max_attempts}) reached for this assessment")

    # Evaluate answers
    correct_count = 0
    total_questions = len(quiz.questions)
    question_results = []

    for q in quiz.questions:
        if q.id in payload.answers:
            raw_selected = payload.answers[q.id]
        elif str(q.id) in payload.answers:
            raw_selected = payload.answers[str(q.id)]
        else:
            raw_selected = None

        correct_opts = [opt.id for opt in q.options if opt.is_correct]

        if q.question_type == "MCQ_MULTI":
            selected_list = raw_selected if isinstance(raw_selected, list) else ([raw_selected] if raw_selected is not None else [])
            is_correct = bool(correct_opts) and set(selected_list) == set(correct_opts)
            selected_out = selected_list if raw_selected is not None else None
            correct_out = correct_opts
        else:
            selected_id = raw_selected[0] if isinstance(raw_selected, list) and raw_selected else (raw_selected if isinstance(raw_selected, int) else None)
            correct_opt_id = correct_opts[0] if correct_opts else 0
            is_correct = (selected_id == correct_opt_id) if selected_id is not None else False
            selected_out = selected_id
            correct_out = correct_opt_id

        if is_correct:
            correct_count += 1

        question_results.append(
            QuizQuestionResult(
                question_id=q.id,
                question_text=q.question_text,
                selected_option_id=selected_out,
                correct_option_id=correct_out,
                is_correct=is_correct,
                explanation=q.explanation
            )
        )

    score_pct = round((correct_count / total_questions * 100), 2) if total_questions > 0 else 100.0
    is_passed = score_pct >= quiz.passing_percentage

    # Save Attempt
    attempt = QuizAttempt(
        enrollment_id=enrollment.id,
        quiz_id=quiz.id,
        attempt_number=attempts_count + 1,
        total_questions=total_questions,
        correct_answers=correct_count,
        score_percentage=score_pct,
        is_passed=is_passed,
        completed_at=datetime.utcnow()
    )
    db.add(attempt)
    await db.commit()
    await db.refresh(attempt)

    # Mark linked quiz lecture completed if passed
    if is_passed and quiz.lecture_id:
        lp_res = await db.execute(
            select(LectureProgress).where(
                LectureProgress.enrollment_id == enrollment.id,
                LectureProgress.lecture_id == quiz.lecture_id
            )
        )
        lp = lp_res.scalars().first()
        if lp:
            lp.is_completed = True
            lp.completion_percentage = 100.0
        else:
            db.add(LectureProgress(
                enrollment_id=enrollment.id,
                lecture_id=quiz.lecture_id,
                is_completed=True,
                watch_time_seconds=0,
                completion_percentage=100.0
            ))
        await db.commit()

    # Certificate Generation Trigger
    certificate_unlocked = False
    cert_hash = None

    if is_passed and quiz.course.has_certificate:
        cert = await CertificateService.ensure_certificate_for_enrollment(
            db=db,
            enrollment=enrollment,
            user_id=current_user.id,
            course_id=quiz.course.id,
            grade_percentage=score_pct
        )
        enrollment.progress_percentage = 100
        await db.commit()
        certificate_unlocked = True
        cert_hash = cert.verification_hash

    return QuizSubmissionResponse(
        quiz_id=quiz.id,
        attempt_id=attempt.id,
        total_questions=total_questions,
        correct_answers=correct_count,
        score_percentage=score_pct,
        passing_percentage=quiz.passing_percentage,
        is_passed=is_passed,
        certificate_unlocked=certificate_unlocked,
        certificate_hash=cert_hash,
        question_results=question_results
    )
