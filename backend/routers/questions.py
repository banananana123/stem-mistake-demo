"""
FastAPI Router for Question endpoints, including the on-demand diagram cleaning API.
"""

from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from sqlalchemy import desc

from backend.database import get_db
from backend.config import settings
from backend.models import Question, QuestionDiagram, Topic, ExamPaper, SubjectEnum
from backend.schemas import (
    QuestionResponse,
    QuestionListItem,
    QuestionCreate,
    QuestionUpdate,
    CleanDiagramRequest,
    CleanDiagramResponse,
)
from backend.services.diagram_cleaner import DiagramCleanerService

router = APIRouter(prefix="/questions", tags=["Questions"])
diagram_cleaner = DiagramCleanerService(upload_dir=settings.CLEANED_DIR)


def check_demo_mutation_permission(admin_pin: Optional[str]):
    """Enforces Admin PIN validation when backend is running in DEMO_MODE."""
    if settings.DEMO_MODE:
        if not admin_pin or admin_pin != settings.ADMIN_PIN:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="展示模式 (Demo Mode)：此操作需要管理員 PIN 碼驗證。",
            )


@router.get("", response_model=List[QuestionListItem])
def list_questions(
    subject: Optional[str] = Query(None, description="Filter by subject"),
    topic_id: Optional[int] = Query(None, description="Filter by topic ID"),
    paper_id: Optional[int] = Query(None, description="Filter by exam paper ID"),
    is_starred: Optional[bool] = Query(None, description="Filter by starred"),
    db: Session = Depends(get_db),
):
    """
    Returns list of questions with lean metadata for card/table views.
    Supports multi-dimensional filtering by Subject, Paper, and Topic.
    """
    query = db.query(Question)

    if subject and subject != "All":
        query = query.filter(Question.subject == subject)
    if paper_id:
        query = query.filter(Question.paper_id == paper_id)
    if is_starred is not None:
        query = query.filter(Question.is_starred == is_starred)
    if topic_id:
        query = query.filter(Question.topics.any(Topic.id == topic_id))

    questions = query.order_by(desc(Question.created_at)).all()

    items = []
    for q in questions:
        items.append(
            QuestionListItem(
                id=q.id,
                paper_id=q.paper_id,
                paper_title=q.paper.title if q.paper else None,
                question_number=q.question_number,
                subject=q.subject,
                marks_allocated=q.marks_allocated,
                marks_obtained=q.marks_obtained,
                error_diagnosis=q.error_diagnosis,
                mastery_level=q.mastery_level,
                is_starred=q.is_starred,
                review_count=q.review_count,
                snapshot_img_path=q.snapshot_img_path,
                diagram_count=len(q.diagrams),
                topics=[t.name for t in q.topics],
                created_at=q.created_at,
            )
        )
    return items


@router.get("/{question_id}", response_model=QuestionResponse)
def get_question_detail(question_id: int, db: Session = Depends(get_db)):
    """Fetches full question details including diagrams and 4-layer markdown."""
    question = db.query(Question).filter(Question.id == question_id).first()
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")
    return question


@router.post("", response_model=QuestionResponse)
def create_question(
    payload: QuestionCreate,
    admin_pin: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """Creates a new parsed question entry (PIN protected in demo mode)."""
    check_demo_mutation_permission(admin_pin)

    new_question = Question(
        paper_id=payload.paper_id,
        question_number=payload.question_number,
        subject=payload.subject,
        marks_allocated=payload.marks_allocated,
        marks_obtained=payload.marks_obtained,
        snapshot_img_path=payload.snapshot_img_path,
        clean_question_md=payload.clean_question_md,
        student_attempt_md=payload.student_attempt_md,
        teacher_and_correction_md=payload.teacher_and_correction_md,
        final_solution_md=payload.final_solution_md,
        error_diagnosis=payload.error_diagnosis,
        mastery_level=payload.mastery_level,
        review_count=payload.review_count,
        is_starred=payload.is_starred,
    )

    # Attach diagrams
    for d in payload.diagrams:
        diagram = QuestionDiagram(
            original_img_path=d.original_img_path,
            cleaned_img_path=d.cleaned_img_path,
            cleaning_method=d.cleaning_method.value if d.cleaning_method else None,
            caption=d.caption,
            order_index=d.order_index,
        )
        new_question.diagrams.append(diagram)

    # Attach topics
    if payload.topic_ids:
        topics = db.query(Topic).filter(Topic.id.in_(payload.topic_ids)).all()
        new_question.topics = topics

    db.add(new_question)
    db.commit()
    db.refresh(new_question)
    return new_question


@router.post("/{question_id}/clean-diagram", response_model=CleanDiagramResponse)
def trigger_clean_diagram(
    question_id: int,
    payload: CleanDiagramRequest,
    db: Session = Depends(get_db),
):
    """
    Core API: On-demand Diagram Handwriting Removal.
    Invoked when clicking '✨ AI 擦除圖上手寫筆跡' in the UI.
    Supports:
      1. 'opencv_color_filter' (fast red/blue ink eradication)
      2. 'ai_inpaint' (Gemini vision detection + reconstruction of black pencil strokes)
    """
    # Demo mode check: if in demo mode and calling AI model, require admin PIN to avoid unexpected costs
    if payload.mode == "ai_inpaint":
        check_demo_mutation_permission(payload.admin_pin)

    question = db.query(Question).filter(Question.id == question_id).first()
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")

    if not question.diagrams:
        raise HTTPException(status_code=400, detail="This question has no associated scientific diagrams.")

    # Select target diagram
    target_diagram: Optional[QuestionDiagram] = None
    if payload.diagram_id is not None:
        target_diagram = next((d for d in question.diagrams if d.id == payload.diagram_id), None)
        if not target_diagram:
            raise HTTPException(status_code=404, detail=f"Diagram ID {payload.diagram_id} not found in question.")
    else:
        target_diagram = question.diagrams[0]

    # Perform cleaning
    try:
        clean_result = diagram_cleaner.clean_diagram(
            original_img_path=target_diagram.original_img_path,
            mode=payload.mode,
        )
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Diagram cleaning failed: {str(e)}",
        )

    # Update database record
    target_diagram.cleaned_img_path = clean_result["cleaned_img_path"]
    target_diagram.cleaning_method = clean_result["cleaning_method"]
    db.commit()
    db.refresh(target_diagram)

    return CleanDiagramResponse(
        success=True,
        message=clean_result["message"],
        diagram_id=target_diagram.id,
        original_img_path=target_diagram.original_img_path,
        cleaned_img_path=target_diagram.cleaned_img_path,
        cleaning_method=target_diagram.cleaning_method,
    )


@router.patch("/{question_id}", response_model=QuestionResponse)
def update_question(
    question_id: int,
    payload: QuestionUpdate,
    admin_pin: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """Updates question fields such as mastery_level, is_starred, or markdown content."""
    check_demo_mutation_permission(admin_pin)

    question = db.query(Question).filter(Question.id == question_id).first()
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")

    update_data = payload.model_dump(exclude_unset=True)
    topic_ids = update_data.pop("topic_ids", None)

    for key, value in update_data.items():
        setattr(question, key, value)

    if topic_ids is not None:
        topics = db.query(Topic).filter(Topic.id.in_(topic_ids)).all()
        question.topics = topics

    db.commit()
    db.refresh(question)
    return question


@router.delete("/{question_id}")
def delete_question(
    question_id: int,
    admin_pin: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """Deletes a question entry (prohibited without PIN in Demo Mode)."""
    check_demo_mutation_permission(admin_pin)

    question = db.query(Question).filter(Question.id == question_id).first()
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")

    db.delete(question)
    db.commit()
    return {"success": True, "message": f"Question {question_id} deleted."}
