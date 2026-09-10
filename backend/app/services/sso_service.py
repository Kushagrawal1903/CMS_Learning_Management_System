import jwt
from typing import Optional, Dict, Any
from app.core.config import settings

class SSOService:
    @staticmethod
    def verify_erp_token(token: str) -> Optional[Dict[str, Any]]:
        """
        Decodes and validates a short-lived token signed by the College ERP Backend.
        Expected payload:
        {
            "computer_code": 12345,
            "student_id": 101,
            "full_name": "Rahul Sharma",
            "email": "student@college.edu",
            "enrollment_no": "ENR12345",
            "role": "STUDENT",
            "exp": 1718000000
        }
        """
        try:
            payload = jwt.decode(
                token,
                settings.ERP_SSO_SHARED_SECRET,
                algorithms=["HS256"]
            )
            return payload
        except Exception:
            return None
