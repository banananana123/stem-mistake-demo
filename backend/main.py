"""
Main FastAPI Application Entrypoint.
STEM Mistake Notebook (理科錯題本平臺).
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
import os

from backend.config import settings
from backend.database import Base, engine
from backend.schemas import AdminPinVerifyRequest, AdminPinVerifyResponse
from backend.routers import questions, papers, topics, parse, rag_and_study

# Initialize database tables
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="Minimalist STEM Mistake Notebook Web App with Four-Layer Semantic Extraction, Multi-page PDF Slicer, and Apple Silicon MPS Textbook RAG",
)

# CORS configuration for Next.js frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000", "*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount local upload directory for static media access (snapshots, diagrams, cleaned images, textbooks)
app.mount("/uploads", StaticFiles(directory=settings.UPLOADS_DIR), name="uploads")

# Include Routers
app.include_router(questions.router, prefix=settings.API_PREFIX)
app.include_router(papers.router, prefix=settings.API_PREFIX)
app.include_router(topics.router, prefix=settings.API_PREFIX)
app.include_router(parse.router, prefix=settings.API_PREFIX)
app.include_router(rag_and_study.router, prefix=settings.API_PREFIX)


@app.get("/api/health")
def health_check():
    """Health check endpoint and runtime environment status."""
    mps_status = False
    try:
        import torch
        mps_status = torch.backends.mps.is_available()
    except Exception:
        pass

    return {
        "status": "healthy",
        "project": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "demo_mode": settings.DEMO_MODE,
        "apple_silicon_mps": mps_status,
        "gemini_configured": bool(settings.GEMINI_API_KEY),
        "deepseek_configured": bool(settings.DEEPSEEK_API_KEY),
    }


@app.post("/api/auth/verify-pin", response_model=AdminPinVerifyResponse)
def verify_admin_pin(payload: AdminPinVerifyRequest):
    """Verifies the Admin PIN for unlocking AI generation & upload in Demo Mode."""
    if payload.pin == settings.ADMIN_PIN:
        return AdminPinVerifyResponse(authorized=True, message="管理員 PIN 碼驗證成功，已解鎖實時 AI 權限。")
    return AdminPinVerifyResponse(authorized=False, message="PIN 碼錯誤，請重試。")
