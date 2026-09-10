from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from typing import List

from app.core.config import settings
from app.core.database import get_db
from app.core.dependencies import get_current_user
from app.models.user import User
from app.models.course import Course
from app.models.certificate import Certificate
from app.schemas.certificate import CertificateResponse, PublicCertificateVerifyResponse
from app.services.certificate_service import CertificateService

router = APIRouter(prefix="/certificates", tags=["Certificates & Verification"])

@router.get("/my", response_model=List[CertificateResponse])
async def get_my_certificates(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    query = (
        select(Certificate)
        .where(Certificate.user_id == current_user.id)
        .options(
            selectinload(Certificate.course).selectinload(Course.instructor),
            selectinload(Certificate.user)
        )
        .order_by(Certificate.created_at.desc())
    )
    result = await db.execute(query)
    certs = result.scalars().all()

    out = []
    for c in certs:
        out.append(
            CertificateResponse(
                id=c.id,
                certificate_no=c.certificate_no,
                course_id=c.course_id,
                course_title=c.course.title if c.course else "Certified Course",
                student_name=c.user.full_name if c.user else "Certified Student",
                instructor_name=c.course.instructor.full_name if (c.course and c.course.instructor) else "Lead Faculty",
                issue_date=c.issue_date,
                grade_percentage=float(c.grade_percentage),
                verification_hash=c.verification_hash,
                verification_url=f"{settings.CERTIFICATE_VERIFY_BASE_URL}/{c.verification_hash}",
                pdf_download_url=f"/api/v1/certificates/{c.verification_hash}/download"
            )
        )
    return out

@router.get("/{verification_hash}/download")
async def download_certificate_pdf(
    verification_hash: str,
    db: AsyncSession = Depends(get_db)
):
    query = (
        select(Certificate)
        .where(Certificate.verification_hash == verification_hash)
        .options(
            selectinload(Certificate.course).selectinload(Course.instructor),
            selectinload(Certificate.user)
        )
    )
    result = await db.execute(query)
    cert = result.scalars().first()

    if not cert:
        raise HTTPException(status_code=404, detail="Certificate not found or invalid token")

    student_name = cert.user.full_name if cert.user else "Certified Scholar"
    course_title = cert.course.title if cert.course else "Academic Course"
    instructor_name = cert.course.instructor.full_name if (cert.course and cert.course.instructor) else "Academic Chair"

    pdf_bytes = CertificateService.generate_certificate_pdf(
        student_name=student_name,
        course_title=course_title,
        instructor_name=instructor_name,
        certificate_no=cert.certificate_no,
        issue_date=cert.issue_date,
        grade_percentage=float(cert.grade_percentage),
        verification_hash=cert.verification_hash
    )

    filename = f"Certificate_{cert.certificate_no}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"'
        }
    )

@router.get("/verify/{verification_hash}", response_model=PublicCertificateVerifyResponse)
async def verify_certificate_public(
    verification_hash: str,
    db: AsyncSession = Depends(get_db)
):
    """
    Public QR Verification Endpoint (Open to employers and LinkedIn recruiters).
    """
    query = (
        select(Certificate)
        .where(Certificate.verification_hash == verification_hash)
        .options(
            selectinload(Certificate.course).selectinload(Course.instructor),
            selectinload(Certificate.user)
        )
    )
    result = await db.execute(query)
    cert = result.scalars().first()

    if not cert:
        raise HTTPException(status_code=404, detail="Certificate is not authentic or has been revoked")

    return PublicCertificateVerifyResponse(
        is_valid=True,
        certificate_no=cert.certificate_no,
        student_name=cert.user.full_name if cert.user else "Verified Student",
        course_title=cert.course.title if cert.course else "Verified Course",
        instructor_name=cert.course.instructor.full_name if (cert.course and cert.course.instructor) else "Lead Faculty",
        institution_name=settings.COLLEGE_NAME,
        issue_date=cert.issue_date,
        grade_percentage=float(cert.grade_percentage),
        verification_hash=cert.verification_hash,
        status="VERIFIED_AUTHENTIC"
    )
