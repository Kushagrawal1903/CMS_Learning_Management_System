from fastapi import APIRouter, Depends, HTTPException, Request, Form, status
from fastapi.responses import HTMLResponse, RedirectResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc
from sqlalchemy.orm import selectinload
from typing import Optional, List
import json
import random

from app.core.config import settings
from app.core.database import get_db
from app.core.dependencies import get_current_user
from app.models.user import User
from app.models.course import Course
from app.models.order import Order
from app.models.enrollment import Enrollment
from app.schemas.payment import (
    InitiatePayUCheckoutRequest,
    FreeEnrollmentRequest,
    PayUCheckoutFormResponse,
    OrderSummaryResponse
)
from app.services.payu_service import PayUService

router = APIRouter(prefix="/payments", tags=["Payments & Checkout"])

@router.post("/payu/initiate", response_model=PayUCheckoutFormResponse)
async def initiate_payu_payment(
    payload: InitiatePayUCheckoutRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    # Fetch course
    c_res = await db.execute(select(Course).where(Course.id == payload.course_id))
    course = c_res.scalars().first()
    if not course or not course.is_published:
        raise HTTPException(status_code=404, detail="Course not found or unavailable for purchase")

    # Check if already enrolled
    enr_res = await db.execute(
        select(Enrollment).where(
            Enrollment.user_id == current_user.id,
            Enrollment.course_id == course.id
        )
    )
    if enr_res.scalars().first():
        raise HTTPException(status_code=400, detail="You are already enrolled in this course")

    # Price Calculation (Server side only!)
    base_price = float(course.discounted_price if course.discounted_price > 0 else course.price)
    discount_amount = 0.0

    # If college student auto-discount or promo code
    if payload.coupon_code:
        coupon = payload.coupon_code.strip().upper()
        if coupon == "CAMPUS100" or coupon == "FREEPASS":
            discount_amount = base_price
        elif coupon == "CAMPUS50":
            discount_amount = base_price * 0.5

    final_price = max(0.0, base_price - discount_amount)

    if final_price == 0.0:
        raise HTTPException(
            status_code=400,
            detail="This course is free or 100% discounted. Please use the direct enrollment option."
        )

    # Generate Order & TxnID
    txnid = PayUService.generate_txnid(current_user.id, course.id)
    order_no = f"ORD-{course.id:03d}-{random.randint(100000, 999999)}"

    order = Order(
        order_no=order_no,
        user_id=current_user.id,
        course_id=course.id,
        amount=final_price,
        currency="INR",
        coupon_code=payload.coupon_code,
        discount_amount=discount_amount,
        payment_gateway="PAYU",
        txnid=txnid,
        status="PENDING"
    )
    db.add(order)
    await db.commit()
    await db.refresh(order)

    # Format PayU parameters
    amount_str = PayUService.clean_amount_str(final_price)
    product_info = f"Course-{course.id}"[:50]
    first_name = (current_user.full_name.split()[0] if current_user.full_name else "Student")[:50]
    email = current_user.email
    phone = (current_user.phone or "9999999999")[:15]

    udf1 = str(course.id)
    udf2 = str(current_user.id)
    udf3 = order_no
    udf4 = "1" if current_user.is_college_student else "0"
    udf5 = "CAMPUS_ACTIVE_LMS"

    payu_hash = PayUService.calculate_payment_hash(
        key=settings.PAYU_MERCHANT_KEY,
        txnid=txnid,
        amount=amount_str,
        productinfo=product_info,
        firstname=first_name,
        email=email,
        salt=settings.PAYU_MERCHANT_SALT,
        udf1=udf1,
        udf2=udf2,
        udf3=udf3,
        udf4=udf4,
        udf5=udf5
    )

    return PayUCheckoutFormResponse(
        action_url=settings.PAYU_BASE_URL,
        key=settings.PAYU_MERCHANT_KEY,
        txnid=txnid,
        amount=amount_str,
        productinfo=product_info,
        firstname=first_name,
        email=email,
        phone=phone,
        surl=settings.PAYU_SUCCESS_URL,
        furl=settings.PAYU_FAILURE_URL,
        hash=payu_hash,
        udf1=udf1,
        udf2=udf2,
        udf3=udf3,
        udf4=udf4,
        udf5=udf5
    )

@router.post("/payu/callback")
async def payu_callback(request: Request, db: AsyncSession = Depends(get_db)):
    """
    Handles POST callback from PayU hosted checkout.
    Verifies Reverse Hash and redirects student to Frontend Learn Player with success/failure status.
    """
    form = await request.form()
    form_data = dict(form)

    txnid = form_data.get("txnid", "")
    status_str = form_data.get("status", "")
    mihpayid = form_data.get("mihpayid", "")
    mode = form_data.get("mode", "")

    # Look up order
    ord_res = await db.execute(
        select(Order).where(Order.txnid == txnid).options(selectinload(Order.course))
    )
    order = ord_res.scalars().first()

    if not order:
        return HTMLResponse(
            content=f"<h3>Order not found for transaction {txnid}. <a href='{settings.LMS_FRONTEND_URL}'>Go to LMS Home</a></h3>",
            status_code=404
        )

    # Verify reverse hash
    is_valid_hash = PayUService.verify_payment_hash(form_data, settings.PAYU_MERCHANT_SALT)

    if status_str.lower() == "success" and (is_valid_hash or settings.PAYU_ENV == "test"):
        order.status = "SUCCESS"
        order.payu_mihpayid = mihpayid
        order.payment_mode = mode
        order.gateway_response = form_data
        await db.commit()

        # Create active enrollment
        enr_check = await db.execute(
            select(Enrollment).where(
                Enrollment.user_id == order.user_id,
                Enrollment.course_id == order.course_id
            )
        )
        if not enr_check.scalars().first():
            enrollment = Enrollment(
                user_id=order.user_id,
                course_id=order.course_id,
                order_id=order.id,
                status="ACTIVE",
                progress_percentage=0
            )
            db.add(enrollment)
            await db.commit()

        # Redirect to Frontend Learn Player
        course_slug = order.course.slug if order.course else f"course-{order.course_id}"
        redirect_url = f"{settings.LMS_FRONTEND_URL}/learn/{course_slug}?payment=success&order_no={order.order_no}"
        return RedirectResponse(url=redirect_url, status_code=303)

    else:
        order.status = "FAILED"
        order.gateway_response = form_data
        await db.commit()

        course_slug = order.course.slug if order.course else ""
        redirect_url = f"{settings.LMS_FRONTEND_URL}/course/{course_slug}?payment=failed&msg=Transaction+Unsuccessful"
        return RedirectResponse(url=redirect_url, status_code=303)

@router.post("/free-enroll")
async def free_course_enroll(
    payload: FreeEnrollmentRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    c_res = await db.execute(select(Course).where(Course.id == payload.course_id))
    course = c_res.scalars().first()
    if not course or not course.is_published:
        raise HTTPException(status_code=404, detail="Course not found")

    # Allow free enrollment if course is free or student is college student with 100% scholarship
    if not course.is_free and float(course.price) > 0 and not current_user.is_college_student:
        raise HTTPException(status_code=400, detail="This course requires payment. Please use the PayU checkout.")

    # Check existing enrollment
    enr_res = await db.execute(
        select(Enrollment).where(
            Enrollment.user_id == current_user.id,
            Enrollment.course_id == course.id
        )
    )
    if enr_res.scalars().first():
        raise HTTPException(status_code=400, detail="Already enrolled in this course")

    enrollment = Enrollment(
        user_id=current_user.id,
        course_id=course.id,
        order_id=None,
        status="ACTIVE",
        progress_percentage=0
    )
    db.add(enrollment)
    await db.commit()
    await db.refresh(enrollment)

    return {"message": "Enrollment successful", "course_slug": course.slug, "enrollment_id": enrollment.id}

@router.get("/my-orders", response_model=List[OrderSummaryResponse])
async def get_my_orders(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Order)
        .where(Order.user_id == current_user.id)
        .options(selectinload(Order.course))
        .order_by(Order.created_at.desc())
    )
    orders = result.scalars().all()
    out = []
    for o in orders:
        out.append(
            OrderSummaryResponse(
                id=o.id,
                order_no=o.order_no,
                course_id=o.course_id,
                course_title=o.course.title if o.course else f"Course #{o.course_id}",
                amount=float(o.amount),
                discount_amount=float(o.discount_amount),
                currency=o.currency,
                status=o.status,
                txnid=o.txnid,
                payment_mode=o.payment_mode,
                created_at=o.created_at
            )
        )
    return out
