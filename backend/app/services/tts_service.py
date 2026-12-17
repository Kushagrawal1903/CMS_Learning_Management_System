import asyncio
import base64
import logging
import re
from typing import Dict, Optional

from app.core.config import settings

try:
    import edge_tts
except ImportError:  # pragma: no cover - graceful fallback when edge-tts is absent
    edge_tts = None

logger = logging.getLogger(__name__)

_DEVANAGARI_RE = re.compile(r"[\u0900-\u097F]")
_MARKDOWN_SYMBOLS_RE = re.compile(r"[*_#`~>\[\]]")
_WHITESPACE_RE = re.compile(r"\s+")


def sanitize_tts_text(text: str) -> str:
    """Strips markdown formatting and normalizes whitespace for natural speech synthesis."""
    cleaned = _MARKDOWN_SYMBOLS_RE.sub("", text or "")
    return _WHITESPACE_RE.sub(" ", cleaned).strip()


def resolve_tutor_voice(text: str, language: str = "en") -> str:
    """Selects the configured Indian Hindi or Indian English Edge Neural voice."""
    lang = (language or "en").strip().lower()
    if lang.startswith("hi") or _DEVANAGARI_RE.search(text or ""):
        return settings.AI_TUTOR_VOICE_HI or "hi-IN-SwaraNeural"
    return settings.AI_TUTOR_VOICE_EN or "en-IN-NeerjaExpressiveNeural"


async def _collect_edge_audio(text: str, voice: str, rate: str) -> bytes:
    communicate = edge_tts.Communicate(text=text, voice=voice, rate=rate)
    audio_buffer = bytearray()
    async for chunk in communicate.stream():
        if chunk.get("type") == "audio" and chunk.get("data"):
            audio_buffer.extend(chunk["data"])
    return bytes(audio_buffer)


async def synthesize_tutor_speech(
    text: str,
    language: str = "en",
    timeout_seconds: float = 10.0,
) -> Optional[Dict[str, str]]:
    """
    Synthesizes speech via Edge Neural TTS as base64 MP3.
    Returns None on disabled/missing/failed TTS so callers can fall back to browser TTS.
    """
    if not settings.AI_TUTOR_TTS_ENABLED or edge_tts is None:
        return None

    clean_text = sanitize_tts_text(text)
    if not clean_text:
        return None

    voice = resolve_tutor_voice(clean_text, language)
    rate = settings.AI_TUTOR_TTS_RATE or "+0%"

    try:
        audio_bytes = await asyncio.wait_for(
            _collect_edge_audio(clean_text, voice, rate),
            timeout=timeout_seconds,
        )
        if not audio_bytes:
            logger.warning("Edge TTS returned empty audio for voice=%s", voice)
            return None

        return {
            "audio_base64": base64.b64encode(audio_bytes).decode("ascii"),
            "audio_mime": "audio/mpeg",
            "voice": voice,
        }
    except Exception as exc:
        logger.warning("Edge TTS synthesis failed (falling back to browser TTS): %s", exc)
        return None
