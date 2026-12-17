from pydantic import BaseModel
from typing import Optional, List, Dict, Union

class QuizOptionResponse(BaseModel):
    id: int
    option_text: str
    sort_order: int

    class Config:
        from_attributes = True

class QuizQuestionResponse(BaseModel):
    id: int
    question_text: str
    question_type: str
    points: int
    sort_order: int
    options: List[QuizOptionResponse] = []

    class Config:
        from_attributes = True

class QuizDetailResponse(BaseModel):
    id: int
    course_id: int
    lecture_id: Optional[int] = None
    title: str
    description: Optional[str] = None
    passing_percentage: int
    time_limit_minutes: int
    max_attempts: int
    total_questions: int
    attempts_used: int = 0
    highest_score: Optional[float] = None
    has_passed: bool = False
    questions: List[QuizQuestionResponse] = []

    class Config:
        from_attributes = True

class QuizSubmissionRequest(BaseModel):
    # Mapping of question_id -> selected_option_id or list of option_ids
    answers: Dict[int, Union[int, List[int]]]

class QuizQuestionResult(BaseModel):
    question_id: int
    question_text: str
    selected_option_id: Optional[Union[int, List[int]]] = None
    correct_option_id: Union[int, List[int]]
    is_correct: bool
    explanation: Optional[str] = None

class QuizSubmissionResponse(BaseModel):
    quiz_id: int
    attempt_id: int
    total_questions: int
    correct_answers: int
    score_percentage: float
    passing_percentage: int
    is_passed: bool
    certificate_unlocked: bool = False
    certificate_hash: Optional[str] = None
    question_results: List[QuizQuestionResult] = []
