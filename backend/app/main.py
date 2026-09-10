import logging
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import settings
from app.api.v1.auth import router as auth_router
from app.api.v1.courses import router as courses_router
from app.api.v1.player import router as player_router
from app.api.v1.quizzes import router as quizzes_router
from app.api.v1.payments import router as payments_router
from app.api.v1.certificates import router as certificates_router
from app.api.v1.instructor import router as instructor_router

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("campus_active_lms")

app = FastAPI(
    title="Campus Active Learning Management System API",
    description="Institutional Udemy-style LMS with PayU monetization, YouTube progress tracking, quizzes, and automated verifiable certificates.",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc"
)

# CORS Configuration
# Include wildcard/local network IP support so 172.16.10.89 and any device on the network works
origins = [
    "http://localhost:3002",
    "http://127.0.0.1:3002",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://172.16.10.89:3002",
    "http://172.16.10.89:3000",
    "http://172.16.10.89:8002"
]
origins.extend(settings.cors_origin_list)
# Deduplicate
origins = list(set(origins))

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # Allow all origins during dev / local network testing
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register API Routers
app.include_router(auth_router, prefix="/api/v1")
app.include_router(courses_router, prefix="/api/v1")
app.include_router(player_router, prefix="/api/v1")
app.include_router(quizzes_router, prefix="/api/v1")
app.include_router(payments_router, prefix="/api/v1")
app.include_router(certificates_router, prefix="/api/v1")
app.include_router(instructor_router, prefix="/api/v1")

@app.get("/health", tags=["System"])
async def health_check():
    return {
        "status": "healthy",
        "service": "Campus Active Learning Management System",
        "database": settings.DB_NAME,
        "payu_env": settings.PAYU_ENV,
        "version": "1.0.0"
    }

@app.get("/", tags=["System"])
async def root():
    return {
        "message": "Welcome to Campus Active LMS API",
        "docs": "/docs",
        "health": "/health"
    }
