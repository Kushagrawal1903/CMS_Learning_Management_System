from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.core.database import get_db
from app.core.security import (
    verify_password,
    get_password_hash,
    create_access_token,
    create_refresh_token,
    decode_refresh_token
)
from app.core.dependencies import get_current_user
from app.models.user import User
from app.schemas.auth import (
    UserRegisterRequest,
    UserLoginRequest,
    TokenResponse,
    RefreshTokenRequest,
    SSOTokenExchangeRequest,
    UserResponse
)
from app.services.sso_service import SSOService

router = APIRouter(prefix="/auth", tags=["Authentication"])

@router.post("/register", response_model=TokenResponse)
async def register_user(payload: UserRegisterRequest, db: AsyncSession = Depends(get_db)):
    # Check if user with email already exists
    existing = await db.execute(select(User).where(User.email == payload.email.lower().strip()))
    if existing.scalars().first():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A user with this email address already exists"
        )
    
    new_user = User(
        email=payload.email.lower().strip(),
        password_hash=get_password_hash(payload.password),
        full_name=payload.full_name.strip(),
        phone=payload.phone,
        role=payload.role if payload.role in ['STUDENT', 'INSTRUCTOR'] else 'STUDENT',
        is_college_student=False
    )
    db.add(new_user)
    try:
        await db.commit()
        await db.refresh(new_user)
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A user with this email address already exists"
        )

    token_data = {"sub": str(new_user.id), "email": new_user.email, "role": new_user.role}
    access_token = create_access_token(token_data)
    refresh_token = create_refresh_token(token_data)

    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        user=UserResponse.model_validate(new_user)
    )

@router.post("/login", response_model=TokenResponse)
async def login_user(payload: UserLoginRequest, db: AsyncSession = Depends(get_db)):
    identifier = (payload.username or payload.email or "").strip()
    if not identifier:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User code or email is required"
        )

    if identifier.isdigit():
        result = await db.execute(
            select(User).where(User.college_computer_code == int(identifier))
        )
    else:
        result = await db.execute(
            select(User).where(User.email == identifier.lower())
        )
    user = result.scalars().first()

    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid user code/email or password"
        )
    
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account has been suspended or deactivated"
        )
    
    token_data = {"sub": str(user.id), "email": user.email, "role": user.role}
    access_token = create_access_token(token_data)
    refresh_token = create_refresh_token(token_data)

    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        user=UserResponse.model_validate(user)
    )

@router.post("/refresh", response_model=TokenResponse)
async def refresh_token(payload: RefreshTokenRequest, db: AsyncSession = Depends(get_db)):
    decoded = decode_refresh_token(payload.refresh_token)
    if not decoded:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired refresh token"
        )
    user_id = decoded.get("sub") or decoded.get("id")
    result = await db.execute(select(User).where(User.id == int(user_id)))
    user = result.scalars().first()
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
    
    token_data = {"sub": str(user.id), "email": user.email, "role": user.role}
    new_access = create_access_token(token_data)
    new_refresh = create_refresh_token(token_data)

    return TokenResponse(
        access_token=new_access,
        refresh_token=new_refresh,
        user=UserResponse.model_validate(user)
    )

@router.get("/me", response_model=UserResponse)
async def get_my_profile(current_user: User = Depends(get_current_user)):
    return UserResponse.model_validate(current_user)

@router.post("/sso/erp", response_model=TokenResponse)
async def sso_erp_exchange(payload: SSOTokenExchangeRequest, db: AsyncSession = Depends(get_db)):
    """
    Validates token signed by College ERP Backend and auto-provisions or retrieves student.
    Handles concurrency and race conditions gracefully.
    """
    sso_data = SSOService.verify_erp_token(payload.token)
    if not sso_data:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid, forged, or expired ERP Single Sign-On token"
        )
    
    comp_code = sso_data.get("computer_code")
    email = (sso_data.get("email") or f"student_{comp_code}@campusactive.edu").lower().strip()
    full_name = (sso_data.get("full_name") or f"College Member {comp_code}").strip()
    enrollment_no = sso_data.get("enrollment_no")
    sso_role = sso_data.get("role") or "STUDENT"

    # Check if user with comp_code (when valid non-zero) or email exists
    lookup_cond = (User.email == email)
    if comp_code is not None and comp_code != 0:
        lookup_cond = (User.college_computer_code == comp_code) | (User.email == email)

    result = await db.execute(select(User).where(lookup_cond))
    user = result.scalars().first()

    if not user:
        # Auto-provision verified college account (Student or Faculty)
        user = User(
            email=email,
            password_hash=get_password_hash("ERP_SSO_AUTO_USER_PWD_!@#"),
            full_name=full_name,
            role=sso_role if sso_role in ['STUDENT', 'INSTRUCTOR', 'ADMIN'] else 'STUDENT',
            is_college_student=True,
            college_computer_code=comp_code if (comp_code is not None and comp_code != 0) else None,
            college_enrollment_no=enrollment_no
        )
        db.add(user)
        try:
            await db.commit()
            await db.refresh(user)
        except IntegrityError:
            # Race condition: another concurrent request already inserted this user
            await db.rollback()
            result = await db.execute(select(User).where(lookup_cond))
            user = result.scalars().first()
            if not user:
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail="Database error during SSO account provisioning"
                )
    else:
        # Update college metadata & role if provided
        user.is_college_student = True
        if sso_role in ['STUDENT', 'INSTRUCTOR', 'ADMIN']:
            user.role = sso_role
        if comp_code:
            user.college_computer_code = comp_code
        if enrollment_no:
            user.college_enrollment_no = enrollment_no
        try:
            await db.commit()
            await db.refresh(user)
        except Exception:
            await db.rollback()

    token_data = {"sub": str(user.id), "email": user.email, "role": user.role}
    access_token = create_access_token(token_data)
    refresh_token = create_refresh_token(token_data)

    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        user=UserResponse.model_validate(user)
    )
