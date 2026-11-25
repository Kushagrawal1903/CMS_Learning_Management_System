from sqlalchemy import Column, Integer, String, Boolean, Numeric, TIMESTAMP, ForeignKey, Enum, UniqueConstraint, func
from sqlalchemy.orm import relationship
from app.core.database import Base

class Enrollment(Base):
    __tablename__ = "enrollments"
    __table_args__ = (UniqueConstraint("user_id", "course_id", name="uk_user_course"),)

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    course_id = Column(Integer, ForeignKey("courses.id", ondelete="CASCADE"), nullable=False)
    order_id = Column(Integer, ForeignKey("orders.id", ondelete="SET NULL"), nullable=True)
    enrolled_at = Column(TIMESTAMP, server_default=func.now())
    status = Column(Enum('ACTIVE', 'COMPLETED', 'REVOKED', name="enrollment_status"), default='ACTIVE', nullable=False)
    progress_percentage = Column(Integer, default=0, nullable=False)
    completed_at = Column(TIMESTAMP, nullable=True)

    user = relationship("User", back_populates="enrollments")
    course = relationship("Course", back_populates="enrollments")
    order = relationship("Order", back_populates="enrollment")
    lecture_progress = relationship("LectureProgress", back_populates="enrollment", cascade="all, delete-orphan")
    quiz_attempts = relationship("QuizAttempt", back_populates="enrollment", cascade="all, delete-orphan")
    certificate = relationship("Certificate", back_populates="enrollment", uselist=False, cascade="all, delete-orphan")

class LectureProgress(Base):
    __tablename__ = "lecture_progress"
    __table_args__ = (UniqueConstraint("enrollment_id", "lecture_id", name="uk_enrollment_lecture"),)

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    enrollment_id = Column(Integer, ForeignKey("enrollments.id", ondelete="CASCADE"), nullable=False)
    lecture_id = Column(Integer, ForeignKey("lectures.id", ondelete="CASCADE"), nullable=False)
    is_completed = Column(Boolean, default=False, nullable=False)
    watch_time_seconds = Column(Integer, default=0, nullable=False)
    last_watched_ms = Column(Integer, default=0, nullable=False)
    max_watched_ms = Column(Integer, default=0, nullable=False)
    completion_percentage = Column(Numeric(5, 2), default=0.0, nullable=False)
    total_quizzes_taken = Column(Integer, default=0, nullable=False)
    total_quizzes_passed = Column(Integer, default=0, nullable=False)
    last_watched_at = Column(TIMESTAMP, server_default=func.now(), onupdate=func.now())

    enrollment = relationship("Enrollment", back_populates="lecture_progress")
    lecture = relationship("Lecture", back_populates="progress_records")

class QuizAttempt(Base):
    __tablename__ = "quiz_attempts"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    enrollment_id = Column(Integer, ForeignKey("enrollments.id", ondelete="CASCADE"), nullable=False)
    quiz_id = Column(Integer, ForeignKey("quizzes.id", ondelete="CASCADE"), nullable=False)
    attempt_number = Column(Integer, default=1, nullable=False)
    total_questions = Column(Integer, nullable=False)
    correct_answers = Column(Integer, nullable=False)
    score_percentage = Column(Numeric(5, 2), nullable=False)
    is_passed = Column(Boolean, default=False, nullable=False)
    started_at = Column(TIMESTAMP, server_default=func.now())
    completed_at = Column(TIMESTAMP, nullable=True)

    enrollment = relationship("Enrollment", back_populates="quiz_attempts")
    quiz = relationship("Quiz", back_populates="attempts")
