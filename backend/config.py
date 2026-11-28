"""
Application Configuration and Environment Settings.
Supports Apple Silicon optimization and DEMO_MODE toggle.
"""

import os
from pydantic import BaseModel
from dotenv import load_dotenv

load_dotenv()


class Settings(BaseModel):
    PROJECT_NAME: str = "STEM Mistake Notebook (理科錯題本)"
    VERSION: str = "1.0.0"
    API_PREFIX: str = "/api"

    # AI API Keys
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
    DEEPSEEK_API_KEY: str = os.getenv("DEEPSEEK_API_KEY", "")

    # Security & Demo Mode
    # If DEMO_MODE is true, visitors can browse and view comparisons, but mutations need ADMIN_PIN
    DEMO_MODE: bool = os.getenv("DEMO_MODE", "false").lower() in ("true", "1", "yes")
    ADMIN_PIN: str = os.getenv("ADMIN_PIN", "2026")

    # Storage Paths
    BASE_DIR: str = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    UPLOADS_DIR: str = os.path.join(BASE_DIR, "uploads")
    SNAPSHOTS_DIR: str = os.path.join(UPLOADS_DIR, "snapshots")
    DIAGRAMS_DIR: str = os.path.join(UPLOADS_DIR, "diagrams")
    CLEANED_DIR: str = os.path.join(UPLOADS_DIR, "cleaned")
    TEXTBOOKS_DIR: str = os.path.join(UPLOADS_DIR, "textbooks")

    # Database
    DATABASE_URL: str = os.getenv("DATABASE_URL", f"sqlite:///{os.path.join(BASE_DIR, 'data', 'mistake_book.db')}")


settings = Settings()

# Ensure all upload directories exist
for path in [
    settings.UPLOADS_DIR,
    settings.SNAPSHOTS_DIR,
    settings.DIAGRAMS_DIR,
    settings.CLEANED_DIR,
    settings.TEXTBOOKS_DIR,
]:
    os.makedirs(path, exist_ok=True)
