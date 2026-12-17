import hashlib
import io
import secrets
import qrcode
from datetime import date, datetime
from reportlab.lib.pagesizes import landscape, A4
from reportlab.lib import colors
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

from app.core.config import settings

class CertificateService:
    @staticmethod
    def generate_verification_hash(user_id: int, course_id: int, cert_no: str) -> str:
        raw = f"{user_id}_{course_id}_{cert_no}_campus_active_secret_salt"
        return hashlib.sha256(raw.encode('utf-8')).hexdigest()[:32]

    @staticmethod
    def generate_certificate_pdf(
        student_name: str,
        course_title: str,
        instructor_name: str,
        certificate_no: str,
        issue_date: date,
        grade_percentage: float,
        verification_hash: str
    ) -> bytes:
        """
        Generates an elegant, high-resolution landscape PDF certificate with QR code embed.
        """
        buffer = io.BytesIO()
        c = canvas.Canvas(buffer, pagesize=landscape(A4))
        width, height = landscape(A4)

        # 1. Background & Multi-layered Borders
        c.setFillColor(colors.HexColor("#FCFCFD"))
        c.rect(0, 0, width, height, fill=1, stroke=0)

        # Outer Royal Gold/Navy Border
        c.setStrokeColor(colors.HexColor("#993318")) # Institutional Terracotta / Burgundy
        c.setLineWidth(5)
        c.rect(20, 20, width - 40, height - 40)

        # Inner Thin Gold Accent Border
        c.setStrokeColor(colors.HexColor("#D97706")) # Amber / Gold
        c.setLineWidth(1.5)
        c.rect(26, 26, width - 52, height - 52)

        # 2. Header / Crest / Academy Title
        c.setFillColor(colors.HexColor("#993318"))
        c.setFont("Helvetica-Bold", 14)
        c.drawCentredString(width / 2.0, height - 60, settings.COLLEGE_NAME.upper())

        c.setFillColor(colors.HexColor("#64748B"))
        c.setFont("Helvetica", 9)
        c.drawCentredString(width / 2.0, height - 74, "ACADEMIC COUNCIL & DIGITAL LEARNING INITIATIVE")

        # 3. Main Title
        c.setFillColor(colors.HexColor("#0F172A"))
        c.setFont("Helvetica-Bold", 28)
        c.drawCentredString(width / 2.0, height - 120, "CERTIFICATE OF COMPLETION")

        c.setStrokeColor(colors.HexColor("#D97706"))
        c.setLineWidth(2)
        c.line(width / 2.0 - 100, height - 128, width / 2.0 + 100, height - 128)

        # 4. Presentation statement
        c.setFillColor(colors.HexColor("#475569"))
        c.setFont("Helvetica", 12)
        c.drawCentredString(width / 2.0, height - 155, "This is proudly presented to")

        # 5. Student Name
        c.setFillColor(colors.HexColor("#993318"))
        c.setFont("Helvetica-Bold", 24)
        c.drawCentredString(width / 2.0, height - 190, student_name)

        c.setStrokeColor(colors.HexColor("#CBD5E1"))
        c.setLineWidth(0.75)
        c.line(width / 2.0 - 150, height - 198, width / 2.0 + 150, height - 198)

        # 6. Course Achievement description
        c.setFillColor(colors.HexColor("#334155"))
        c.setFont("Helvetica", 11)
        c.drawCentredString(width / 2.0, height - 225, "for successfully completing all lectures, practical modules, and passing the final assessment for:")

        c.setFillColor(colors.HexColor("#0F172A"))
        c.setFont("Helvetica-Bold", 16)
        c.drawCentredString(width / 2.0, height - 250, course_title)

        # Grade & Score
        c.setFillColor(colors.HexColor("#059669"))
        c.setFont("Helvetica-Bold", 10)
        c.drawCentredString(width / 2.0, height - 270, f"Final Assessment Score: {grade_percentage:.1f}% (Honors Distinction)")

        # 7. QR Code Generation for Verification
        verify_url = f"{settings.CERTIFICATE_VERIFY_BASE_URL}/{verification_hash}"
        qr = qrcode.QRCode(
            version=1,
            error_correction=qrcode.constants.ERROR_CORRECT_M,
            box_size=4,
            border=1
        )
        qr.add_data(verify_url)
        qr.make(fit=True)
        qr_img = qr.make_image(fill_color="#0F172A", back_color="white")

        qr_buffer = io.BytesIO()
        qr_img.get_image().save(qr_buffer, format="PNG")
        qr_buffer.seek(0)
        
        # Draw QR Code on Left Bottom
        c.drawImage(
            ImageReader(qr_buffer),
            60,
            50,
            width=70,
            height=70
        )
        c.setFillColor(colors.HexColor("#64748B"))
        c.setFont("Helvetica", 7)
        c.drawString(60, 40, "Scan to Verify Authenticity")

        # 8. Certificate Details (Center-Left)
        c.setFillColor(colors.HexColor("#64748B"))
        c.setFont("Helvetica", 8)
        c.drawString(145, 95, f"Certificate ID: {certificate_no}")
        c.drawString(145, 80, f"Issue Date: {issue_date.strftime('%B %d, %Y')}")
        c.drawString(145, 65, f"Verify Online: {settings.CERTIFICATE_VERIFY_BASE_URL}/{verification_hash[:10]}...")

        # 9. Instructor & Director Signatures (Right Bottom)
        # Instructor Signature Line
        c.setStrokeColor(colors.HexColor("#94A3B8"))
        c.setLineWidth(1)
        c.line(width - 340, 75, width - 200, 75)
        c.setFillColor(colors.HexColor("#0F172A"))
        c.setFont("Helvetica-Bold", 9)
        c.drawCentredString(width - 270, 62, instructor_name)
        c.setFillColor(colors.HexColor("#64748B"))
        c.setFont("Helvetica", 8)
        c.drawCentredString(width - 270, 50, "Lead Course Instructor")

        # Academic Director Signature Line
        c.line(width - 180, 75, width - 60, 75)
        c.setFillColor(colors.HexColor("#0F172A"))
        c.setFont("Helvetica-Bold", 9)
        c.drawCentredString(width - 120, 62, "Academic Director")
        c.setFillColor(colors.HexColor("#64748B"))
        c.setFont("Helvetica", 8)
        c.drawCentredString(width - 120, 50, "Campus Active Skill Academy")

        c.showPage()
        c.save()

        buffer.seek(0)
        return buffer.getvalue()

    @staticmethod
    async def ensure_certificate_for_enrollment(
        db,
        enrollment,
        user_id: int,
        course_id: int,
        grade_percentage: float = 100.0,
    ):
        """Idempotently creates a Certificate row for an enrollment if one does not exist."""
        from sqlalchemy import select
        from app.models.certificate import Certificate

        existing_res = await db.execute(
            select(Certificate).where(Certificate.enrollment_id == enrollment.id)
        )
        existing = existing_res.scalars().first()
        if existing:
            return existing

        cert_no = f"CA-LMS-{course_id:03d}-{secrets.token_hex(3).upper()}"
        verif_hash = CertificateService.generate_verification_hash(user_id, course_id, cert_no)
        new_cert = Certificate(
            certificate_no=cert_no,
            enrollment_id=enrollment.id,
            user_id=user_id,
            course_id=course_id,
            issue_date=date.today(),
            grade_percentage=grade_percentage,
            verification_hash=verif_hash,
            pdf_url=f"/api/v1/certificates/{verif_hash}/download",
        )
        db.add(new_cert)
        if enrollment.status != "COMPLETED":
            enrollment.status = "COMPLETED"
        if not enrollment.completed_at:
            enrollment.completed_at = datetime.utcnow()
        await db.commit()
        await db.refresh(new_cert)
        return new_cert
