from sqlalchemy import Column, Integer, String, Boolean, Text, Numeric, TIMESTAMP, ForeignKey, Enum, JSON, func
from sqlalchemy.orm import relationship
from app.core.database import Base

class Course(Base):
    __tablename__ = "courses"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    title = Column(String(255), nullable=False)
    slug = Column(String(255), unique=True, nullable=False, index=True)
    subtitle = Column(String(500), nullable=True)
    description = Column(Text, nullable=True)
    category_id = Column(Integer, ForeignKey("categories.id", ondelete="RESTRICT"), nullable=False, index=True)
    instructor_id = Column(Integer, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    thumbnail_url = Column(String(500), nullable=True)
    preview_video_url = Column(String(500), nullable=True)
    level = Column(Enum('ALL', 'BEGINNER', 'INTERMEDIATE', 'ADVANCED', name="course_level"), default='ALL', nullable=False)
    language = Column(String(50), default='English', nullable=False)
    price = Column(Numeric(10, 2), default=0.00, nullable=False)
    discounted_price = Column(Numeric(10, 2), default=0.00, nullable=False)
    is_free = Column(Boolean, default=False, nullable=False)
    is_published = Column(Boolean, default=True, nullable=False, index=True)
    passing_percentage = Column(Integer, default=70, nullable=False)
    has_certificate = Column(Boolean, default=True, nullable=False)
    what_you_will_learn = Column(JSON, nullable=True)
    requirements = Column(JSON, nullable=True)
    tags = Column(JSON, nullable=True)
    created_at = Column(TIMESTAMP, server_default=func.now())
    updated_at = Column(TIMESTAMP, server_default=func.now(), onupdate=func.now())

    category = relationship("Category", back_populates="courses")
    instructor = relationship("User", back_populates="courses_instructed")
    sections = relationship("CourseSection", back_populates="course", cascade="all, delete-orphan", order_by="CourseSection.sort_order")
    quizzes = relationship("Quiz", back_populates="course", cascade="all, delete-orphan")
    enrollments = relationship("Enrollment", back_populates="course", cascade="all, delete-orphan")
    orders = relationship("Order", back_populates="course", cascade="all, delete-orphan")
    certificates = relationship("Certificate", back_populates="course", cascade="all, delete-orphan")
    reviews = relationship("Review", back_populates="course", cascade="all, delete-orphan")
