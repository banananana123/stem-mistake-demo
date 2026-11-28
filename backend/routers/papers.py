"""
FastAPI Router for Exam Papers (By Exam Paper view & PDF Upload).
"""

import os
import uuid
import aiofiles
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File, Form
from sqlalchemy.orm import Session
from sqlalchemy import desc

from backend.database import get_db
from backend.config import settings
from backend.models import ExamPaper
from backend.schemas import (
    ExamPaperCreate,
    ExamPaperResponse,
    ExamPaperDetailResponse,
)

router = APIRouter(prefix="/papers", tags=["Exam Papers"])


@router.get("", response_model=List[ExamPaperResponse])
def list_papers(
    subject: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """Lists all uploaded exam papers, optionally filtered by subject."""
    query = db.query(ExamPaper)
    if subject and subject != "All":
        query = query.filter(ExamPaper.subject == subject)
    papers = query.order_by(desc(ExamPaper.created_at)).all()

    results = []
    for p in papers:
        resp = ExamPaperResponse.model_validate(p)
        resp.question_count = len(p.questions)
        results.append(resp)
    return results


@router.get("/{paper_id}", response_model=ExamPaperDetailResponse)
def get_paper_detail(paper_id: int, db: Session = Depends(get_db)):
    """Gets paper details along with all associated mistake questions."""
    paper = db.query(ExamPaper).filter(ExamPaper.id == paper_id).first()
    if not paper:
        raise HTTPException(status_code=404, detail="Exam paper not found")

    resp = ExamPaperDetailResponse.model_validate(paper)
    resp.question_count = len(paper.questions)
    return resp


@router.post("", response_model=ExamPaperResponse)
def create_paper(payload: ExamPaperCreate, db: Session = Depends(get_db)):
    """Creates a new exam paper entry."""
    paper = ExamPaper(
        title=payload.title,
        subject=payload.subject,
        exam_date=payload.exam_date,
        grade_or_term=payload.grade_or_term,
        total_marks=payload.total_marks,
        scored_marks=payload.scored_marks,
        paper_pdf_path=payload.paper_pdf_path,
        marking_scheme_pdf_path=payload.marking_scheme_pdf_path,
    )
    db.add(paper)
    db.commit()
    db.refresh(paper)
    return paper


@router.post("/upload", response_model=ExamPaperResponse)
async def upload_exam_paper(
    title: str = Form(...),
    subject: str = Form("Physics"),
    grade_or_term: Optional[str] = Form(None),
    admin_pin: Optional[str] = Form(None),
    paper_pdf: UploadFile = File(...),
    marking_scheme_pdf: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
):
    """Uploads scanned exam PDF and optional Marking Scheme PDF, creating an ExamPaper record."""
    if settings.DEMO_MODE:
        if not admin_pin or admin_pin != settings.ADMIN_PIN:
            raise HTTPException(
                status_code=403,
                detail="展示模式 (Demo Mode)：上載試卷需要管理員 PIN 碼驗證。",
            )

    papers_dir = os.path.join(settings.UPLOADS_DIR, "papers")
    os.makedirs(papers_dir, exist_ok=True)

    paper_filename = f"paper_{uuid.uuid4().hex[:8]}_{paper_pdf.filename}"
    paper_path = os.path.join(papers_dir, paper_filename)
    async with aiofiles.open(paper_path, "wb") as f:
        await f.write(await paper_pdf.read())

    ms_path = None
    if marking_scheme_pdf and marking_scheme_pdf.filename:
        ms_filename = f"ms_{uuid.uuid4().hex[:8]}_{marking_scheme_pdf.filename}"
        ms_path = os.path.join(papers_dir, ms_filename)
        async with aiofiles.open(ms_path, "wb") as f:
            await f.write(await marking_scheme_pdf.read())

    paper = ExamPaper(
        title=title,
        subject=subject,
        grade_or_term=grade_or_term,
        paper_pdf_path=paper_path,
        marking_scheme_pdf_path=ms_path,
        is_parsed=False,
    )
    db.add(paper)
    db.commit()
    db.refresh(paper)

    resp = ExamPaperResponse.model_validate(paper)
    resp.question_count = 0
    return resp
