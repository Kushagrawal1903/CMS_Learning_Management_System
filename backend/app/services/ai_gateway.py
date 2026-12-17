import json
import logging
import time
import re
import httpx
from typing import Dict, Any, List, Optional
from app.core.config import settings

logger = logging.getLogger(__name__)

class LearningAiGateway:
    def __init__(self):
        self.gemini_key = settings.GEMINI_API_KEY
        self.model = settings.GEMINI_MODEL or "gemini-2.5-flash"

    async def generate_text(
        self,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.4,
        max_tokens: int = 2000,
        timeout: float = 45.0,
        api_key: Optional[str] = None
    ) -> Dict[str, Any]:
        start_time = time.time()
        active_key = api_key.strip() if api_key and len(api_key.strip()) >= 15 else self.gemini_key
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent?key={active_key}"
        
        payload = {
            "contents": [
                {
                    "role": "user",
                    "parts": [
                        {"text": f"{system_prompt}\n\nTask:\n{user_prompt}"}
                    ]
                }
            ],
            "generationConfig": {
                "temperature": temperature,
                "maxOutputTokens": max_tokens
            }
        }

        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                res = await client.post(url, json=payload)
                if res.status_code == 200:
                    data = res.json()
                    candidates = data.get("candidates", [])
                    if candidates:
                        parts = candidates[0].get("content", {}).get("parts", [])
                        text = "".join([p.get("text", "") for p in parts])
                        latency_ms = int((time.time() - start_time) * 1000)
                        return {
                            "text": text,
                            "provider": "gemini",
                            "model": self.model,
                            "latency_ms": latency_ms
                        }
                    else:
                        raise Exception("Empty candidates from Gemini API")
                else:
                    raise Exception(f"Gemini API returned status {res.status_code}: {res.text}")
        except Exception as e:
            logger.warning(f"[AI Gateway] Gemini API call failed: {e}. Using intelligent fallback.")
            latency_ms = int((time.time() - start_time) * 1000)
            return {
                "text": "",
                "error": str(e),
                "latency_ms": latency_ms
            }

    async def convert_transcript_to_interactions(
        self,
        lecture_title: str,
        video_duration_seconds: int = 600,
        transcript_text: Optional[str] = None,
        target_quiz_count: int = 3,
        api_key: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """
        Uses Gemini to generate checkpoint slots with multiple question variants per slot.
        """
        dur_sec = max(60, int(video_duration_seconds or 600))
        dur_ms = dur_sec * 1000
        slot_target = max(1, int(target_quiz_count or 3))
        target_slot_ms = [round((idx * dur_ms) / (slot_target + 1)) for idx in range(1, slot_target + 1)]
        schedule_hint = ", ".join(
            f"Slot {idx + 1}: {ts_ms} ms ({ts_ms // 60000:02d}:{(ts_ms // 1000) % 60:02d})"
            for idx, ts_ms in enumerate(target_slot_ms)
        )

        system_prompt = (
            "You are an expert pedagogy and interactive video assessment AI for higher education courses.\n"
            "Given a lecture title, duration, and optional transcript, generate interactive checkpoint milestones.\n"
            "Distribute Checkpoint Slots evenly across the FULL video duration from early to late (not clustered at the beginning).\n"
            "For each Checkpoint Slot, generate 2-3 variant questions (Variant A, Variant B, Variant C) sharing the EXACT same timestamp_ms for that slot.\n"
            "Output ONLY valid JSON matching this schema:\n"
            "[\n"
            "  {\n"
            "    \"checkpoint_slot\": 1,\n"
            "    \"slot_title\": \"Core Concept Milestone\",\n"
            "    \"timestamp_ms\": 300000,\n"
            "    \"variants\": [\n"
            "      {\n"
            "        \"title\": \"Checkpoint 1 - Question 1\",\n"
            "        \"timestamp_ms\": 300000,\n"
            "        \"question\": \"Question text?\",\n"
            "        \"options\": [\"Option A\", \"Option B\", \"Option C\", \"Option D\"],\n"
            "        \"correct_option_idx\": 0,\n"
            "        \"explanation\": \"Detailed explanation...\"\n"
            "      }\n"
            "    ]\n"
            "  }\n"
            "]"
        )

        user_prompt = (
            f"Lecture Title: {lecture_title}\n"
            f"Total Video Duration: {dur_sec} seconds ({dur_ms} ms).\n"
            f"Target Checkpoints: {slot_target}.\n"
            f"Target Slot Timestamps (spread evenly across full video): {schedule_hint}.\n"
        )
        if transcript_text:
            user_prompt += f"\nLecture Transcript Content:\n{transcript_text[:4000]}\n"

        res = await self.generate_text(system_prompt, user_prompt, temperature=0.3, api_key=api_key)
        text_resp = res.get("text", "")

        # Extract JSON
        suggested_interactions = []
        try:
            match = re.search(r"\[\s*\{.*\}\s*\]", text_resp, re.DOTALL)
            if match:
                raw_json = json.loads(match.group(0))
                slots_sorted = sorted(
                    enumerate(raw_json),
                    key=lambda item: (int(item[1].get("checkpoint_slot") or (item[0] + 1)), item[0])
                )
                n_slots = len(slots_sorted)
                even_slot_ms = [round((idx * dur_ms) / (n_slots + 1)) for idx in range(1, n_slots + 1)] if n_slots else []

                # Collect AI-proposed timestamps (fallback to even spacing if invalid or bunched)
                parsed_slot_ts = []
                for idx, (_, slot) in enumerate(slots_sorted):
                    raw_ts = slot.get("timestamp_ms")
                    if raw_ts is None and slot.get("variants"):
                        raw_ts = slot["variants"][0].get("timestamp_ms")
                    try:
                        parsed_slot_ts.append(int(raw_ts))
                    except (TypeError, ValueError):
                        parsed_slot_ts.append(even_slot_ms[idx])

                has_transcript = bool(transcript_text and transcript_text.strip())
                out_of_bounds = any(ts <= 0 or ts >= dur_ms for ts in parsed_slot_ts)
                non_increasing = any(parsed_slot_ts[i] <= parsed_slot_ts[i - 1] for i in range(1, len(parsed_slot_ts)))
                bunched_early = (
                    len(parsed_slot_ts) >= 2
                    and dur_sec > 180
                    and max(parsed_slot_ts) < int(dur_ms * 0.55)
                )
                should_redistribute = (not has_transcript) or out_of_bounds or non_increasing or bunched_early

                for idx, (_, slot) in enumerate(slots_sorted):
                    slot_num = idx + 1
                    slot_ts = even_slot_ms[idx] if should_redistribute else parsed_slot_ts[idx]
                    variants = slot.get("variants", [])
                    for var in variants:
                        suggested_interactions.append({
                            "type": "quiz",
                            "checkpoint_slot": slot_num,
                            "timestamp_ms": slot_ts,
                            "title": var.get("title", f"Checkpoint {slot_num}"),
                            "pause_on_trigger": True,
                            "is_required": True,
                            "config_json": {
                                "question": var.get("question", "Checkpoint question?"),
                                "options": var.get("options", ["Option A", "Option B", "Option C", "Option D"]),
                                "correct_option_idx": var.get("correct_option_idx", 0),
                                "explanation": var.get("explanation", ""),
                                "checkpoint_slot": slot_num,
                                "points": 1
                            }
                        })
        except Exception as e:
            logger.warning(f"Error parsing Gemini JSON: {e}")

        # Fallback if AI was unavailable or JSON failed to parse
        if not suggested_interactions:
            step = dur_ms // (slot_target + 1)
            for idx in range(1, slot_target + 1):
                ts_ms = idx * step
                # Generate 2 variants per slot
                suggested_interactions.append({
                    "type": "quiz",
                    "checkpoint_slot": idx,
                    "timestamp_ms": ts_ms,
                    "title": f"Checkpoint {idx} - Variant A",
                    "pause_on_trigger": True,
                    "is_required": True,
                    "config_json": {
                        "question": f"Key concept checkpoint {idx} from {lecture_title}: What is the primary focus of this section?",
                        "options": [
                            "Core algorithmic formulation and theoretical basis",
                            "Arbitrary peripheral assumptions",
                            "Unrelated external constraints",
                            "Deprecated legacy protocol"
                        ],
                        "correct_option_idx": 0,
                        "explanation": f"This milestone tests understanding of the core topic discussed up to this timestamp in {lecture_title}.",
                        "checkpoint_slot": idx,
                        "points": 1
                    }
                })
                suggested_interactions.append({
                    "type": "quiz",
                    "checkpoint_slot": idx,
                    "timestamp_ms": ts_ms,
                    "title": f"Checkpoint {idx} - Variant B",
                    "pause_on_trigger": True,
                    "is_required": True,
                    "config_json": {
                        "question": f"In {lecture_title}, which statement best describes the mechanism reviewed in milestone {idx}?",
                        "options": [
                            "It establishes formal structured evaluation",
                            "It eliminates necessary state transitions",
                            "It randomly scrambles inputs",
                            "None of the above"
                        ],
                        "correct_option_idx": 0,
                        "explanation": "Structured evaluation ensures deterministic milestone verification.",
                        "checkpoint_slot": idx,
                        "points": 1
                    }
                })

        return suggested_interactions

    async def ask_ai_doubt(
        self,
        lecture_title: str,
        video_timestamp_ms: int,
        question: str,
        transcript_context: Optional[str] = None,
        api_key: Optional[str] = None,
        voice_mode: bool = False,
        language: str = "en"
    ) -> Dict[str, Any]:
        mins = (video_timestamp_ms // 1000) // 60
        secs = (video_timestamp_ms // 1000) % 60
        time_str = f"{mins:02d}:{secs:02d}"

        # Determine language guidance
        is_hindi = language.lower().startswith("hi")
        lang_instruction = (
            "Respond in clear, natural academic Hinglish/Hindi (using Latin or Devanagari script) suitable for Indian university students."
            if is_hindi else
            "Respond in professional, encouraging English."
        )

        # Voice mode vs Drawer mode constraints
        if voice_mode:
            format_rules = (
                "IMPORTANT - VOICE MODE CONSTRAINTS:\n"
                "- This response will be read aloud by browser Text-to-Speech (TTS).\n"
                "- Keep the response strictly concise: between 30 to 50 words maximum.\n"
                "- Do NOT use ANY markdown formatting symbols whatsoever (NO asterisks, NO hash headings, NO bullet points, NO code blocks, NO backticks).\n"
                "- Speak directly to the student in natural conversational sentences."
            )
        else:
            format_rules = (
                "WRITTEN DRAWER MODE CONSTRAINTS:\n"
                "- Provide a clear, pedagogically structured explanation in 2 to 3 short paragraphs.\n"
                "- Use clean markdown formatting (bold key terms, bullet points for step-by-step logic, code/math notation if relevant)."
            )

        system_prompt = (
            f"You are the dedicated AI Academic Tutor for the university lecture '{lecture_title}'.\n"
            f"The student is currently watching at timestamp {time_str} and has asked a question.\n\n"
            "STRICT PEDAGOGICAL BOUNDARIES & SCOPE ENFORCEMENT:\n"
            f"1. You are ONLY authorized to answer questions directly related to the lecture '{lecture_title}', the course curriculum, and concepts taught in this topic.\n"
            "2. If the student asks anything off-topic (e.g., cooking recipes, movies, celebrities, general gossip, unrelated sports, politics, games, or homework questions completely unrelated to this lecture):\n"
            f"   You MUST politely REFUSE to answer. Say: \"I am your academic AI tutor for '{lecture_title}'. I can only answer questions related to the topics and concepts taught in this lecture. Please ask a doubt about this lecture or timestamp!\"\n"
            "3. Ground your explanation contextually in what is being taught at the current timestamp, utilizing the transcript excerpts when available.\n\n"
            f"{format_rules}\n"
            f"{lang_instruction}"
        )

        user_prompt = f"Student Question: {question}\nCurrent Timestamp: {time_str}"
        if transcript_context:
            user_prompt += f"\n\nRelevant Lecture Transcript Excerpt around this timestamp:\n{transcript_context}"

        res = await self.generate_text(system_prompt, user_prompt, temperature=0.3, api_key=api_key)
        answer = res.get("text", "").strip()

        if not answer:
            if voice_mode:
                answer = (
                    f"At {time_str} in {lecture_title}, the key concept focuses on the core principles and state transitions. "
                    "Make sure to follow the teacher's explanation on the board."
                )
            else:
                answer = (
                    f"Regarding your doubt on '{question}' at timestamp {time_str}:\n\n"
                    f"In this section of **{lecture_title}**, the key principle involves understanding the underlying definitions and state transitions. "
                    "Ensure you review the definitions outlined on the board and how they govern the input processing."
                )

        return {
            "answer": answer,
            "provider": res.get("provider", "gemini"),
            "model": res.get("model", self.model),
            "latency_ms": res.get("latency_ms", 120),
            "video_timestamp_ms": video_timestamp_ms,
            "voice_mode": voice_mode,
            "language": language
        }

    async def generate_faqs(self, lecture_title: str, count: int = 3, api_key: Optional[str] = None) -> List[Dict[str, str]]:
        system_prompt = (
            f"Generate {count} essential Frequently Asked Questions (FAQs) for the course lecture '{lecture_title}'.\n"
            "Format your response as a valid JSON array of objects with keys 'question', 'answer', and 'category'."
        )
        res = await self.generate_text(system_prompt, f"Generate {count} FAQs for {lecture_title}.", temperature=0.3, api_key=api_key)
        text_resp = res.get("text", "")
        faqs = []
        try:
            match = re.search(r"\[\s*\{.*\}\s*\]", text_resp, re.DOTALL)
            if match:
                faqs = json.loads(match.group(0))
        except Exception:
            pass

        if not faqs:
            faqs = [
                {
                    "question": f"What are the prerequisites for {lecture_title}?",
                    "answer": "Basic familiarity with the fundamental concepts introduced in preceding sections.",
                    "category": "Prerequisites"
                },
                {
                    "question": f"How are checkpoints evaluated in {lecture_title}?",
                    "answer": "Each checkpoint contains randomized concept questions that automatically test comprehension as you watch.",
                    "category": "Assessment"
                },
                {
                    "question": "Can I re-watch checkpoint sections if I answered incorrectly?",
                    "answer": "Yes, you can scrub back to the explanation in the lecture to review the core concept.",
                    "category": "Learning"
                }
            ]
        return faqs

ai_gateway = LearningAiGateway()
