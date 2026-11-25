import logging
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from pathlib import Path
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from app.core.config import settings
from app.core.database import engine
from app.api.v1.auth import router as auth_router
from app.api.v1.courses import router as courses_router
from app.api.v1.player import router as player_router
from app.api.v1.quizzes import router as quizzes_router
from app.api.v1.payments import router as payments_router
from app.api.v1.certificates import router as certificates_router
from app.api.v1.instructor import router as instructor_router
from app.api.v1.interactive import router as interactive_router
from app.api.v1.user_ai_key import router as user_ai_key_router

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("campus_active_lms")

app = FastAPI(
    title="Campus Active Learning Management System API",
    description="Institutional Udemy-style LMS with PayU monetization, YouTube & HLS campus video streaming, quizzes, and verifiable certificates.",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc"
)

# Static media mount for HLS video segments and thumbnails
media_dir = Path(__file__).resolve().parent.parent / "media"
media_dir.mkdir(parents=True, exist_ok=True)
(media_dir / "hls" / "lectures").mkdir(parents=True, exist_ok=True)
(media_dir / "thumbnails" / "lectures").mkdir(parents=True, exist_ok=True)
(media_dir / "raw").mkdir(parents=True, exist_ok=True)
app.mount("/media", StaticFiles(directory=str(media_dir)), name="media")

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

@app.on_event("startup")
async def on_startup():
    """Ensure database schema is up-to-date with new HLS video streaming columns."""
    try:
        async with engine.begin() as conn:
            columns_to_add = [
                ("video_source_type", "VARCHAR(20) DEFAULT 'YOUTUBE' NOT NULL"),
                ("hls_playlist_url", "VARCHAR(500) NULL"),
                ("video_thumbnail_url", "VARCHAR(500) NULL"),
                ("video_status", "VARCHAR(20) DEFAULT 'READY' NOT NULL"),
                ("video_processing_progress", "INT DEFAULT 100 NOT NULL"),
            ]
            for col_name, col_def in columns_to_add:
                try:
                    await conn.execute(text(f"ALTER TABLE lectures ADD COLUMN {col_name} {col_def}"))
                    logger.info(f"[*] Migrated column {col_name} to lectures table")
                except Exception:
                    pass # Column already exists
    except Exception as e:
        logger.warning(f"Note on database column migration: {e}")

# Register API Routers
app.include_router(auth_router, prefix="/api/v1")
app.include_router(courses_router, prefix="/api/v1")
app.include_router(player_router, prefix="/api/v1")
app.include_router(quizzes_router, prefix="/api/v1")
app.include_router(payments_router, prefix="/api/v1")
app.include_router(certificates_router, prefix="/api/v1")
app.include_router(instructor_router, prefix="/api/v1")
app.include_router(interactive_router, prefix="/api/v1")
app.include_router(user_ai_key_router, prefix="/api/v1")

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
