"""
Pydantic Data Contracts and Validation Schemas for the STEM Mistake Notebook Web App.
Fully typed with Pydantic v2.
"""

from datetime import datetime
from typing import List, Optional, Literal
from pydantic import BaseModel, Field, ConfigDict
from backend.models import SubjectEnum, CleaningMethodEnum


# ---------------------------------------------------------------------------
# Diagrams Schemas
# ---------------------------------------------------------------------------
class QuestionDiagramBase(BaseModel):
    original_img_path: str = Field(..., description="Original raw diagram crop path")
    cleaned_img_path: Optional[str] = Field(None, description="Path to cleaned image after handwriting removal")
    cleaning_method: Optional[CleaningMethodEnum] = Field(None, description="Method used for cleaning")
    caption: Optional[str] = Field(None, description="Optional caption for the diagram")
    order_index: int = Field(0, description="Display order sequence")


class QuestionDiagramCreate(QuestionDiagramBase):
    pass


class QuestionDiagramResponse(QuestionDiagramBase):
    id: int
    question_id: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class CleanDiagramRequest(BaseModel):
    """
    Trigger payload for POST /api/questions/{id}/clean-diagram
    """
    diagram_id: Optional[int] = Field(
        None, description="Specific diagram ID to clean. If None, cleans all diagrams in the question."
    )
    mode: Literal["opencv_color_filter", "ai_inpaint"] = Field(
        "opencv_color_filter",
        description="Cleaning mode: 'opencv_color_filter' (fast red/blue pen removal) or 'ai_inpaint' (Gemini AI stroke reconstruction)"
    )
    admin_pin: Optional[str] = Field(
        None, description="Required when backend/frontend is in DEMO_MODE to prevent unauthenticated API costs"
    )


class CleanDiagramResponse(BaseModel):
    success: bool
    message: str
    diagram_id: int
    original_img_path: str
    cleaned_img_path: str
    cleaning_method: str


# ---------------------------------------------------------------------------
# Topics Schemas
# ---------------------------------------------------------------------------
class TopicBase(BaseModel):
    subject: str = Field(..., example="Physics")
    name: str = Field(..., example="Projectile Motion")
    code: Optional[str] = Field(None, example="PHY-MEC-02")
    parent_id: Optional[int] = Field(None, description="Parent topic ID for hierarchy")
    description: Optional[str] = None


class TopicCreate(TopicBase):
    pass


class TopicResponse(TopicBase):
    id: int
    created_at: datetime
    question_count: Optional[int] = 0

    model_config = ConfigDict(from_attributes=True)


class TopicHierarchyResponse(TopicResponse):
    children: List["TopicHierarchyResponse"] = []

    model_config = ConfigDict(from_attributes=True)


# ---------------------------------------------------------------------------
# AI Four-Layer Parsing Output Data Contract
# ---------------------------------------------------------------------------
class FourLayerParseResult(BaseModel):
    """
    Strict schema expected from Gemini 2.5 Flash / DeepSeek Reasoner vision parsing.
    All mathematical formulas must use KaTeX $...$ / $$...$$,
    and chemical formulas must use KaTeX mhchem \\ce{...}.
    """
    question_number: str = Field(
        "Q1", description="Extracted question label, e.g., 'Q3(b)' or 'Question 5'"
    )
    subject: str = Field(
        "Physics", description="Detected scientific subject: Physics, Chemistry, Mathematics, etc."
    )
    marks_allocated: Optional[float] = Field(
        None, description="Total points allocated for this question (if visible on paper)"
    )
    marks_obtained: Optional[float] = Field(
        None, description="Points scored by the student (if visible from teacher marking)"
    )

    # Layer 1: Clean Question
    clean_question_md: str = Field(
        ...,
        description="Pristine printed question stem and sub-questions formatted in Markdown + LaTeX. Completely omits student answers and red pen notes."
    )

    # Layer 2: Student Attempt
    student_attempt_md: str = Field(
        ...,
        description="Student's original handwritten derivation transcribed into Markdown + LaTeX. Must highlight the exact mistake watershed using blockquotes, e.g., '> ⚠️ **錯誤分水嶺**: 此處漏乘 g 導致重力勢能計算錯誤'."
    )

    # Layer 3: Teacher Marks & Student Correction
    teacher_and_correction_md: str = Field(
        ...,
        description="Detailed record of teacher's red-ink notations (crosses, deductions, comments) and the student's handwritten revision on the paper."
    )

    # Layer 4: Final Solution
    final_solution_md: str = Field(
        ...,
        description="Standard reference solution with explicit mark allocations like [1M] (Method), [1A] (Accuracy). If Marking Scheme is provided, extract faithfully; if missing, reverse-engineer standard steps anchored on student correction."
    )

    # Meta
    error_diagnosis: str = Field(
        ...,
        description="Concise one-sentence core error diagnosis (e.g., '概念混淆：誤將等速圓周運動視為受力平衡', '計算失誤：漏乘分母', '單位換算遺漏')."
    )
    suggested_topics: List[str] = Field(
        default_factory=list,
        description="List of 1 to 4 syllabus topic tags (e.g., ['Mechanics', 'Projectile Motion'])."
    )


# ---------------------------------------------------------------------------
# Question Schemas
# ---------------------------------------------------------------------------
class QuestionBase(BaseModel):
    question_number: str = "Q1"
    subject: str = "Physics"
    marks_allocated: Optional[float] = None
    marks_obtained: Optional[float] = None

    clean_question_md: str
    student_attempt_md: str
    teacher_and_correction_md: str
    final_solution_md: str

    error_diagnosis: str
    mastery_level: int = Field(0, ge=0, le=5)
    review_count: int = 0
    is_starred: bool = False


class QuestionCreate(QuestionBase):
    paper_id: Optional[int] = None
    snapshot_img_path: str
    diagrams: List[QuestionDiagramCreate] = []
    topic_ids: List[int] = []


class QuestionUpdate(BaseModel):
    question_number: Optional[str] = None
    subject: Optional[str] = None
    marks_allocated: Optional[float] = None
    marks_obtained: Optional[float] = None

    clean_question_md: Optional[str] = None
    student_attempt_md: Optional[str] = None
    teacher_and_correction_md: Optional[str] = None
    final_solution_md: Optional[str] = None

    error_diagnosis: Optional[str] = None
    mastery_level: Optional[int] = Field(None, ge=0, le=5)
    review_count: Optional[int] = None
    is_starred: Optional[bool] = None
    topic_ids: Optional[List[int]] = None


class QuestionListItem(BaseModel):
    id: int
    paper_id: Optional[int]
    paper_title: Optional[str] = None
    question_number: str
    subject: str
    marks_allocated: Optional[float]
    marks_obtained: Optional[float]
    error_diagnosis: str
    mastery_level: int
    is_starred: bool
    review_count: int
    snapshot_img_path: str
    diagram_count: int = 0
    topics: List[str] = []
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class QuestionResponse(QuestionBase):
    id: int
    paper_id: Optional[int]
    paper_title: Optional[str] = None
    snapshot_img_path: str
    diagrams: List[QuestionDiagramResponse] = []
    topics: List[TopicResponse] = []
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ---------------------------------------------------------------------------
# ExamPaper Schemas
# ---------------------------------------------------------------------------
class ExamPaperBase(BaseModel):
    title: str = Field(..., example="2024 DSE Physics Mock Paper 1")
    subject: str = Field("Physics", example="Physics")
    exam_date: Optional[datetime] = None
    grade_or_term: Optional[str] = Field(None, example="S6 Term 1")
    total_marks: Optional[float] = None
    scored_marks: Optional[float] = None


class ExamPaperCreate(ExamPaperBase):
    paper_pdf_path: Optional[str] = None
    marking_scheme_pdf_path: Optional[str] = None


class ExamPaperUpdate(BaseModel):
    title: Optional[str] = None
    subject: Optional[str] = None
    exam_date: Optional[datetime] = None
    grade_or_term: Optional[str] = None
    total_marks: Optional[float] = None
    scored_marks: Optional[float] = None
    is_parsed: Optional[bool] = None


class ExamPaperResponse(ExamPaperBase):
    id: int
    paper_pdf_path: Optional[str]
    marking_scheme_pdf_path: Optional[str]
    is_parsed: bool
    question_count: int = 0
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ExamPaperDetailResponse(ExamPaperResponse):
    questions: List[QuestionResponse] = []

    model_config = ConfigDict(from_attributes=True)


# ---------------------------------------------------------------------------
# Demo Mode & Security Schemas
# ---------------------------------------------------------------------------
class AdminPinVerifyRequest(BaseModel):
    pin: str = Field(..., description="Administrator PIN code to authorize mutation actions in demo mode")


class AdminPinVerifyResponse(BaseModel):
    authorized: bool
    message: str
