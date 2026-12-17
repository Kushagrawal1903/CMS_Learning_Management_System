import os
from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import List

class Settings(BaseSettings):
    # Database
    DB_USER: str = "root"
    DB_PASSWORD: str = "***REMOVED***"
    DB_HOST: str = "localhost"
    DB_PORT: int = 3306
    DB_NAME: str = "Campus_Active_Learning_Management_System"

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

    # JWT
    JWT_SECRET: str = "***REMOVED***"
    JWT_REFRESH_SECRET: str = "***REMOVED***"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # SSO Bridge
    ERP_SSO_SHARED_SECRET: str = "***REMOVED***"

    # PayU
    PAYU_MERCHANT_KEY: str = "***REMOVED***"
    PAYU_MERCHANT_SALT: str = "***REMOVED***"
    PAYU_ENV: str = "test"
    PAYU_BASE_URL: str = "https://test.payu.in/_payment"
    PAYU_SUCCESS_URL: str = "http://localhost:8002/api/v1/payments/payu/callback"
    PAYU_FAILURE_URL: str = "http://localhost:8002/api/v1/payments/payu/callback"
    LMS_FRONTEND_URL: str = "http://localhost:3002/lms"

    # Branding & Certificates
    COLLEGE_NAME: str = "Campus Active Skill Academy"
    INSTITUTION_CREST_TEXT: str = "Campus Active Academic Accreditation"
    CERTIFICATE_VERIFY_BASE_URL: str = "http://localhost:3002/lms/verify"

    # AI & LLM
    GEMINI_API_KEY: str = "***REMOVED***"
    GEMINI_MODEL: str = "gemini-2.5-flash"

    model_config = SettingsConfigDict(env_file=os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), ".env"), extra="ignore")

settings = Settings()
