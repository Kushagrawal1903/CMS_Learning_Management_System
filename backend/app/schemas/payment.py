from pydantic import BaseModel
from typing import Optional, Dict, Any
from datetime import datetime

class InitiatePayUCheckoutRequest(BaseModel):
    course_id: int
    coupon_code: Optional[str] = None

class FreeEnrollmentRequest(BaseModel):
    course_id: int

class PayUCheckoutFormResponse(BaseModel):
    action_url: str
    key: str
    txnid: str
    amount: str
    productinfo: str
    firstname: str
    email: str
    phone: str
    surl: str
    furl: str
    hash: str
    udf1: str # course_id
    udf2: str # user_id
    udf3: str # order_no
    udf4: str # is_college_student
    udf5: str # extra

class OrderSummaryResponse(BaseModel):
    id: int
    order_no: str
    course_id: int
    course_title: str
    amount: float
    discount_amount: float
    currency: str
    status: str
    txnid: str
    payment_mode: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True
