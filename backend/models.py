"""
SQLAlchemy database models for the STEM Mistake Notebook (錯題本) Web App.
Fully compatible with SQLite and Apple Silicon execution.
"""

from datetime import datetime
import enum
from typing import List, Optional
from sqlalchemy import (
    Column,
    Integer,
    String,
    Text,
    Float,
    Boolean,
    DateTime,
    ForeignKey,
    Table,
    Enum,
)
from sqlalchemy.orm import relationship, Mapped, mapped_column
from backend.database import Base


class SubjectEnum(str, enum.Enum):
    PHYSICS = "Physics"
    CHEMISTRY = "Chemistry"
    MATHEMATICS = "Mathematics"
    BIOLOGY = "Biology"
    GENERAL = "General"


class CleaningMethodEnum(str, enum.Enum):
    OPENCV_COLOR_FILTER = "opencv_color_filter"
    AI_INPAINT = "ai_inpaint"


# Many-to-Many association table between Questions and Topics
question_topics = Table(
    "question_topics",
    Base.metadata,
    Column("question_id", Integer, ForeignKey("questions.id", ondelete="CASCADE"), primary_key=True),
    Column("topic_id", Integer, ForeignKey("topics.id", ondelete="CASCADE"), primary_key=True),
)


class ExamPaper(Base):
    """
    Represents an uploaded exam paper or test set.
    Allows grouping questions by exam paper view.
    """
    __tablename__ = "exam_papers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    subject: Mapped[str] = mapped_column(String(50), nullable=False, default=SubjectEnum.PHYSICS.value, index=True)
    exam_date: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    grade_or_term: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    total_marks: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    scored_marks: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    
    # File paths for original documents
    paper_pdf_path: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    marking_scheme_pdf_path: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    
    is_parsed: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    questions: Mapped[List["Question"]] = relationship(
        "Question", back_populates="paper", cascade="all, delete-orphan", order_by="Question.id"
    )


class Topic(Base):
    """
    Hierarchical topic taxonomy (e.g., Physics -> Mechanics -> Projectile Motion).
    Supports 'By Topic' grouping view.
    """
    __tablename__ = "topics"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True, autoincrement=True)
    subject: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(150), nullable=False, index=True)
    code: Mapped[Optional[str]] = mapped_column(String(50), nullable=True, unique=True)
    parent_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("topics.id", ondelete="SET NULL"), nullable=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    # Self-referencing relationship for sub-topics
    parent: Mapped[Optional["Topic"]] = relationship("Topic", remote_side=[id], back_populates="children")
    children: Mapped[List["Topic"]] = relationship("Topic", back_populates="parent", cascade="all, delete-orphan")

    # Many-to-Many with questions
    questions: Mapped[List["Question"]] = relationship(
        "Question", secondary=question_topics, back_populates="topics"
    )


class Question(Base):
    """
    Core Question model representing a parsed mistake entry with four-layer semantic breakdown.
    """
    __tablename__ = "questions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True, autoincrement=True)
    paper_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("exam_papers.id", ondelete="CASCADE"), nullable=True, index=True)
    question_number: Mapped[str] = mapped_column(String(50), nullable=False, default="Q1")
    subject: Mapped[str] = mapped_column(String(50), nullable=False, index=True)

    marks_allocated: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    marks_obtained: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    # 1. Physical Snapshot: raw image of the full question area including original student work and teacher marks
    snapshot_img_path: Mapped[str] = mapped_column(String(512), nullable=False)

    # 2. Four-layer Semantic Fields (Markdown + KaTeX / mhchem LaTeX)
    # Layer 1: Clean printed question stem without any handwriting
    clean_question_md: Mapped[str] = mapped_column(Text, nullable=False)
    # Layer 2: Student's original handwritten attempt with mistake watershed highlighted
    student_attempt_md: Mapped[str] = mapped_column(Text, nullable=False)
    # Layer 3: Teacher's red-ink grading, deductions, crosses, comments, and student's handwritten corrections
    teacher_and_correction_md: Mapped[str] = mapped_column(Text, nullable=False)
    # Layer 4: Final standard solution with grading points [1M], [1A], either from Marking Scheme or AI reverse derivation
    final_solution_md: Mapped[str] = mapped_column(Text, nullable=False)

    # Meta Diagnosis & Review Status
    error_diagnosis: Mapped[str] = mapped_column(String(500), nullable=False, default="")
    mastery_level: Mapped[int] = mapped_column(Integer, default=0)  # 0 to 5
    review_count: Mapped[int] = mapped_column(Integer, default=0)
    is_starred: Mapped[bool] = mapped_column(Boolean, default=False)

    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    paper: Mapped[Optional["ExamPaper"]] = relationship("ExamPaper", back_populates="questions")
    diagrams: Mapped[List["QuestionDiagram"]] = relationship(
        "QuestionDiagram", back_populates="question", cascade="all, delete-orphan", order_by="QuestionDiagram.order_index"
    )
    topics: Mapped[List["Topic"]] = relationship(
        "Topic", secondary=question_topics, back_populates="questions"
    )


class QuestionDiagram(Base):
    """
    Scientific diagram associated with a question.
    Default display: original_img_path (original appearance).
    On-demand AI cleaning: cleaned_img_path (replaces or contrasts in UI).
    """
    __tablename__ = "question_diagrams"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True, autoincrement=True)
    question_id: Mapped[int] = mapped_column(Integer, ForeignKey("questions.id", ondelete="CASCADE"), nullable=False, index=True)

    # Original cropped diagram (retaining student markings/auxiliary lines)
    original_img_path: Mapped[str] = mapped_column(String(512), nullable=False)

    # Cleaned diagram without handwriting (null by default until user triggers cleaning)
    cleaned_img_path: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)

    # Which cleaning method was used
    cleaning_method: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)

    caption: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    order_index: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    # Relationship
    question: Mapped["Question"] = relationship("Question", back_populates="diagrams")
