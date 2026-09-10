from sqlalchemy import Column, Integer, String, Date, Numeric, TIMESTAMP, ForeignKey, func
from sqlalchemy.orm import relationship
from app.core.database import Base

class Certificate(Base):
    __tablename__ = "certificates"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    certificate_no = Column(String(60), unique=True, nullable=False, index=True)
    enrollment_id = Column(Integer, ForeignKey("enrollments.id", ondelete="CASCADE"), unique=True, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    course_id = Column(Integer, ForeignKey("courses.id", ondelete="CASCADE"), nullable=False, index=True)
    issue_date = Column(Date, nullable=False)
    grade_percentage = Column(Numeric(5, 2), default=100.00, nullable=False)
    verification_hash = Column(String(100), unique=True, nullable=False, index=True)
    pdf_url = Column(String(500), nullable=True)
    created_at = Column(TIMESTAMP, server_default=func.now())

    enrollment = relationship("Enrollment", back_populates="certificate")
    user = relationship("User", back_populates="certificates")
    course = relationship("Course", back_populates="certificates")

class Review(Base):
    __tablename__ = "reviews"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    course_id = Column(Integer, ForeignKey("courses.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    rating = Column(Integer, nullable=False)
    review_text = Column(String(1000), nullable=True)
    created_at = Column(TIMESTAMP, server_default=func.now())

    course = relationship("Course", back_populates="reviews")
    user = relationship("User", back_populates="reviews")
