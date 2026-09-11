import os
import sys
import shutil
import asyncio
import subprocess
import logging
import json
from pathlib import Path
from typing import Optional, Dict, Any

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update

from app.core.database import AsyncSessionLocal
from app.models.lecture import Lecture

logger = logging.getLogger("campus_active_lms.transcoder")

# Define base media directories
BASE_DIR = Path(__file__).resolve().parent.parent.parent
MEDIA_DIR = BASE_DIR / "media"
RAW_UPLOADS_DIR = MEDIA_DIR / "raw"
HLS_OUTPUT_DIR = MEDIA_DIR / "hls" / "lectures"
THUMBNAILS_DIR = MEDIA_DIR / "thumbnails" / "lectures"

# Ensure directories exist
RAW_UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
HLS_OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
THUMBNAILS_DIR.mkdir(parents=True, exist_ok=True)


def check_ffmpeg_installed() -> bool:
    """Check if ffmpeg is available on the system PATH."""
    try:
        res = subprocess.run(["ffmpeg", "-version"], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        return res.returncode == 0
    except Exception:
        return False


def get_video_metadata(input_file_path: str) -> Dict[str, Any]:
    """Extract duration, resolution, and codecs using ffprobe."""
    try:
        cmd = [
            "ffprobe",
            "-v", "quiet",
            "-print_format", "json",
            "-show_format",
            "-show_streams",
            input_file_path
        ]
        res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        if res.returncode != 0:
            logger.warning(f"ffprobe failed for {input_file_path}: {res.stderr}")
            return {"duration": 0, "width": 1280, "height": 720}

        data = json.loads(res.stdout)
        duration = 0.0
        if "format" in data and "duration" in data["format"]:
            duration = float(data["format"]["duration"])

        width = 1280
        height = 720
        for stream in data.get("streams", []):
            if stream.get("codec_type") == "video":
                width = int(stream.get("width", 1280))
                height = int(stream.get("height", 720))
                break

        return {
            "duration": int(duration),
            "width": width,
            "height": height
        }
    except Exception as e:
        logger.error(f"Error extracting metadata from {input_file_path}: {e}")
        return {"duration": 0, "width": 1280, "height": 720}


async def process_video_hls(lecture_id: int, raw_file_path: str):
    """
    Background Task:
    1. Probe video for duration and dimensions.
    2. Extract a poster thumbnail at 20% timestamp.
    3. Transcode into HLS (.m3u8 + .ts 4-second chunks).
    4. Update database record to 'READY'.
    5. Clean up the raw uploaded video.
    """
    lecture_hls_dir = HLS_OUTPUT_DIR / str(lecture_id)
    # Clean previous output if re-uploading
    if lecture_hls_dir.exists():
        shutil.rmtree(lecture_hls_dir, ignore_errors=True)
    lecture_hls_dir.mkdir(parents=True, exist_ok=True)

    master_playlist_path = lecture_hls_dir / "master.m3u8"
    segment_pattern = lecture_hls_dir / "segment_%03d.ts"
    thumbnail_path = THUMBNAILS_DIR / f"{lecture_id}.jpg"

    async with AsyncSessionLocal() as db:
        try:
            logger.info(f"Starting HLS transcoding for Lecture #{lecture_id} from {raw_file_path}...")
            
            # Step 1: Update status to PROCESSING
            stmt = (
                update(Lecture)
                .where(Lecture.id == lecture_id)
                .values(
                    video_status="PROCESSING",
                    video_processing_progress=10,
                    video_source_type="LOCAL"
                )
            )
            await db.execute(stmt)
            await db.commit()

            if not check_ffmpeg_installed():
                logger.error("FFmpeg is not installed on this system. Cannot transcode video.")
                # Mark as FAILED
                stmt = (
                    update(Lecture)
                    .where(Lecture.id == lecture_id)
                    .values(video_status="FAILED", video_processing_progress=0)
                )
                await db.execute(stmt)
                await db.commit()
                return

            # Step 2: Probe metadata
            meta = get_video_metadata(raw_file_path)
            duration = meta.get("duration", 0)
            ss_time = min(5, max(1, duration // 10))

            # Step 3: Extract thumbnail
            thumb_cmd = [
                "ffmpeg", "-y",
                "-ss", str(ss_time),
                "-i", raw_file_path,
                "-vframes", "1",
                "-q:v", "2",
                "-vf", "scale=640:-1",
                str(thumbnail_path)
            ]
            subprocess.run(thumb_cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)

            # Step 4: Transcode to HLS with low priority (nice / standard)
            # 720p HLS with keyframe every 48 frames (2s at 24fps) and 4-second HLS segments
            hls_cmd = [
                "ffmpeg", "-y",
                "-i", raw_file_path,
                "-vf", "scale=w=1280:h=720:force_original_aspect_ratio=decrease",
                "-c:v", "libx264",
                "-preset", "veryfast",
                "-crf", "22",
                "-g", "48",
                "-keyint_min", "48",
                "-sc_threshold", "0",
                "-c:a", "aac",
                "-b:a", "128k",
                "-ar", "48000",
                "-hls_time", "4",
                "-hls_playlist_type", "vod",
                "-hls_segment_filename", str(segment_pattern),
                str(master_playlist_path)
            ]

            # Run ffmpeg process asynchronously without blocking event loop
            process = await asyncio.create_subprocess_exec(
                *hls_cmd,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE
            )
            
            stdout, stderr = await process.communicate()

            if process.returncode != 0:
                logger.error(f"FFmpeg HLS transcoding failed with code {process.returncode}: {stderr.decode(errors='ignore')}")
                stmt = (
                    update(Lecture)
                    .where(Lecture.id == lecture_id)
                    .values(video_status="FAILED", video_processing_progress=0)
                )
                await db.execute(stmt)
                await db.commit()
                return

            # Step 5: Update DB with successful HLS URLs and duration
            hls_url = f"/media/hls/lectures/{lecture_id}/master.m3u8"
            thumb_url = f"/media/thumbnails/lectures/{lecture_id}.jpg" if thumbnail_path.exists() else None

            stmt = (
                update(Lecture)
                .where(Lecture.id == lecture_id)
                .values(
                    video_source_type="LOCAL",
                    hls_playlist_url=hls_url,
                    video_thumbnail_url=thumb_url,
                    video_duration_seconds=duration,
                    video_status="READY",
                    video_processing_progress=100
                )
            )
            await db.execute(stmt)
            await db.commit()
            logger.info(f"HLS Transcoding completed successfully for Lecture #{lecture_id}!")

            # Step 6: Delete raw file to reclaim storage
            if os.path.exists(raw_file_path):
                os.remove(raw_file_path)

        except Exception as e:
            logger.exception(f"Unexpected error in video transcoding for lecture #{lecture_id}: {e}")
            try:
                stmt = (
                    update(Lecture)
                    .where(Lecture.id == lecture_id)
                    .values(video_status="FAILED", video_processing_progress=0)
                )
                await db.execute(stmt)
                await db.commit()
            except Exception:
                pass
