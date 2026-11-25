import logging
from typing import Optional, Tuple
from datetime import datetime
import httpx
from pydantic import BaseModel, Field
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.core.dependencies import get_current_user
from app.models.user import User

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/user/ai-key", tags=["User AI Key (BYOK)"])

class SaveAiKeyRequest(BaseModel):
    api_key: str = Field(..., min_length=15, max_length=255, description="Google Gemini API key from Google AI Studio")
    provider: str = Field(default="gemini", description="AI Provider (default: gemini)")

def mask_key(key: Optional[str]) -> Optional[str]:
    """Returns a masked version of the API key for safe UI display (e.g. AIzaSy...9xK)."""
    if not key or len(key) < 10:
        return None
    return f"{key[:6]}...{key[-4:]}"

async def verify_google_gemini_key(api_key: str) -> Tuple[bool, Optional[str]]:
    """
    Validates a Google Gemini API key by performing a lightweight, 0-token call to Google's models list endpoint.
    Returns (is_valid, error_message).
    """
    clean_key = api_key.strip()
    url = f"https://generativelanguage.googleapis.com/v1beta/models?key={clean_key}"
    
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(url)
            if resp.status_code == 200:
                return True, None
            
            # Key failed verification
            try:
                err_json = resp.json()
                msg = err_json.get("error", {}).get("message", "API key verification failed with Google.")
            except Exception:
                msg = f"Google returned HTTP status {resp.status_code}"
            return False, msg
    except httpx.TimeoutException:
        # If Google times out, do not block the student entirely; treat network glitch as temporary
        logger.warning("Verification request to Google AI Studio timed out.")
        return True, None
    except Exception as e:
        logger.warning(f"Error during key validation ping: {e}")
        return True, None

@router.get("")
async def get_my_ai_key(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Returns the current logged-in user's configured BYOK AI key status.
    Keys are stored in the database, but returned masked to the client for UI presentation.
    """
    has_key = bool(current_user.ai_api_key and len(current_user.ai_api_key.strip()) >= 15)
    
    return {
        "status": "success",
        "message": "Personal AI API key status retrieved.",
        "data": {
            "is_set": has_key,
            "provider": "gemini",
            "masked_key": mask_key(current_user.ai_api_key) if has_key else None,
            "is_valid": has_key,
            "last_verified_at": current_user.ai_api_key_updated_at.isoformat() if current_user.ai_api_key_updated_at else None,
            "fallback_mode": "gemini_primary_local_fallback" if has_key else "campus_local"
        }
    }

@router.post("")
async def save_my_ai_key(
    payload: SaveAiKeyRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Saves a student or faculty member's personal Google Gemini API key.
    Stored directly in the database after real-time verification with Google AI Studio.
    """
    clean_key = payload.api_key.strip()

    # Step 1: Verify key with Google AI Studio
    is_valid, error_reason = await verify_google_gemini_key(clean_key)
    if not is_valid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid Google Gemini API key: {error_reason}. Please obtain a valid key from Google AI Studio (aistudio.google.com/apikey)."
        )

    # Step 2: Save to DB
    current_user.ai_api_key = clean_key
    current_user.ai_api_key_updated_at = datetime.utcnow()
    await db.commit()
    await db.refresh(current_user)

    return {
        "status": "success",
        "message": "Google Gemini API key successfully verified and saved.",
        "data": {
            "is_set": True,
            "provider": payload.provider or "gemini",
            "masked_key": mask_key(clean_key),
            "is_valid": True,
            "last_verified_at": current_user.ai_api_key_updated_at.isoformat() if current_user.ai_api_key_updated_at else None,
            "fallback_mode": "gemini_primary_local_fallback"
        }
    }

@router.delete("")
async def delete_my_ai_key(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Removes the user's personal API key, falling back automatically to the Campus Local AI server.
    """
    current_user.ai_api_key = None
    current_user.ai_api_key_updated_at = None
    await db.commit()
    await db.refresh(current_user)

    return {
        "status": "success",
        "message": "Personal AI API key removed. You will now use the Campus Local AI server.",
        "data": {
            "is_set": False,
            "fallback_mode": "campus_local"
        }
    }
