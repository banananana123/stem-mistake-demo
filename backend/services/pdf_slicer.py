"""
PDF Slicer Service for STEM Mistake Notebook.
Uses PyMuPDF (fitz) and Gemini 2.5 Flash Spatial Vision to:
1. Render multi-page exam PDFs into high-resolution page images.
2. Detect 2D bounding boxes of each question (including student handwriting area).
3. Detect and crop embedded scientific diagrams (circuits, mechanics, chemical apparatus).
4. Parse optional Marking Scheme PDF and map official marking points to each question.
5. Coordinate end-to-end question ingestion into the database.
"""

import os
import re
import uuid
import json
import base64
import logging
from typing import List, Dict, Any, Optional, Tuple
from pathlib import Path

import fitz  # PyMuPDF
from PIL import Image
import httpx
from sqlalchemy.orm import Session

from backend.config import settings
from backend.models import ExamPaper, Question, QuestionDiagram, Topic
from backend.services.vision_parser import VisionParserService

logger = logging.getLogger(__name__)

SPATIAL_SLICER_PROMPT = """You are an expert exam paper layout analyzer for STEM subjects (Physics, Chemistry, Mathematics).
Analyze this high-resolution page image from a scanned exam paper.

Your tasks:
1. Identify every INDEPENDENT QUESTION on this page.
   For each question:
   - Determine its label/number (e.g., "Q1", "Q2(a)", "Section B - Q3").
   - Define its COMPLETE BOUNDING BOX `question_box_2d` [ymin, xmin, ymax, xmax] in normalized integers 0-1000.
     CRITICAL: Include the printed question stem, all sub-questions, AND the student's handwritten working/answer area underneath!
   - Identify any SCIENTIFIC DIAGRAMS inside this question (e.g. circuit schematics, force diagrams, pulleys, glassware setups, graphs, charts).
     For each diagram, provide its `diagram_box_2d` [ymin, xmin, ymax, xmax] in normalized integers 0-1000.

Return a JSON array of questions found on this page:
[
  {
    "question_label": "Q1",
    "question_box_2d": [45, 60, 420, 940],
    "diagrams": [
      {
        "diagram_box_2d": [80, 520, 260, 910],
        "caption": "Circuit schematic with voltmeter and internal resistance"
      }
    ]
  }
]

If this page contains no questions (e.g., cover page or formula sheet only), return [].
Return ONLY valid JSON.
"""


class PDFSlicerService:
    def __init__(self):
        self.gemini_api_key = settings.GEMINI_API_KEY
        self.gemini_base_url = os.getenv(
            "GEMINI_BASE_URL", "https://generativelanguage.googleapis.com/v1beta"
        )
        self.vision_parser = VisionParserService()

    def render_pdf_pages_to_images(
        self, pdf_path: str, dpi_zoom: float = 2.0
    ) -> List[Tuple[int, str]]:
        """
        Renders all pages of a PDF to high-resolution JPEG files using PyMuPDF.
        dpi_zoom=2.0 provides ~144-200 DPI, ideal for Gemini spatial vision.
        Returns list of (page_number, image_path).
        """
        path = Path(pdf_path)
        if not path.exists():
            raise FileNotFoundError(f"PDF file not found: {pdf_path}")

        doc = fitz.open(str(path))
        rendered_pages = []
        temp_dir = Path(settings.UPLOADS_DIR) / "temp_pages"
        temp_dir.mkdir(parents=True, exist_ok=True)

        matrix = fitz.Matrix(dpi_zoom, dpi_zoom)

        for page_idx in range(len(doc)):
            page = doc.load_page(page_idx)
            pix = page.get_pixmap(matrix=matrix)
            page_filename = f"page_{uuid.uuid4().hex[:10]}_{page_idx + 1}.jpg"
            page_path = temp_dir / page_filename
            pix.save(str(page_path))
            rendered_pages.append((page_idx + 1, str(page_path)))

        doc.close()
        return rendered_pages

    async def detect_questions_on_page(
        self, page_img_path: str
    ) -> List[Dict[str, Any]]:
        """
        Calls Gemini 2.5 Flash with spatial vision prompt to locate 2D bounding boxes
        for questions and embedded diagrams.
        """
        with open(page_img_path, "rb") as f:
            b64_image = base64.b64encode(f.read()).decode("utf-8")

        url = f"{self.gemini_base_url}/models/gemini-2.5-flash:generateContent?key={self.gemini_api_key}"
        payload = {
            "contents": [
                {
                    "role": "user",
                    "parts": [
                        {
                            "inline_data": {
                                "mime_type": "image/jpeg",
                                "data": b64_image,
                            }
                        },
                        {"text": SPATIAL_SLICER_PROMPT},
                    ],
                }
            ],
            "generationConfig": {
                "response_mime_type": "application/json",
                "temperature": 0.1,
            },
        }

        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(url, json=payload)
            if resp.status_code != 200:
                raise RuntimeError(f"Gemini spatial detection failed: {resp.text}")

            data = resp.json()
            try:
                raw_text = data["candidates"][0]["content"]["parts"][0]["text"].strip()
                parsed = json.loads(raw_text)
                return parsed if isinstance(parsed, list) else []
            except Exception as e:
                logger.error(f"Failed to parse spatial layout JSON: {e}")
                return []

    def crop_box(
        self, source_img_path: str, box_2d: List[int], dest_path: str, padding: int = 10
    ) -> str:
        """
        Crops a normalized [ymin, xmin, ymax, xmax] box from source image and saves to dest_path.
        """
        with Image.open(source_img_path) as img:
            width, height = img.size
            ymin, xmin, ymax, xmax = box_2d

            # Convert 0-1000 scale to pixel coordinates
            top = max(0, int((ymin / 1000.0) * height) - padding)
            left = max(0, int((xmin / 1000.0) * width) - padding)
            bottom = min(height, int((ymax / 1000.0) * height) + padding)
            right = min(width, int((xmax / 1000.0) * width) + padding)

            if bottom <= top or right <= left:
                raise ValueError(f"Invalid crop coordinates: {box_2d}")

            cropped = img.crop((left, top, right, bottom))
            cropped.save(dest_path, quality=95)
            return dest_path

    def extract_marking_scheme_texts(
        self, ms_pdf_path: Optional[str]
    ) -> Dict[str, str]:
        """
        Extracts and segments text from Marking Scheme PDF by question label.
        Returns a dictionary: {"Q1": "...", "Q2": "...", ...}
        """
        if not ms_pdf_path or not os.path.exists(ms_pdf_path):
            return {}

        ms_dict = {}
        try:
            doc = fitz.open(ms_pdf_path)
            full_text = ""
            for page in doc:
                full_text += page.get_text("text") + "\n--- PAGE ---\n"
            doc.close()

            # Split by common question patterns e.g. "Question 1", "Q1", "1. (a)"
            pattern = r'(?i)(?:Question|Q\.?)\s*(\d+[\w\(\)]*)'
            matches = list(re.finditer(pattern, full_text))

            if not matches:
                # Fallback: store whole text under general key
                return {"GENERAL": full_text}

            for idx, match in enumerate(matches):
                q_label = f"Q{match.group(1).strip()}"
                start_pos = match.start()
                end_pos = matches[idx + 1].start() if idx + 1 < len(matches) else len(full_text)
                ms_dict[q_label] = full_text[start_pos:end_pos].strip()

        except Exception as e:
            logger.warning(f"Failed to segment marking scheme PDF: {e}")

        return ms_dict

    def find_matching_marking_scheme(
        self, question_label: str, ms_dict: Dict[str, str]
    ) -> Optional[str]:
        """Finds matching marking scheme snippet for a given question label."""
        if not ms_dict:
            return None

        clean_label = question_label.upper().replace(" ", "").replace(".", "")
        for k, v in ms_dict.items():
            if k.upper() in clean_label or clean_label in k.upper():
                return v

        # If general fallback exists
        return ms_dict.get("GENERAL")

    async def slice_and_parse_exam_paper(
        self,
        paper_id: int,
        db: Session,
        textbook_rag_service: Optional[Any] = None,
    ) -> List[Question]:
        """
        Full End-to-End Exam Paper Pipeline:
        1. Loads ExamPaper from DB.
        2. Renders pages to images.
        3. Extracts Marking Scheme context.
        4. Detects question boxes & scientific diagrams via Gemini spatial vision.
        5. Crops snapshots & diagrams.
        6. Queries textbook RAG (if marking scheme missing) for standard formula notation.
        7. Runs Four-Layer Semantic Separation via Gemini 2.5 Flash.
        8. Creates and saves Question and QuestionDiagram entities.
        """
        paper = db.query(ExamPaper).filter(ExamPaper.id == paper_id).first()
        if not paper:
            raise ValueError(f"Exam paper {paper_id} not found in database.")

        if not paper.paper_pdf_path or not os.path.exists(paper.paper_pdf_path):
            raise FileNotFoundError(f"Exam paper PDF not found at {paper.paper_pdf_path}")

        # Extract marking scheme mapping if provided
        ms_dict = self.extract_marking_scheme_texts(paper.marking_scheme_pdf_path)

        # Render PDF pages
        logger.info(f"Rendering PDF pages for paper {paper.title}...")
        rendered_pages = self.render_pdf_pages_to_images(paper.paper_pdf_path)

        created_questions = []

        for page_num, page_img_path in rendered_pages:
            logger.info(f"Analyzing layout of page {page_num}...")
            detected_items = await self.detect_questions_on_page(page_img_path)

            for item_idx, item in enumerate(detected_items):
                q_label = item.get("question_label", f"Q{item_idx + 1}")
                q_box = item.get("question_box_2d")
                if not q_box or len(q_box) != 4:
                    continue

                # 1. Crop Question Snapshot (including student handwriting)
                snap_filename = f"snapshot_p{paper_id}_pg{page_num}_{uuid.uuid4().hex[:8]}.png"
                snap_path = str(Path(settings.SNAPSHOTS_DIR) / snap_filename)
                try:
                    self.crop_box(page_img_path, q_box, snap_path)
                except Exception as e:
                    logger.error(f"Failed to crop question snapshot: {e}")
                    continue

                # 2. Crop embedded scientific diagrams
                diagram_records = []
                raw_diagrams = item.get("diagrams", [])
                for d_idx, diag in enumerate(raw_diagrams):
                    d_box = diag.get("diagram_box_2d")
                    if d_box and len(d_box) == 4:
                        diag_filename = f"diagram_p{paper_id}_pg{page_num}_d{d_idx}_{uuid.uuid4().hex[:8]}.png"
                        diag_path = str(Path(settings.DIAGRAMS_DIR) / diag_filename)
                        try:
                            self.crop_box(page_img_path, d_box, diag_path)
                            diagram_records.append(
                                QuestionDiagram(
                                    original_img_path=diag_path,
                                    cleaned_img_path=None,
                                    caption=diag.get("caption", f"Diagram for {q_label}"),
                                    order_index=d_idx,
                                )
                            )
                        except Exception as e:
                            logger.error(f"Failed to crop diagram: {e}")

                # 3. Match Marking Scheme
                ms_context = self.find_matching_marking_scheme(q_label, ms_dict)

                # 4. Optional Textbook RAG Anchor
                tb_context = None
                if not ms_context and textbook_rag_service:
                    try:
                        # Preliminary topic hint based on subject
                        excerpts = textbook_rag_service.retrieve_relevant_excerpts(
                            query_text=f"{paper.subject} {q_label}",
                            top_k=2,
                        )
                        if excerpts:
                            tb_context = "\n\n".join([f"[{e['book_title']} p.{e['page_number']}]\n{e['text']}" for e in excerpts])
                    except Exception as e:
                        logger.warning(f"Textbook RAG retrieval warning: {e}")

                # 5. Run Four-Layer Semantic Separation via Gemini 2.5 Flash
                try:
                    parse_result = await self.vision_parser.parse_question_snapshot(
                        snapshot_img_path=snap_path,
                        marking_scheme_context=ms_context,
                        subject_hint=paper.subject,
                        textbook_context=tb_context,
                    )
                except Exception as e:
                    logger.error(f"Vision parsing failed for {q_label}: {e}")
                    continue

                # 6. Save to Database
                question_obj = Question(
                    paper_id=paper.id,
                    question_number=parse_result.question_number or q_label,
                    subject=paper.subject or parse_result.subject,
                    marks_allocated=parse_result.marks_allocated,
                    marks_obtained=parse_result.marks_obtained,
                    snapshot_img_path=snap_path,
                    clean_question_md=parse_result.clean_question_md,
                    student_attempt_md=parse_result.student_attempt_md,
                    teacher_and_correction_md=parse_result.teacher_and_correction_md,
                    final_solution_md=parse_result.final_solution_md,
                    error_diagnosis=parse_result.error_diagnosis,
                    mastery_level=0,
                    review_count=0,
                    is_starred=False,
                )

                # Attach diagrams
                question_obj.diagrams = diagram_records

                # Link or create suggested topics
                for topic_name in parse_result.suggested_topics:
                    clean_topic_name = topic_name.strip()
                    existing_topic = db.query(Topic).filter(
                        Topic.name == clean_topic_name,
                        Topic.subject == question_obj.subject,
                    ).first()
                    if not existing_topic:
                        existing_topic = Topic(
                            name=clean_topic_name,
                            subject=question_obj.subject,
                        )
                        db.add(existing_topic)
                        db.flush()
                    question_obj.topics.append(existing_topic)

                db.add(question_obj)
                created_questions.append(question_obj)

        # Mark paper as parsed
        paper.is_parsed = True
        db.commit()

        # Clean temporary page images
        for _, page_img in rendered_pages:
            try:
                os.remove(page_img)
            except OSError:
                pass

        logger.info(f"Finished slicing and parsing paper {paper.title}: {len(created_questions)} questions created.")
        return created_questions
