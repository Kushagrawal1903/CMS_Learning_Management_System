from sqlalchemy import Column, Integer, String, Boolean, Text, Float, TIMESTAMP, ForeignKey, Enum, JSON, func
from sqlalchemy.orm import relationship
from app.core.database import Base

class LectureInteraction(Base):
    __tablename__ = "lecture_interactions"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    lecture_id = Column(Integer, ForeignKey("lectures.id", ondelete="CASCADE"), nullable=False, index=True)
    type = Column(Enum('quiz', 'poll', 'hotspot', 'branch', 'note', name="interaction_type"), default='quiz', nullable=False)
    timestamp_ms = Column(Integer, nullable=False)
    end_timestamp_ms = Column(Integer, nullable=True)
    checkpoint_slot = Column(Integer, default=1, nullable=False)
    pause_on_trigger = Column(Boolean, default=True, nullable=False)
    is_required = Column(Boolean, default=True, nullable=False)
    title = Column(String(255), nullable=True)
    config_json = Column(JSON, nullable=False)
    order_index = Column(Integer, default=0, nullable=False)
    status = Column(Enum('active', 'inactive', name="interaction_status"), default='active', nullable=False)
    created_at = Column(TIMESTAMP, server_default=func.now())
    updated_at = Column(TIMESTAMP, server_default=func.now(), onupdate=func.now())

    lecture = relationship("Lecture", back_populates="interactions")
    responses = relationship("LectureStudentResponse", back_populates="interaction", cascade="all, delete-orphan")


class LectureStudentResponse(Base):
    __tablename__ = "lecture_student_responses"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    interaction_id = Column(Integer, ForeignKey("lecture_interactions.id", ondelete="CASCADE"), nullable=False, index=True)
    lecture_id = Column(Integer, ForeignKey("lectures.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    response_json = Column(JSON, nullable=False)
    is_correct = Column(Boolean, nullable=True)
    score = Column(Float, default=0.0, nullable=False)
    time_spent_seconds = Column(Integer, default=0, nullable=False)
    created_at = Column(TIMESTAMP, server_default=func.now())

    interaction = relationship("LectureInteraction", back_populates="responses")
    lecture = relationship("Lecture")
    user = relationship("User")


class LectureTranscript(Base):
    __tablename__ = "lecture_transcripts"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    lecture_id = Column(Integer, ForeignKey("lectures.id", ondelete="CASCADE"), unique=True, nullable=False)
    language = Column(String(20), default="en", nullable=False)
    raw_vtt_text = Column(Text, nullable=True)
    created_at = Column(TIMESTAMP, server_default=func.now())

    lecture = relationship("Lecture", back_populates="transcript")
    chunks = relationship("LectureTranscriptChunk", back_populates="transcript", cascade="all, delete-orphan")


class LectureTranscriptChunk(Base):
    __tablename__ = "lecture_transcript_chunks"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    transcript_id = Column(Integer, ForeignKey("lecture_transcripts.id", ondelete="CASCADE"), nullable=False, index=True)
    lecture_id = Column(Integer, nullable=False, index=True)
    start_ms = Column(Integer, nullable=False)
    end_ms = Column(Integer, nullable=False)
    content = Column(Text, nullable=False)
    embedding_json = Column(JSON, nullable=True)
    created_at = Column(TIMESTAMP, server_default=func.now())

    transcript = relationship("LectureTranscript", back_populates="chunks")


class LectureAiDoubt(Base):
    __tablename__ = "lecture_ai_doubts"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    lecture_id = Column(Integer, ForeignKey("lectures.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    video_timestamp_ms = Column(Integer, default=0, nullable=False)
    question = Column(Text, nullable=False)
    retrieved_context_json = Column(JSON, nullable=True)
    answer = Column(Text, nullable=False)
    provider = Column(String(50), default="gemini", nullable=True)
    model = Column(String(100), default="gemini-1.5-flash", nullable=True)
    latency_ms = Column(Integer, default=0, nullable=False)
    rating = Column(Integer, nullable=True)
    created_at = Column(TIMESTAMP, server_default=func.now())

    lecture = relationship("Lecture", back_populates="ai_doubts")
    user = relationship("User")


class LectureFaq(Base):
    __tablename__ = "lecture_faqs"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    lecture_id = Column(Integer, ForeignKey("lectures.id", ondelete="CASCADE"), nullable=False, index=True)
    question = Column(Text, nullable=False)
    answer = Column(Text, nullable=False)
    category = Column(String(100), default="General", nullable=False)
    sort_order = Column(Integer, default=1, nullable=False)
    created_at = Column(TIMESTAMP, server_default=func.now())

    lecture = relationship("Lecture", back_populates="faqs")
