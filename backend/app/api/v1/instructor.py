from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.orm import selectinload
from typing import List
import os
import re
import shutil

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_role
from app.models.user import User
from app.models.course import Course
from app.models.section import CourseSection
from app.models.lecture import Lecture
from app.models.quiz import Quiz, QuizQuestion, QuizOption
from app.models.enrollment import Enrollment
from app.models.order import Order
from app.models.certificate import Certificate
from app.schemas.instructor import (
    CourseCreateRequest,
    CourseUpdateRequest,
    SectionCreateRequest,
    SectionUpdateRequest,
    LectureCreateRequest,
    LectureUpdateRequest,
    VideoUploadResponse,
    VideoStatusResponse,
    QuizCreateRequest,
    InstructorCourseCardResponse,
    InstructorStudentProgressResponse,
    InstructorStatsSummary
)
from app.services.video_transcoder import process_video_hls, RAW_UPLOADS_DIR

router = APIRouter(prefix="/instructor", tags=["Instructor Studio"])

def extract_youtube_id(url_or_id: str) -> str:
    if not url_or_id:
        return ""
    clean = url_or_id.strip()
    if len(clean) == 11 and " " not in clean and "/" not in clean and "=" not in clean:
        return clean
    patterns = [
        r'(?:v=|\/)([0-9A-Za-z_-]{11}).*',
        r'(?:youtu\.be\/)([0-9A-Za-z_-]{11})',
        r'(?:embed\/)([0-9A-Za-z_-]{11})'
    ]
    for pattern in patterns:
        match = re.search(pattern, clean)
        if match:
            return match.group(1)
    return clean

# ----------------------------------------------------
# 1. STUDIO DASHBOARD & METRICS
# ----------------------------------------------------
@router.get("/stats", response_model=InstructorStatsSummary)
async def get_instructor_stats(
    current_user: User = Depends(require_role("INSTRUCTOR", "ADMIN")),
    db: AsyncSession = Depends(get_db)
):
    # Fetch instructor courses
    q = select(Course.id)
    if current_user.role != "ADMIN":
        q = q.where(Course.instructor_id == current_user.id)
    c_res = await db.execute(q)
    course_ids = [r[0] for r in c_res.all()]

    if not course_ids:
        return InstructorStatsSummary(
            total_courses=0,
            total_students=0,
            total_lectures=0,
            total_revenue=0.0
        )

    # Total students enrolled
    enr_res = await db.execute(
        select(func.count(Enrollment.id)).where(Enrollment.course_id.in_(course_ids))
    )
    total_students = enr_res.scalar() or 0

    # Total lectures
    lec_res = await db.execute(
        select(func.count(Lecture.id))
        .join(CourseSection, CourseSection.id == Lecture.section_id)
        .where(CourseSection.course_id.in_(course_ids))
    )
    total_lectures = lec_res.scalar() or 0

    # Total revenue from SUCCESS orders
    rev_res = await db.execute(
        select(func.sum(Order.amount)).where(
            Order.course_id.in_(course_ids),
            Order.status == "SUCCESS"
        )
    )
    total_revenue = float(rev_res.scalar() or 0.0)

    return InstructorStatsSummary(
        total_courses=len(course_ids),
        total_students=total_students,
        total_lectures=total_lectures,
        total_revenue=total_revenue
    )

@router.get("/courses", response_model=List[InstructorCourseCardResponse])
async def get_instructor_courses(
    current_user: User = Depends(require_role("INSTRUCTOR", "ADMIN")),
    db: AsyncSession = Depends(get_db)
):
    """
    Returns all courses authored by the current instructor (or all courses if admin).
    Includes aggregated stats for each course.
    """
    q = select(Course).options(selectinload(Course.category)).order_by(Course.created_at.desc())
    if current_user.role != "ADMIN":
        q = q.where(Course.instructor_id == current_user.id)
    
    c_res = await db.execute(q)
    courses = c_res.scalars().all()

    out = []
    for c in courses:
        # Count students
        s_count_res = await db.execute(
            select(func.count(Enrollment.id)).where(Enrollment.course_id == c.id)
        )
        total_students = s_count_res.scalar() or 0

        # Count sections
        sec_count_res = await db.execute(
            select(func.count(CourseSection.id)).where(CourseSection.course_id == c.id)
        )
        total_sections = sec_count_res.scalar() or 0

        # Count lectures
        lec_count_res = await db.execute(
            select(func.count(Lecture.id))
            .join(CourseSection, CourseSection.id == Lecture.section_id)
            .where(CourseSection.course_id == c.id)
        )
        total_lectures = lec_count_res.scalar() or 0

        # Sum revenue
        rev_count_res = await db.execute(
            select(func.sum(Order.amount)).where(
                Order.course_id == c.id,
                Order.status == "SUCCESS"
            )
        )
        total_revenue = float(rev_count_res.scalar() or 0.0)

        out.append(
            InstructorCourseCardResponse(
                id=c.id,
                title=c.title,
                slug=c.slug,
                subtitle=c.subtitle,
                category_id=c.category_id,
                category_name=c.category.name if c.category else "General",
                level=c.level,
                price=float(c.price),
                discounted_price=float(c.discounted_price),
                is_free=c.is_free,
                is_published=c.is_published,
                thumbnail_url=c.thumbnail_url,
                total_students=total_students,
                total_sections=total_sections,
                total_lectures=total_lectures,
                total_revenue=total_revenue,
                created_at=c.created_at
            )
        )
    return out

# ----------------------------------------------------
# 2. COURSE DETAILS & FULL CURRICULUM TREE (FOR EDITOR)
# ----------------------------------------------------
@router.get("/courses/{course_id}")
async def get_instructor_course_tree(
    course_id: int,
    current_user: User = Depends(require_role("INSTRUCTOR", "ADMIN")),
    db: AsyncSession = Depends(get_db)
):
    """
    Fetches full course details, including categories, all sections with their lectures, and quizzes.
    """
    c_res = await db.execute(
        select(Course)
        .where(Course.id == course_id)
        .options(
            selectinload(Course.category),
            selectinload(Course.sections).selectinload(CourseSection.lectures),
            selectinload(Course.quizzes)
        )
    )
    course = c_res.scalars().first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    # Authorize: user must be instructor of this course or ADMIN
    if current_user.role != "ADMIN" and course.instructor_id != current_user.id:
        raise HTTPException(status_code=403, detail="You do not have permission to edit this course")

    # Sort sections and lectures
    sorted_sections = sorted(course.sections, key=lambda s: s.sort_order)
    sections_out = []
    for sec in sorted_sections:
        sorted_lectures = sorted(sec.lectures, key=lambda l: l.sort_order)
        lectures_out = []
        for lec in sorted_lectures:
            lectures_out.append({
                "id": lec.id,
                "section_id": lec.section_id,
                "title": lec.title,
                "content_type": lec.content_type,
                "video_source_type": getattr(lec, "video_source_type", "YOUTUBE") or "YOUTUBE",
                "youtube_video_id": lec.youtube_video_id,
                "hls_playlist_url": getattr(lec, "hls_playlist_url", None),
                "video_thumbnail_url": getattr(lec, "video_thumbnail_url", None),
                "video_status": getattr(lec, "video_status", "READY") or "READY",
                "video_processing_progress": getattr(lec, "video_processing_progress", 100) or 100,
                "video_duration_seconds": lec.video_duration_seconds,
                "article_body": lec.article_body,
                "resource_url": lec.resource_url,
                "is_previewable": lec.is_previewable,
                "sort_order": lec.sort_order,
                "created_at": lec.created_at
            })
        sections_out.append({
            "id": sec.id,
            "course_id": sec.course_id,
            "title": sec.title,
            "sort_order": sec.sort_order,
            "lectures": lectures_out
        })

    # Quizzes list
    quizzes_out = []
    for qz in course.quizzes:
        quizzes_out.append({
            "id": qz.id,
            "course_id": qz.course_id,
            "lecture_id": qz.lecture_id,
            "title": qz.title,
            "description": qz.description,
            "passing_percentage": qz.passing_percentage,
            "time_limit_minutes": qz.time_limit_minutes,
            "max_attempts": qz.max_attempts,
            "created_at": qz.created_at
        })

    # Student count & revenue
    s_count_res = await db.execute(
        select(func.count(Enrollment.id)).where(Enrollment.course_id == course.id)
    )
    total_students = s_count_res.scalar() or 0

    return {
        "id": course.id,
        "title": course.title,
        "slug": course.slug,
        "subtitle": course.subtitle,
        "description": course.description,
        "category_id": course.category_id,
        "category_name": course.category.name if course.category else "General",
        "level": course.level,
        "language": course.language,
        "price": float(course.price),
        "discounted_price": float(course.discounted_price),
        "is_free": course.is_free,
        "is_published": course.is_published,
        "thumbnail_url": course.thumbnail_url,
        "preview_video_url": course.preview_video_url,
        "passing_percentage": course.passing_percentage,
        "what_you_will_learn": course.what_you_will_learn or [],
        "requirements": course.requirements or [],
        "tags": course.tags or [],
        "total_students": total_students,
        "sections": sections_out,
        "quizzes": quizzes_out,
        "created_at": course.created_at,
        "updated_at": course.updated_at
    }

# ----------------------------------------------------
# 3. COURSE CREATION & UPDATES
# ----------------------------------------------------
@router.post("/courses")
async def create_course(
    payload: CourseCreateRequest,
    current_user: User = Depends(require_role("INSTRUCTOR", "ADMIN")),
    db: AsyncSession = Depends(get_db)
):
    # Generate unique slug
    base_slug = re.sub(r'[^a-zA-Z0-9]+', '-', payload.title.lower()).strip('-') or "course"
    slug = base_slug
    counter = 1
    while True:
        check = await db.execute(select(Course).where(Course.slug == slug))
        if not check.scalars().first():
            break
        slug = f"{base_slug}-{counter}"
        counter += 1

    new_course = Course(
        title=payload.title,
        slug=slug,
        subtitle=payload.subtitle,
        description=payload.description,
        category_id=payload.category_id,
        instructor_id=current_user.id,
        level=payload.level,
        language=payload.language,
        price=payload.price,
        discounted_price=payload.discounted_price,
        is_free=payload.is_free,
        thumbnail_url=payload.thumbnail_url or "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800",
        preview_video_url=payload.preview_video_url,
        passing_percentage=payload.passing_percentage,
        what_you_will_learn=payload.what_you_will_learn,
        requirements=payload.requirements,
        tags=payload.tags,
        is_published=False
    )
    db.add(new_course)
    await db.commit()
    await db.refresh(new_course)

    return {"message": "Course created successfully", "course_id": new_course.id, "slug": new_course.slug}

@router.put("/courses/{course_id}")
async def update_course(
    course_id: int,
    payload: CourseUpdateRequest,
    current_user: User = Depends(require_role("INSTRUCTOR", "ADMIN")),
    db: AsyncSession = Depends(get_db)
):
    c_res = await db.execute(select(Course).where(Course.id == course_id))
    course = c_res.scalars().first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    if current_user.role != "ADMIN" and course.instructor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to edit this course")

    if payload.title is not None:
        course.title = payload.title
    if payload.subtitle is not None:
        course.subtitle = payload.subtitle
    if payload.description is not None:
        course.description = payload.description
    if payload.category_id is not None:
        course.category_id = payload.category_id
    if payload.level is not None:
        course.level = payload.level
    if payload.language is not None:
        course.language = payload.language
    if payload.price is not None:
        course.price = payload.price
    if payload.discounted_price is not None:
        course.discounted_price = payload.discounted_price
    if payload.is_free is not None:
        course.is_free = payload.is_free
    if payload.is_published is not None:
        course.is_published = payload.is_published
    if payload.thumbnail_url is not None:
        course.thumbnail_url = payload.thumbnail_url
    if payload.preview_video_url is not None:
        course.preview_video_url = payload.preview_video_url
    if payload.passing_percentage is not None:
        course.passing_percentage = payload.passing_percentage
    if payload.what_you_will_learn is not None:
        course.what_you_will_learn = payload.what_you_will_learn
    if payload.requirements is not None:
        course.requirements = payload.requirements
    if payload.tags is not None:
        course.tags = payload.tags

    await db.commit()
    await db.refresh(course)
    return {"message": "Course updated successfully", "course_id": course.id, "slug": course.slug}

@router.delete("/courses/{course_id}")
async def delete_course(
    course_id: int,
    current_user: User = Depends(require_role("INSTRUCTOR", "ADMIN")),
    db: AsyncSession = Depends(get_db)
):
    c_res = await db.execute(select(Course).where(Course.id == course_id))
    course = c_res.scalars().first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    if current_user.role != "ADMIN" and course.instructor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to delete this course")

    await db.delete(course)
    await db.commit()
    return {"message": "Course deleted successfully"}

# ----------------------------------------------------
# 4. SECTION CRUD
# ----------------------------------------------------
@router.post("/courses/{course_id}/sections")
async def add_section(
    course_id: int,
    payload: SectionCreateRequest,
    current_user: User = Depends(require_role("INSTRUCTOR", "ADMIN")),
    db: AsyncSession = Depends(get_db)
):
    c_res = await db.execute(select(Course).where(Course.id == course_id))
    course = c_res.scalars().first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    if current_user.role != "ADMIN" and course.instructor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")

    # If sort_order not provided, put at end
    if not payload.sort_order:
        last_sec = await db.execute(
            select(func.max(CourseSection.sort_order)).where(CourseSection.course_id == course_id)
        )
        max_order = last_sec.scalar() or 0
        sort_order = max_order + 1
    else:
        sort_order = payload.sort_order

    section = CourseSection(
        course_id=course.id,
        title=payload.title,
        sort_order=sort_order
    )
    db.add(section)
    await db.commit()
    await db.refresh(section)
    return {"message": "Section added successfully", "section_id": section.id, "title": section.title, "sort_order": section.sort_order}

@router.put("/sections/{section_id}")
async def update_section(
    section_id: int,
    payload: SectionUpdateRequest,
    current_user: User = Depends(require_role("INSTRUCTOR", "ADMIN")),
    db: AsyncSession = Depends(get_db)
):
    s_res = await db.execute(
        select(CourseSection).where(CourseSection.id == section_id).options(selectinload(CourseSection.course))
    )
    section = s_res.scalars().first()
    if not section:
        raise HTTPException(status_code=404, detail="Section not found")

    if current_user.role != "ADMIN" and section.course.instructor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")

    if payload.title is not None:
        section.title = payload.title
    if payload.sort_order is not None:
        section.sort_order = payload.sort_order

    await db.commit()
    await db.refresh(section)
    return {"message": "Section updated successfully", "section_id": section.id, "title": section.title}

@router.delete("/sections/{section_id}")
async def delete_section(
    section_id: int,
    current_user: User = Depends(require_role("INSTRUCTOR", "ADMIN")),
    db: AsyncSession = Depends(get_db)
):
    s_res = await db.execute(
        select(CourseSection).where(CourseSection.id == section_id).options(selectinload(CourseSection.course))
    )
    section = s_res.scalars().first()
    if not section:
        raise HTTPException(status_code=404, detail="Section not found")

    if current_user.role != "ADMIN" and section.course.instructor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")

    await db.delete(section)
    await db.commit()
    return {"message": "Section deleted successfully"}

# ----------------------------------------------------
# 5. LECTURE CRUD
# ----------------------------------------------------
@router.post("/sections/{section_id}/lectures")
async def add_lecture(
    section_id: int,
    payload: LectureCreateRequest,
    current_user: User = Depends(require_role("INSTRUCTOR", "ADMIN")),
    db: AsyncSession = Depends(get_db)
):
    s_res = await db.execute(
        select(CourseSection).where(CourseSection.id == section_id).options(selectinload(CourseSection.course))
    )
    section = s_res.scalars().first()
    if not section:
        raise HTTPException(status_code=404, detail="Section not found")

    if current_user.role != "ADMIN" and section.course.instructor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")

    yt_id = extract_youtube_id(payload.youtube_video_id) if payload.youtube_video_id else None

    # Calculate sort order
    if not payload.sort_order:
        last_lec = await db.execute(
            select(func.max(Lecture.sort_order)).where(Lecture.section_id == section_id)
        )
        max_order = last_lec.scalar() or 0
        sort_order = max_order + 1
    else:
        sort_order = payload.sort_order

    lecture = Lecture(
        section_id=section.id,
        title=payload.title,
        content_type=payload.content_type,
        video_source_type=payload.video_source_type or ("LOCAL" if payload.hls_playlist_url else "YOUTUBE"),
        youtube_video_id=yt_id,
        hls_playlist_url=payload.hls_playlist_url,
        video_thumbnail_url=payload.video_thumbnail_url,
        video_status="READY",
        video_processing_progress=100,
        video_duration_seconds=(payload.video_duration_seconds or 600) if payload.content_type == "VIDEO" else (payload.video_duration_seconds or 0),
        article_body=payload.article_body,
        resource_url=payload.resource_url,
        is_previewable=payload.is_previewable,
        sort_order=sort_order
    )
    db.add(lecture)
    await db.commit()
    await db.refresh(lecture)
    return {
        "message": "Lecture added successfully",
        "lecture_id": lecture.id,
        "title": lecture.title,
        "video_source_type": lecture.video_source_type,
        "youtube_video_id": lecture.youtube_video_id,
        "hls_playlist_url": lecture.hls_playlist_url,
        "sort_order": lecture.sort_order
    }

@router.put("/lectures/{lecture_id}")
async def update_lecture(
    lecture_id: int,
    payload: LectureUpdateRequest,
    current_user: User = Depends(require_role("INSTRUCTOR", "ADMIN")),
    db: AsyncSession = Depends(get_db)
):
    l_res = await db.execute(
        select(Lecture)
        .where(Lecture.id == lecture_id)
        .options(selectinload(Lecture.section).selectinload(CourseSection.course))
    )
    lecture = l_res.scalars().first()
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")

    if current_user.role != "ADMIN" and lecture.section.course.instructor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")

    if payload.title is not None:
        lecture.title = payload.title
    if payload.content_type is not None:
        lecture.content_type = payload.content_type
    if payload.video_source_type is not None:
        lecture.video_source_type = payload.video_source_type
    if payload.youtube_video_id is not None:
        lecture.youtube_video_id = extract_youtube_id(payload.youtube_video_id)
    if payload.hls_playlist_url is not None:
        lecture.hls_playlist_url = payload.hls_playlist_url
    if payload.video_thumbnail_url is not None:
        lecture.video_thumbnail_url = payload.video_thumbnail_url
    if payload.video_status is not None:
        lecture.video_status = payload.video_status
    if payload.video_duration_seconds is not None:
        lecture.video_duration_seconds = payload.video_duration_seconds
    if payload.article_body is not None:
        lecture.article_body = payload.article_body
    if payload.resource_url is not None:
        lecture.resource_url = payload.resource_url
    if payload.is_previewable is not None:
        lecture.is_previewable = payload.is_previewable
    if payload.sort_order is not None:
        lecture.sort_order = payload.sort_order

    await db.commit()
    await db.refresh(lecture)
    return {"message": "Lecture updated successfully", "lecture_id": lecture.id, "title": lecture.title}

@router.delete("/lectures/{lecture_id}")
async def delete_lecture(
    lecture_id: int,
    current_user: User = Depends(require_role("INSTRUCTOR", "ADMIN")),
    db: AsyncSession = Depends(get_db)
):
    l_res = await db.execute(
        select(Lecture)
        .where(Lecture.id == lecture_id)
        .options(selectinload(Lecture.section).selectinload(CourseSection.course))
    )
    lecture = l_res.scalars().first()
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")

    if current_user.role != "ADMIN" and lecture.section.course.instructor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")

    await db.delete(lecture)
    await db.commit()
    return {"message": "Lecture deleted successfully"}

# ----------------------------------------------------
# 6. VIDEO UPLOAD & TRANSCODING
# ----------------------------------------------------
@router.post("/lectures/{lecture_id}/video-upload", response_model=VideoUploadResponse)
async def upload_lecture_video(
    lecture_id: int,
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    current_user: User = Depends(require_role("INSTRUCTOR", "ADMIN")),
    db: AsyncSession = Depends(get_db)
):
    """
    Accepts raw MP4/MKV/MOV/WebM video, writes to temporary storage,
    and initiates asynchronous HLS transcoding on the campus server.
    """
    l_res = await db.execute(
        select(Lecture)
        .where(Lecture.id == lecture_id)
        .options(selectinload(Lecture.section).selectinload(CourseSection.course))
    )
    lecture = l_res.scalars().first()
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")

    if current_user.role != "ADMIN" and lecture.section.course.instructor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to upload video for this course")

    # Validate file extension
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in [".mp4", ".mkv", ".mov", ".avi", ".webm", ".m4v", ".ts"]:
        raise HTTPException(status_code=400, detail="Invalid video format. Allowed: .mp4, .mkv, .mov, .webm, .avi")

    # Generate unique raw filename
    raw_filename = f"{lecture_id}_raw_{os.urandom(4).hex()}{ext}"
    raw_path = RAW_UPLOADS_DIR / raw_filename

    # Stream write upload to disk
    with open(raw_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    # Set initial state in DB
    lecture.video_source_type = "LOCAL"
    lecture.video_status = "PROCESSING"
    lecture.video_processing_progress = 10
    await db.commit()

    # Trigger background transcoding
    background_tasks.add_task(process_video_hls, lecture_id, str(raw_path))

    return VideoUploadResponse(
        lecture_id=lecture.id,
        video_status="PROCESSING",
        message="Video uploaded successfully. Transcoding started in background."
    )


@router.get("/lectures/{lecture_id}/video-status", response_model=VideoStatusResponse)
async def get_lecture_video_status(
    lecture_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Returns current HLS transcoding status for a lecture.
    """
    l_res = await db.execute(select(Lecture).where(Lecture.id == lecture_id))
    lecture = l_res.scalars().first()
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")

    return VideoStatusResponse(
        lecture_id=lecture.id,
        video_status=getattr(lecture, "video_status", "READY") or "READY",
        video_processing_progress=getattr(lecture, "video_processing_progress", 100) or 100,
        hls_playlist_url=getattr(lecture, "hls_playlist_url", None),
        video_thumbnail_url=getattr(lecture, "video_thumbnail_url", None),
        video_duration_seconds=lecture.video_duration_seconds or 0
    )

# ----------------------------------------------------
# 6. ENROLLED STUDENTS PROGRESS LIST
# ----------------------------------------------------
@router.get("/courses/{course_id}/students", response_model=List[InstructorStudentProgressResponse])
async def get_course_enrolled_students(
    course_id: int,
    current_user: User = Depends(require_role("INSTRUCTOR", "ADMIN")),
    db: AsyncSession = Depends(get_db)
):
    c_res = await db.execute(select(Course).where(Course.id == course_id))
    course = c_res.scalars().first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    if current_user.role != "ADMIN" and course.instructor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")

    enr_res = await db.execute(
        select(Enrollment)
        .where(Enrollment.course_id == course_id)
        .options(selectinload(Enrollment.user))
        .order_by(Enrollment.enrolled_at.desc())
    )
    enrollments = enr_res.scalars().all()

    out = []
    for enr in enrollments:
        # Check if certificate issued
        cert_res = await db.execute(
            select(Certificate).where(
                Certificate.user_id == enr.user_id,
                Certificate.course_id == course_id
            )
        )
        cert = cert_res.scalars().first()

        out.append(
            InstructorStudentProgressResponse(
                enrollment_id=enr.id,
                user_id=enr.user_id,
                full_name=enr.user.full_name if enr.user else "Student",
                email=enr.user.email if enr.user else "",
                is_college_student=enr.user.is_college_student if enr.user else False,
                college_enrollment_no=enr.user.college_enrollment_no if enr.user else None,
                progress_percentage=enr.progress_percentage,
                status=enr.status,
                enrolled_at=enr.enrolled_at,
                has_certificate=bool(cert),
                certificate_hash=cert.verification_hash if cert else None
            )
        )
    return out

# ----------------------------------------------------
# 7. QUIZ CREATION & MANAGEMENT
# ----------------------------------------------------
@router.post("/courses/{course_id}/quiz")
async def create_course_quiz(
    course_id: int,
    payload: QuizCreateRequest,
    current_user: User = Depends(require_role("INSTRUCTOR", "ADMIN")),
    db: AsyncSession = Depends(get_db)
):
    c_res = await db.execute(select(Course).where(Course.id == course_id))
    course = c_res.scalars().first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    if current_user.role != "ADMIN" and course.instructor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")

    quiz = Quiz(
        course_id=course.id,
        lecture_id=payload.lecture_id,
        title=payload.title,
        description=payload.description,
        passing_percentage=payload.passing_percentage,
        time_limit_minutes=payload.time_limit_minutes,
        max_attempts=payload.max_attempts
    )
    db.add(quiz)
    await db.commit()
    await db.refresh(quiz)

    # Add questions
    for q_data in payload.questions:
        question = QuizQuestion(
            quiz_id=quiz.id,
            question_text=q_data.question_text,
            question_type=q_data.question_type,
            points=q_data.points,
            explanation=q_data.explanation,
            sort_order=q_data.sort_order
        )
        db.add(question)
        await db.commit()
        await db.refresh(question)

        for opt in q_data.options:
            option = QuizOption(
                question_id=question.id,
                option_text=opt.get("option_text", ""),
                is_correct=bool(opt.get("is_correct", False))
            )
            db.add(option)
    
    await db.commit()
    return {"message": "Quiz created successfully with questions", "quiz_id": quiz.id}


@router.delete("/quizzes/{quiz_id}")
async def delete_course_quiz(
    quiz_id: int,
    current_user: User = Depends(require_role("INSTRUCTOR", "ADMIN")),
    db: AsyncSession = Depends(get_db)
):
    q_res = await db.execute(
        select(Quiz).where(Quiz.id == quiz_id).options(selectinload(Quiz.course))
    )
    quiz = q_res.scalars().first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found")

    if current_user.role != "ADMIN" and quiz.course.instructor_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")

    await db.delete(quiz)
    await db.commit()
    return {"message": "Quiz deleted successfully"}
