from sqlalchemy import Column, Integer, String, Boolean, Text, TIMESTAMP, ForeignKey, Enum, func
from sqlalchemy.orm import relationship
from app.core.database import Base

class Lecture(Base):
    __tablename__ = "lectures"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    section_id = Column(Integer, ForeignKey("course_sections.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    content_type = Column(Enum('VIDEO', 'ARTICLE', 'QUIZ', 'RESOURCE', name="lecture_type"), default='VIDEO', nullable=False)
    video_source_type = Column(String(20), default='YOUTUBE', nullable=False)
    youtube_video_id = Column(String(100), nullable=True)
    hls_playlist_url = Column(String(500), nullable=True)
    video_thumbnail_url = Column(String(500), nullable=True)
    video_status = Column(String(20), default='READY', nullable=False)
    video_processing_progress = Column(Integer, default=100, nullable=False)
    video_duration_seconds = Column(Integer, default=0, nullable=False)
    article_body = Column(Text, nullable=True)
    resource_url = Column(String(500), nullable=True)
    is_previewable = Column(Boolean, default=False, nullable=False)
    sort_order = Column(Integer, default=1, nullable=False)

    # Interactive learning settings
    allow_ai_doubt = Column(Boolean, default=True, nullable=False)
    allow_comments = Column(Boolean, default=True, nullable=False)
    show_checkpoints_to_students = Column(Boolean, default=True, nullable=False)
    randomize_pool = Column(Boolean, default=False, nullable=False)
    questions_per_student = Column(Integer, default=5, nullable=False)
    enable_attendance = Column(Boolean, default=False, nullable=False)
    attendance_threshold_seconds = Column(Integer, default=0, nullable=False)

    created_at = Column(TIMESTAMP, server_default=func.now())

    section = relationship("CourseSection", back_populates="lectures")
    quiz = relationship("Quiz", back_populates="lecture", uselist=False, cascade="all, delete-orphan")
    progress_records = relationship("LectureProgress", back_populates="lecture", cascade="all, delete-orphan")
    interactions = relationship("LectureInteraction", back_populates="lecture", cascade="all, delete-orphan", order_by="LectureInteraction.timestamp_ms")
    transcript = relationship("LectureTranscript", back_populates="lecture", uselist=False, cascade="all, delete-orphan")
    ai_doubts = relationship("LectureAiDoubt", back_populates="lecture", cascade="all, delete-orphan")
    faqs = relationship("LectureFaq", back_populates="lecture", cascade="all, delete-orphan", order_by="LectureFaq.sort_order")
