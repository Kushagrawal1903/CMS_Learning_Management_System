from pydantic import BaseModel
from typing import Optional
from datetime import date, datetime

class CertificateResponse(BaseModel):
    id: int
    certificate_no: str
    course_id: int
    course_title: str
    student_name: str
    instructor_name: str
    issue_date: date
    grade_percentage: float
    verification_hash: str
    verification_url: str
    pdf_download_url: str

    class Config:
        from_attributes = True

class PublicCertificateVerifyResponse(BaseModel):
    is_valid: bool
    certificate_no: str
    student_name: str
    course_title: str
    instructor_name: str
    institution_name: str
    issue_date: date
    grade_percentage: float
    verification_hash: str
    status: str = "VERIFIED_AUTHENTIC"
