from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc, or_
from sqlalchemy.orm import selectinload
from typing import Optional, List

from app.core.database import get_db
from app.core.dependencies import get_current_user_optional, get_current_user
from app.models.user import User
from app.models.category import Category
from app.models.course import Course
from app.models.section import CourseSection
from app.models.lecture import Lecture
from app.models.enrollment import Enrollment
from app.models.certificate import Review
from app.schemas.course import (
    CategoryResponse,
    CourseCardResponse,
    CourseDetailResponse,
    SectionSummaryResponse,
    LectureSummaryResponse,
    ReviewResponse
)
from app.schemas.auth import UserResponse

router = APIRouter(prefix="/courses", tags=["Courses Catalog"])

@router.get("/categories", response_model=List[CategoryResponse])
async def list_categories(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Category).order_by(Category.sort_order.asc()))
    categories = result.scalars().all()
    return [CategoryResponse.model_validate(c) for c in categories]

@router.get("", response_model=List[CourseCardResponse])
async def list_courses(
    category_slug: Optional[str] = None,
    level: Optional[str] = None,
    is_free: Optional[bool] = None,
    search: Optional[str] = None,
    db: AsyncSession = Depends(get_db)
):
    query = (
        select(Course)
        .where(Course.is_published == True)
        .options(
            selectinload(Course.category),
            selectinload(Course.instructor),
            selectinload(Course.sections).selectinload(CourseSection.lectures),
            selectinload(Course.reviews)
        )
    )

    if category_slug:
        cat_res = await db.execute(select(Category).where(Category.slug == category_slug))
        cat = cat_res.scalars().first()
        if cat:
            query = query.where(Course.category_id == cat.id)

    if level and level != "ALL":
        query = query.where(Course.level == level)

    if is_free is not None:
        query = query.where(Course.is_free == is_free)

    if search:
        term = f"%{search.strip()}%"
        query = query.where(
            or_(
                Course.title.ilike(term),
                Course.subtitle.ilike(term),
                Course.description.ilike(term)
            )
        )

    result = await db.execute(query.order_by(Course.id.asc()))
    courses = result.scalars().all()

    cards = []
    for c in courses:
        # Calculate rating
        ratings = [r.rating for r in c.reviews]
        avg_rating = round(sum(ratings) / len(ratings), 1) if ratings else 4.8
        rating_count = len(ratings)

        # Calculate lectures and duration
        total_lectures = sum(len(s.lectures) for s in c.sections)
        total_duration = sum(sum(l.video_duration_seconds for l in s.lectures) for s in c.sections) // 60

        cards.append(
            CourseCardResponse(
                id=c.id,
                title=c.title,
                slug=c.slug,
                subtitle=c.subtitle,
                category_id=c.category_id,
                category_name=c.category.name if c.category else None,
                instructor=UserResponse.model_validate(c.instructor) if c.instructor else None,
                thumbnail_url=c.thumbnail_url,
                level=c.level,
                price=float(c.price),
                discounted_price=float(c.discounted_price),
                is_free=c.is_free,
                has_certificate=c.has_certificate,
                rating_avg=avg_rating,
                rating_count=rating_count,
                total_lectures=total_lectures,
                total_duration_minutes=total_duration
            )
        )
    return cards

@router.get("/featured", response_model=List[CourseCardResponse])
async def get_featured_courses(db: AsyncSession = Depends(get_db)):
    # Returns top courses
    return await list_courses(db=db)

@router.get("/{slug_or_id}", response_model=CourseDetailResponse)
async def get_course_detail(
    slug_or_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    query = (
        select(Course)
        .options(
            selectinload(Course.category),
            selectinload(Course.instructor),
            selectinload(Course.sections).selectinload(CourseSection.lectures),
            selectinload(Course.reviews).selectinload(Review.user)
        )
    )

    if slug_or_id.isdigit():
        query = query.where(Course.id == int(slug_or_id))
    else:
        query = query.where(Course.slug == slug_or_id)

    result = await db.execute(query)
    c = result.scalars().first()

    if not c or not c.is_published:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")

    # Check enrollment
    is_enrolled = False
    enrollment_id = None
    progress_pct = 0
    if current_user:
        enr_res = await db.execute(
            select(Enrollment).where(
                Enrollment.user_id == current_user.id,
                Enrollment.course_id == c.id,
                Enrollment.status.in_(["ACTIVE", "COMPLETED"])
            )
        )
        enr = enr_res.scalars().first()
        if enr:
            is_enrolled = True
            enrollment_id = enr.id
            progress_pct = enr.progress_percentage

    # Calculate ratings
    ratings = [r.rating for r in c.reviews]
    avg_rating = round(sum(ratings) / len(ratings), 1) if ratings else 4.8
    rating_count = len(ratings)
    total_lectures = sum(len(s.lectures) for s in c.sections)
    total_duration = sum(sum(l.video_duration_seconds for l in s.lectures) for s in c.sections) // 60

    # Build sections
    sections_out = []
    for s in sorted(c.sections, key=lambda x: x.sort_order):
        lectures_out = []
        for l in sorted(s.lectures, key=lambda x: x.sort_order):
            lectures_out.append(
                LectureSummaryResponse(
                    id=l.id,
                    title=l.title,
                    content_type=l.content_type,
                    video_duration_seconds=l.video_duration_seconds,
                    is_previewable=l.is_previewable,
                    sort_order=l.sort_order
                )
            )
        sections_out.append(
            SectionSummaryResponse(
                id=s.id,
                title=s.title,
                sort_order=s.sort_order,
                lectures=lectures_out
            )
        )

    # Reviews
    reviews_out = []
    for r in c.reviews:
        reviews_out.append(
            ReviewResponse(
                id=r.id,
                rating=r.rating,
                review_text=r.review_text,
                created_at=r.created_at,
                user=UserResponse.model_validate(r.user) if r.user else None
            )
        )

    return CourseDetailResponse(
        id=c.id,
        title=c.title,
        slug=c.slug,
        subtitle=c.subtitle,
        description=c.description,
        category_id=c.category_id,
        category_name=c.category.name if c.category else None,
        instructor=UserResponse.model_validate(c.instructor) if c.instructor else None,
        thumbnail_url=c.thumbnail_url,
        preview_video_url=c.preview_video_url,
        level=c.level,
        language=c.language,
        price=float(c.price),
        discounted_price=float(c.discounted_price),
        is_free=c.is_free,
        passing_percentage=c.passing_percentage,
        has_certificate=c.has_certificate,
        what_you_will_learn=c.what_you_will_learn if isinstance(c.what_you_will_learn, list) else [],
        requirements=c.requirements if isinstance(c.requirements, list) else [],
        tags=c.tags if isinstance(c.tags, list) else [],
        rating_avg=avg_rating,
        rating_count=rating_count,
        total_lectures=total_lectures,
        total_duration_minutes=total_duration,
        sections=sections_out,
        reviews=reviews_out,
        is_enrolled=is_enrolled,
        enrollment_id=enrollment_id,
        progress_percentage=progress_pct
    )

@router.post("/{course_id}/reviews", response_model=ReviewResponse)
async def create_course_review(
    course_id: int,
    rating: int = Query(..., ge=1, le=5),
    comment: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    # Ensure enrolled
    enr_res = await db.execute(
        select(Enrollment).where(
            Enrollment.user_id == current_user.id,
            Enrollment.course_id == course_id
        )
    )
    if not enr_res.scalars().first():
        raise HTTPException(status_code=403, detail="You must be enrolled in the course to leave a review")
    
    # Check existing review
    rev_res = await db.execute(
        select(Review).where(Review.user_id == current_user.id, Review.course_id == course_id)
    )
    existing_rev = rev_res.scalars().first()
    if existing_rev:
        existing_rev.rating = rating
        existing_rev.review_text = comment
        await db.commit()
        await db.refresh(existing_rev)
        return ReviewResponse(
            id=existing_rev.id,
            rating=existing_rev.rating,
            review_text=existing_rev.review_text,
            created_at=existing_rev.created_at,
            user=UserResponse.model_validate(current_user)
        )
    
    new_rev = Review(
        course_id=course_id,
        user_id=current_user.id,
        rating=rating,
        review_text=comment
    )
    db.add(new_rev)
    await db.commit()
    await db.refresh(new_rev)
    return ReviewResponse(
        id=new_rev.id,
        rating=new_rev.rating,
        review_text=new_rev.review_text,
        created_at=new_rev.created_at,
        user=UserResponse.model_validate(current_user)
    )
