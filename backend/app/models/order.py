from sqlalchemy import Column, Integer, String, Numeric, TIMESTAMP, ForeignKey, Enum, JSON, func
from sqlalchemy.orm import relationship
from app.core.database import Base

class Order(Base):
    __tablename__ = "orders"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    order_no = Column(String(50), unique=True, nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    course_id = Column(Integer, ForeignKey("courses.id", ondelete="RESTRICT"), nullable=False)
    amount = Column(Numeric(10, 2), nullable=False)
    currency = Column(String(10), default="INR", nullable=False)
    coupon_code = Column(String(50), nullable=True)
    discount_amount = Column(Numeric(10, 2), default=0.00, nullable=False)
    payment_gateway = Column(String(30), default="PAYU", nullable=False)
    txnid = Column(String(50), unique=True, nullable=False, index=True)
    payu_mihpayid = Column(String(100), nullable=True)
    status = Column(Enum('PENDING', 'SUCCESS', 'FAILED', 'REFUNDED', name="order_status"), default='PENDING', nullable=False, index=True)
    payment_mode = Column(String(50), nullable=True)
    gateway_response = Column(JSON, nullable=True)
    created_at = Column(TIMESTAMP, server_default=func.now())
    updated_at = Column(TIMESTAMP, server_default=func.now(), onupdate=func.now())

    user = relationship("User", back_populates="orders")
    course = relationship("Course", back_populates="orders")
    enrollment = relationship("Enrollment", back_populates="order", uselist=False)
