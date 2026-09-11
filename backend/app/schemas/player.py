from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime

class LectureProgressHeartbeatRequest(BaseModel):
    lecture_id: int
    watch_time_seconds: int
    is_completed: Optional[bool] = None

class LectureProgressResponse(BaseModel):
    lecture_id: int
    is_completed: bool
    watch_time_seconds: int
    course_progress_percentage: int
    is_course_completed: bool

class PlayerLectureDetail(BaseModel):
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
    sort_order: int
    is_completed: bool = False
    watch_time_seconds: int = 0
    quiz_id: Optional[int] = None

class PlayerSectionDetail(BaseModel):
    id: int
    title: str
    sort_order: int
    lectures: List[PlayerLectureDetail] = []

class EnrolledCoursePlayerResponse(BaseModel):
    course_id: int
    title: str
    slug: str
    thumbnail_url: Optional[str] = None
    instructor_name: str
    progress_percentage: int
    is_completed: bool
    has_certificate: bool
    certificate_no: Optional[str] = None
    certificate_hash: Optional[str] = None
    sections: List[PlayerSectionDetail] = []
    current_lecture_id: Optional[int] = None

class EnrolledCourseCardResponse(BaseModel):
    enrollment_id: int
    course_id: int
    title: str
    slug: str
    thumbnail_url: Optional[str] = None
    instructor_name: str
    progress_percentage: int
    status: str
    enrolled_at: datetime
    has_certificate: bool
    certificate_hash: Optional[str] = None
    last_lecture_title: Optional[str] = None
