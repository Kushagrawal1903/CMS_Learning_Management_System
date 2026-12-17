import os
from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import List

class Settings(BaseSettings):
    # Database (supplied via .env)
    DB_USER: str
    DB_PASSWORD: str
    DB_HOST: str
    DB_PORT: int
    DB_NAME: str

    @property
    def async_database_url(self) -> str:
        return f"mysql+aiomysql://{self.DB_USER}:{self.DB_PASSWORD}@{self.DB_HOST}:{self.DB_PORT}/{self.DB_NAME}?charset=utf8mb4"

    @property
    def sync_database_url(self) -> str:
        return f"mysql+pymysql://{self.DB_USER}:{self.DB_PASSWORD}@{self.DB_HOST}:{self.DB_PORT}/{self.DB_NAME}?charset=utf8mb4"

    # Server & Security
    HOST: str = "0.0.0.0"
    PORT: int = 8002
    ENVIRONMENT: str = "development"
    CORS_ORIGINS: str = "http://localhost:3002,http://127.0.0.1:3002,http://localhost:3000,http://127.0.0.1:3000,http://172.16.10.89:3002,http://172.16.10.89:3000,http://172.16.10.89:8002"

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    # JWT (must be supplied via .env)
    JWT_SECRET: str
    JWT_REFRESH_SECRET: str
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # SSO Bridge (must be supplied via .env)
    ERP_SSO_SHARED_SECRET: str

    # PayU (must be supplied via .env)
    PAYU_MERCHANT_KEY: str = ""
    PAYU_MERCHANT_SALT: str = ""
    PAYU_ENV: str = "test"
    PAYU_BASE_URL: str = "https://test.payu.in/_payment"
    PAYU_SUCCESS_URL: str = "http://localhost:8002/api/v1/payments/payu/callback"
    PAYU_FAILURE_URL: str = "http://localhost:8002/api/v1/payments/payu/callback"
    LMS_FRONTEND_URL: str = "http://localhost:3002/lms"

    # Branding & Certificates
    COLLEGE_NAME: str = "Campus Active Skill Academy"
    INSTITUTION_CREST_TEXT: str = "Campus Active Academic Accreditation"
    CERTIFICATE_VERIFY_BASE_URL: str = "http://localhost:3002/lms/verify"

    # AI & LLM (API key must be supplied via .env)
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"

    # AI Tutor Voice (Edge Neural TTS - consistent Indian accent across all browsers/OS)
    AI_TUTOR_TTS_ENABLED: bool = True
    AI_TUTOR_VOICE_EN: str = "en-IN-NeerjaExpressiveNeural"
    AI_TUTOR_VOICE_HI: str = "hi-IN-SwaraNeural"
    AI_TUTOR_TTS_RATE: str = "+0%"

    model_config = SettingsConfigDict(env_file=os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), ".env"), extra="ignore")

settings = Settings()
