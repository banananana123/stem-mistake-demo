"""
FastAPI Router for Native Textbook RAG and Study Generation (Phase 2).
Exposes endpoints for:
1. Slicing and parsing full multi-page exam PDFs.
2. Indexing native textbook PDFs with Apple Silicon MPS ChromaDB embeddings.
3. Generating targeted similar variant questions (舉一反三變式題).
4. Synthesizing topic exam sprint study notes (考前衝刺講義).
"""

from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File, Form
from sqlalchemy.orm import Session
import os
import uuid
import aiofiles

from backend.database import get_db
from backend.config import settings
from backend.models import ExamPaper, Question, Topic
from backend.services.pdf_slicer import PDFSlicerService
from backend.services.textbook_rag import TextbookRAGService
from backend.services.study_generator import StudyGeneratorService

router = APIRouter(prefix="", tags=["RAG & Study Generation"])

# Initialize services
textbook_rag = TextbookRAGService()
pdf_slicer = PDFSlicerService()
study_generator = StudyGeneratorService(textbook_rag=textbook_rag)


def verify_demo_mode(admin_pin: Optional[str]):
    """Protects AI generative endpoints in demo mode."""
    if settings.DEMO_MODE:
        if not admin_pin or admin_pin != settings.ADMIN_PIN:
            raise HTTPException(
                status_code=403,
                detail="展示模式 (Demo Mode)：此 AI 生成操作需要管理員 PIN 碼驗證。",
            )


# ---------------------------------------------------------------------------
# 1. Full Exam Paper PDF Slicing Pipeline
# ---------------------------------------------------------------------------
@router.post("/papers/{paper_id}/slice-and-parse")
async def slice_and_parse_paper(
    paper_id: int,
    admin_pin: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Executes the complete multi-page exam PDF slicing pipeline:
    Renders pages -> spatial layout detection -> crops snapshots & diagrams ->
    runs four-layer semantic extraction -> saves questions to database.
    """
    verify_demo_mode(admin_pin)

    try:
        created_questions = await pdf_slicer.slice_and_parse_exam_paper(
            paper_id=paper_id,
            db=db,
            textbook_rag_service=textbook_rag,
        )
        return {
            "success": True,
            "paper_id": paper_id,
            "questions_created": len(created_questions),
            "question_ids": [q.id for q in created_questions],
            "message": f"Successfully sliced and parsed exam paper into {len(created_questions)} questions.",
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"PDF Slicing Pipeline failed: {str(e)}")


# ---------------------------------------------------------------------------
# 2. Native Textbook RAG Indexing & Search
# ---------------------------------------------------------------------------
@router.post("/textbooks/upload-and-index")
async def upload_and_index_textbook(
    file: UploadFile = File(...),
    book_title: Optional[str] = Form(None),
    admin_pin: Optional[str] = Form(None),
):
    """
    Uploads a native PDF textbook, extracts markdown text/equations using PyMuPDF (fitz),
    and indexes into ChromaDB with Apple Silicon MPS acceleration.
    """
    verify_demo_mode(admin_pin)

    ext = os.path.splitext(file.filename)[1].lower() if file.filename else ".pdf"
    if ext != ".pdf":
        raise HTTPException(status_code=400, detail="Only native PDF textbooks are supported.")

    dest_filename = f"textbook_{uuid.uuid4().hex[:8]}_{file.filename}"
    dest_path = os.path.join(settings.TEXTBOOKS_DIR, dest_filename)

    async with aiofiles.open(dest_path, "wb") as f:
        content = await file.read()
        await f.write(content)

    title = book_title or os.path.splitext(file.filename)[0]

    try:
        indexed_count = textbook_rag.index_textbook_pdf(pdf_path=dest_path, book_title=title)
        return {
            "success": True,
            "book_title": title,
            "file_path": dest_path,
            "indexed_chunks": indexed_count,
            "message": f"Successfully indexed {indexed_count} textbook chunks into ChromaDB.",
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Textbook indexing failed: {str(e)}")


@router.get("/textbooks/search")
def search_textbooks(
    query: str = Query(..., description="Query formula or STEM topic keyword"),
    top_k: int = Query(3, ge=1, le=10),
):
    """Performs semantic search across indexed textbooks."""
    results = textbook_rag.retrieve_relevant_excerpts(query_text=query, top_k=top_k)
    return {
        "query": query,
        "count": len(results),
        "results": results,
    }


# ---------------------------------------------------------------------------
# 3. Variant Practice Question Generation (舉一反三)
# ---------------------------------------------------------------------------
@router.post("/study/similar-question/{question_id}")
async def generate_similar_question(
    question_id: int,
    admin_pin: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Generates an original variant practice question targeting the student's diagnosed error.
    """
    verify_demo_mode(admin_pin)

    try:
        variant = await study_generator.generate_similar_question(question_id=question_id, db=db)
        return {
            "success": True,
            "original_question_id": question_id,
            "variant": variant,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Variant generation failed: {str(e)}")


# ---------------------------------------------------------------------------
# 4. Topic Exam Sprint Study Notes Synthesis (考前衝刺講義)
# ---------------------------------------------------------------------------
@router.post("/study/topic-notes/{topic_id}")
async def generate_topic_study_notes(
    topic_id: int,
    admin_pin: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Synthesizes a structured Markdown exam sprint handout aggregating historical mistake entries
    and retrieved textbook theory.
    """
    verify_demo_mode(admin_pin)

    try:
        notes = await study_generator.generate_topic_study_notes(topic_id=topic_id, db=db)
        return {
            "success": True,
            "topic_id": topic_id,
            "notes": notes,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Study notes generation failed: {str(e)}")
