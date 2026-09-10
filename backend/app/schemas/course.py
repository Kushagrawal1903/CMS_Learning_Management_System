from pydantic import BaseModel
from typing import Optional, List, Any
from datetime import datetime
from app.schemas.auth import UserResponse

class CategoryResponse(BaseModel):
    id: int
    name: str
    slug: str
    icon: Optional[str] = "BookOpen"
    description: Optional[str] = None
    sort_order: int = 0

    class Config:
        from_attributes = True

class LectureSummaryResponse(BaseModel):
    id: int
    title: str
    content_type: str
    video_duration_seconds: int = 0
    is_previewable: bool = False
    sort_order: int = 1

    class Config:
        from_attributes = True

class SectionSummaryResponse(BaseModel):
    id: int
    title: str
    sort_order: int = 1
    lectures: List[LectureSummaryResponse] = []

    class Config:
        from_attributes = True

class ReviewResponse(BaseModel):
    id: int
    rating: int
    review_text: Optional[str] = None
    created_at: Optional[datetime] = None
    user: Optional[UserResponse] = None

    class Config:
        from_attributes = True

class CourseCardResponse(BaseModel):
    id: int
    title: str
    slug: str
    subtitle: Optional[str] = None
    category_id: int
    category_name: Optional[str] = None
    instructor: Optional[UserResponse] = None
    thumbnail_url: Optional[str] = None
    level: str
    price: float
    discounted_price: float
    is_free: bool
    has_certificate: bool
    rating_avg: float = 4.8
    rating_count: int = 0
    total_lectures: int = 0
    total_duration_minutes: int = 0

    class Config:
        from_attributes = True

class CourseDetailResponse(CourseCardResponse):
    description: Optional[str] = None
    preview_video_url: Optional[str] = None
    language: str = "English"
    passing_percentage: int = 70
    what_you_will_learn: Optional[List[str]] = None
    requirements: Optional[List[str]] = None
    tags: Optional[List[str]] = None
    sections: List[SectionSummaryResponse] = []
    reviews: List[ReviewResponse] = []
    is_enrolled: bool = False
    enrollment_id: Optional[int] = None
    progress_percentage: Optional[int] = None

    class Config:
        from_attributes = True
