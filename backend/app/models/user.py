from sqlalchemy import Column, Integer, String, Boolean, Text, TIMESTAMP, Enum, func
from sqlalchemy.orm import relationship
from app.core.database import Base

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    email = Column(String(255), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    full_name = Column(String(150), nullable=False)
    role = Column(Enum('STUDENT', 'INSTRUCTOR', 'ADMIN', name="user_role"), nullable=False, default='STUDENT')
    avatar_url = Column(String(500), nullable=True)
    headline = Column(String(255), nullable=True)
    bio = Column(Text, nullable=True)
    phone = Column(String(20), nullable=True)
    is_college_student = Column(Boolean, default=False, nullable=False)
    college_computer_code = Column(Integer, nullable=True, index=True)
    college_enrollment_no = Column(String(50), nullable=True)
    ai_api_key = Column(String(255), nullable=True)
    ai_api_key_updated_at = Column(TIMESTAMP, nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(TIMESTAMP, server_default=func.now())
    updated_at = Column(TIMESTAMP, server_default=func.now(), onupdate=func.now())

    courses_instructed = relationship("Course", back_populates="instructor", cascade="all, delete-orphan")
    enrollments = relationship("Enrollment", back_populates="user", cascade="all, delete-orphan")
    orders = relationship("Order", back_populates="user", cascade="all, delete-orphan")
    certificates = relationship("Certificate", back_populates="user", cascade="all, delete-orphan")
    reviews = relationship("Review", back_populates="user", cascade="all, delete-orphan")
