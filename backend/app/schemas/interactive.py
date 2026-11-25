from pydantic import BaseModel, Field
from typing import List, Optional, Any, Dict
from datetime import datetime

class InteractionConfig(BaseModel):
    question: str
    options: List[str]
    correct_option_idx: int = 0
    explanation: Optional[str] = None
    points: int = 1
    checkpoint_slot: Optional[int] = 1

class InteractionCreateRequest(BaseModel):
    lecture_id: int
    type: str = "quiz"
    timestamp_ms: int
    end_timestamp_ms: Optional[int] = None
    checkpoint_slot: int = 1
    pause_on_trigger: bool = True
    is_required: bool = True
    title: Optional[str] = None
    config_json: Dict[str, Any]

class InteractionUpdateRequest(BaseModel):
    title: Optional[str] = None
    timestamp_ms: Optional[int] = None
    end_timestamp_ms: Optional[int] = None
    checkpoint_slot: Optional[int] = None
    pause_on_trigger: Optional[bool] = None
    is_required: Optional[bool] = None
    status: Optional[str] = None
    config_json: Optional[Dict[str, Any]] = None

class InteractionResponse(BaseModel):
    id: int
    lecture_id: int
    type: str
    timestamp_ms: int
    end_timestamp_ms: Optional[int]
    checkpoint_slot: int
    pause_on_trigger: bool
    is_required: bool
    title: Optional[str]
    config_json: Dict[str, Any]
    order_index: int
    status: str
    student_response: Optional[Dict[str, Any]] = None
    created_at: Optional[datetime] = None

class StudentResponseSubmitRequest(BaseModel):
    interaction_id: int
    lecture_id: int
    response_json: Dict[str, Any]
    time_spent_seconds: int = 0

class LectureSettingsUpdateRequest(BaseModel):
    show_checkpoints_to_students: Optional[bool] = None
    randomize_pool: Optional[bool] = None
    questions_per_student: Optional[int] = None
    allow_ai_doubt: Optional[bool] = None
    allow_comments: Optional[bool] = None
    enable_attendance: Optional[bool] = None
    attendance_threshold_seconds: Optional[int] = None

class AiConvertRequest(BaseModel):
    lecture_id: int
    video_duration_seconds: Optional[int] = None
    transcript_text: Optional[str] = None
    target_quiz_count: int = 3

class AiDoubtRequest(BaseModel):
    lecture_id: int
    video_timestamp_ms: int = 0
    question: str
    voice_mode: Optional[bool] = False
    language: Optional[str] = "en"

class FaqCreateRequest(BaseModel):
    question: str
    answer: str
    category: Optional[str] = "General"
    sort_order: Optional[int] = 1

class FaqGenerateRequest(BaseModel):
    lecture_id: int
    count: int = 3

class ProgressSyncRequest(BaseModel):
    lecture_id: Optional[int] = None
    lesson_id: Optional[int] = None
    current_time_ms: Optional[int] = 0
    duration_ms: Optional[int] = 0
    last_watched_ms: Optional[int] = None
    max_watched_ms: Optional[int] = None
    watch_time_seconds: Optional[int] = None
    completion_percentage: Optional[float] = None
    is_completed: bool = False
