from pydantic import BaseModel, Field
from typing import Optional, List, Any
from datetime import datetime

class CourseCreateRequest(BaseModel):
    title: str = Field(..., min_length=3)
    subtitle: Optional[str] = None
    description: Optional[str] = None
    category_id: int
    level: str = "ALL"
    language: str = "English"
    price: float = 0.0
    discounted_price: float = 0.0
    is_free: bool = False
    thumbnail_url: Optional[str] = None
    preview_video_url: Optional[str] = None
    passing_percentage: int = 70
    what_you_will_learn: Optional[List[str]] = []
    requirements: Optional[List[str]] = []
    tags: Optional[List[str]] = []

class CourseUpdateRequest(BaseModel):
    title: Optional[str] = None
    subtitle: Optional[str] = None
    description: Optional[str] = None
    category_id: Optional[int] = None
    level: Optional[str] = None
    language: Optional[str] = None
    price: Optional[float] = None
    discounted_price: Optional[float] = None
    is_free: Optional[bool] = None
    is_published: Optional[bool] = None
    thumbnail_url: Optional[str] = None
    preview_video_url: Optional[str] = None
    passing_percentage: Optional[int] = None
    what_you_will_learn: Optional[List[str]] = None
    requirements: Optional[List[str]] = None
    tags: Optional[List[str]] = None

class SectionCreateRequest(BaseModel):
    title: str = Field(..., min_length=2)
    sort_order: Optional[int] = 1

class SectionUpdateRequest(BaseModel):
    title: Optional[str] = None
    sort_order: Optional[int] = None

class LectureCreateRequest(BaseModel):
    title: str = Field(..., min_length=2)
    content_type: str = "VIDEO"
    video_source_type: Optional[str] = "YOUTUBE"
    youtube_video_id: Optional[str] = None
    hls_playlist_url: Optional[str] = None
    video_thumbnail_url: Optional[str] = None
    video_duration_seconds: Optional[int] = 0
    article_body: Optional[str] = None
    resource_url: Optional[str] = None
    is_previewable: bool = False
    sort_order: Optional[int] = 1

class LectureUpdateRequest(BaseModel):
    title: Optional[str] = None
    content_type: Optional[str] = None
    video_source_type: Optional[str] = None
    youtube_video_id: Optional[str] = None
    hls_playlist_url: Optional[str] = None
    video_thumbnail_url: Optional[str] = None
    video_status: Optional[str] = None
    video_duration_seconds: Optional[int] = None
    article_body: Optional[str] = None
    resource_url: Optional[str] = None
    is_previewable: Optional[bool] = None
    sort_order: Optional[int] = None

class VideoUploadResponse(BaseModel):
    lecture_id: int
    video_status: str
    message: str

class VideoStatusResponse(BaseModel):
    lecture_id: int
    video_status: str
    video_processing_progress: int
    hls_playlist_url: Optional[str] = None
    video_thumbnail_url: Optional[str] = None
    video_duration_seconds: int = 0

class QuizQuestionCreate(BaseModel):
    question_text: str
    question_type: str = "MCQ_SINGLE"
    points: int = 1
    explanation: Optional[str] = None
    sort_order: int = 1
    options: List[dict] # [{option_text: str, is_correct: bool}]

class QuizCreateRequest(BaseModel):
    title: str
    description: Optional[str] = None
    passing_percentage: int = 70
    time_limit_minutes: int = 15
    max_attempts: int = 5
    lecture_id: Optional[int] = None
    questions: List[QuizQuestionCreate] = []

class InstructorLectureDetail(BaseModel):
    id: int
    section_id: int
    title: str
    content_type: str
    video_source_type: str = "YOUTUBE"
    youtube_video_id: Optional[str] = None
    hls_playlist_url: Optional[str] = None
    video_thumbnail_url: Optional[str] = None
    video_status: str = "READY"
    video_processing_progress: int = 100
    video_duration_seconds: int = 0
    article_body: Optional[str] = None
    resource_url: Optional[str] = None
    is_previewable: bool = False
    sort_order: int = 1
    created_at: Optional[datetime] = None

class InstructorSectionDetail(BaseModel):
    id: int
    course_id: int
    title: str
    sort_order: int
    lectures: List[Any] = []

class InstructorCourseCardResponse(BaseModel):
    id: int
    title: str
    slug: str
    subtitle: Optional[str] = None
    category_id: int
    category_name: Optional[str] = None
    level: str
    price: float
    discounted_price: float
    is_free: bool
    is_published: bool
    thumbnail_url: Optional[str] = None
    total_students: int = 0
    total_sections: int = 0
    total_lectures: int = 0
    total_revenue: float = 0.0
    created_at: Optional[datetime] = None

class InstructorStudentProgressResponse(BaseModel):
    enrollment_id: int
    user_id: int
    full_name: str
    email: str
    is_college_student: bool
    college_enrollment_no: Optional[str] = None
    progress_percentage: int
    status: str
    enrolled_at: datetime
    has_certificate: bool
    certificate_hash: Optional[str] = None

class InstructorStatsSummary(BaseModel):
    total_courses: int
    total_students: int
    total_lectures: int
    total_revenue: float
