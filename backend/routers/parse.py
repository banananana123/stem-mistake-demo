"""
FastAPI Router for AI Vision Parsing (Gemini 2.5 Flash + DeepSeek Reasoner).
"""

from typing import Optional
from fastapi import APIRouter, HTTPException, Query, UploadFile, File, Form, Depends
import os
import uuid
import aiofiles

from backend.config import settings
from backend.schemas import FourLayerParseResult
from backend.services.vision_parser import VisionParserService

router = APIRouter(prefix="/parse", tags=["AI Vision Parsing"])
vision_parser = VisionParserService()


@router.post("/question-snapshot", response_model=FourLayerParseResult)
async def parse_question_snapshot(
    file: UploadFile = File(...),
    subject_hint: Optional[str] = Form(None),
    marking_scheme_text: Optional[str] = Form(None),
    admin_pin: Optional[str] = Form(None),
):
    """
    Uploads a question snapshot image and runs the Gemini 2.5 Flash Four-Layer Semantic Separation pipeline.
    If no marking scheme is provided, invokes DeepSeek Reasoner for deep pedagogical derivation.
    """
    if settings.DEMO_MODE:
        if not admin_pin or admin_pin != settings.ADMIN_PIN:
            raise HTTPException(
                status_code=403,
                detail="展示模式 (Demo Mode)：執行 AI 視覺切題需要管理員 PIN 碼驗證。",
            )

    # Save uploaded file to snapshots directory
    ext = os.path.splitext(file.filename)[1].lower() if file.filename else ".png"
    snapshot_filename = f"snapshot_{uuid.uuid4().hex[:12]}{ext}"
    snapshot_path = os.path.join(settings.SNAPSHOTS_DIR, snapshot_filename)

    async with aiofiles.open(snapshot_path, "wb") as out_file:
        content = await file.read()
        await out_file.write(content)

    try:
        result = await vision_parser.parse_question_snapshot(
            snapshot_img_path=snapshot_path,
            marking_scheme_context=marking_scheme_text,
            subject_hint=subject_hint,
        )
        return result
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"AI Vision Parsing failed: {str(e)}",
        )
