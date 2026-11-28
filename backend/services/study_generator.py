"""
Study Generator Service for STEM Mistake Notebook.
1. Generates similar variant practice questions (舉一反三變式題) targeting diagnosed misconceptions.
2. Synthesizes structured exam sprint study notes (考前衝刺講義) integrating mistake logs and textbook RAG.
"""

import os
import json
import logging
from typing import Dict, Any, List, Optional
import httpx
from sqlalchemy.orm import Session

from backend.config import settings
from backend.models import Question, Topic
from backend.services.textbook_rag import TextbookRAGService

logger = logging.getLogger(__name__)

SIMILAR_QUESTION_PROMPT = """You are a senior exam board question designer in STEM (Physics, Chemistry, Mathematics).
A student previously made a mistake on this question.
You need to generate an ORIGINAL VARIANT QUESTION (舉一反三變式題) testing the same fundamental physical/chemical principle,
specifically calibrated to verify if the student has overcome their diagnosed error.

Original Question Stem:
{original_question_md}

Student's Diagnosed Root Error:
{error_diagnosis}

Subject: {subject}
Topic: {topics}
{textbook_reference}

### REQUIREMENTS:
1. Alter the physical setting, boundary conditions, or numerical values, but preserve the underlying physical/chemical laws.
2. Specifically design the question so that the student's previous misconception ({error_diagnosis}) would lead to a wrong answer, while the correct conceptual model leads to success.
3. Use LaTeX math ($...$, $$...$$) and chemistry (\\ce{{...}}).
4. Provide a pristine question stem and a complete, rigorous model solution with method marks `[1M]` and accuracy marks `[1A]`.

### OUTPUT JSON SCHEMA:
Return ONLY valid JSON matching this schema:
{{
  "variant_question_md": "Markdown string of the new variant problem",
  "variant_solution_md": "Full step-by-step solution with [1M], [1A] marks",
  "pedagogical_objective": "1-2 sentences explaining how this variant targets the diagnosed error"
}}
"""

TOPIC_NOTES_PROMPT = """You are a master STEM tutor creating a high-impact Exam Sprint Handout (考前衝刺講義)
for a student preparing for upcoming final/board exams.

Subject: {subject}
Topic: {topic_name}

Textbook Theory & Definitions:
{textbook_excerpts}

Student's Personal Mistake History & Diagnoses in this Topic:
{mistake_summary}

### REQUIREMENTS:
Generate a structured, professional Markdown study guide with KaTeX formulas and mhchem notation:

# 📘 {topic_name} 考前衝刺必備講義

## 一、 核心定理與標準公式表 (Core Theorems & Formula Sheet)
- Essential laws, definitions, state symbols, and equations with SI units.

## 二、 我的高頻錯因避坑指南 (Pitfall Guide & Misconception Analysis)
- Based directly on the student's actual mistake records provided above.
- Create a Markdown comparison table:
  | ⚠️ 常見思維陷阱 / 易錯點 | ❌ 學生典型錯誤解法 | ✅ 標準規範解法與判斷準則 |
- Actionable mental checkpoints during exam time.

## 三、 精選重溫考題清單 (Curated Redo Problems)
- Key problem prompts from the mistake log to practice before the exam, highlighting what to watch out for.

Return ONLY clean Markdown.
"""


class StudyGeneratorService:
    def __init__(self, textbook_rag: Optional[TextbookRAGService] = None):
        self.gemini_api_key = settings.GEMINI_API_KEY
        self.deepseek_api_key = settings.DEEPSEEK_API_KEY
        self.gemini_base_url = os.getenv(
            "GEMINI_BASE_URL", "https://generativelanguage.googleapis.com/v1beta"
        )
        self.textbook_rag = textbook_rag or TextbookRAGService()

    async def generate_similar_question(
        self, question_id: int, db: Session
    ) -> Dict[str, Any]:
        """
        Generates a variant question based on a mistake question's physical model and error diagnosis.
        """
        question = db.query(Question).filter(Question.id == question_id).first()
        if not question:
            raise ValueError(f"Question {question_id} not found.")

        topic_names = [t.name for t in question.topics]

        # Retrieve relevant textbook principles
        tb_ref = ""
        try:
            excerpts = self.textbook_rag.retrieve_relevant_excerpts(
                query_text=f"{question.subject} {question.clean_question_md[:200]}",
                topics=topic_names,
                top_k=2,
            )
            if excerpts:
                tb_ref = "Textbook Principles:\n" + "\n\n".join([f"- {e['text']}" for e in excerpts])
        except Exception as e:
            logger.warning(f"RAG retrieval skipped during variant question generation: {e}")

        prompt = SIMILAR_QUESTION_PROMPT.format(
            original_question_md=question.clean_question_md,
            error_diagnosis=question.error_diagnosis,
            subject=question.subject,
            topics=", ".join(topic_names) if topic_names else "General",
            textbook_reference=tb_ref,
        )

        url = f"{self.gemini_base_url}/models/gemini-2.5-flash:generateContent?key={self.gemini_api_key}"
        payload = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {
                "response_mime_type": "application/json",
                "temperature": 0.3,
            },
        }

        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(url, json=payload)
            if resp.status_code != 200:
                raise RuntimeError(f"Gemini API error ({resp.status_code}): {resp.text}")

            data = resp.json()
            raw_text = data["candidates"][0]["content"]["parts"][0]["text"].strip()
            return json.loads(raw_text)

    async def generate_topic_study_notes(
        self, topic_id: int, db: Session
    ) -> Dict[str, Any]:
        """
        Synthesizes topic-wide exam notes combining all mistake entries under this topic
        and retrieved textbook chunks.
        """
        topic = db.query(Topic).filter(Topic.id == topic_id).first()
        if not topic:
            raise ValueError(f"Topic {topic_id} not found.")

        questions = topic.questions
        if not questions:
            raise ValueError(f"No mistake questions found under topic '{topic.name}'.")

        # Compile mistake summaries
        mistake_lines = []
        for idx, q in enumerate(questions, 1):
            mistake_lines.append(
                f"{idx}. [{q.question_number}] 錯因: {q.error_diagnosis}\n"
                f"   學生作答摘要: {q.student_attempt_md[:180]}...\n"
                f"   批改點: {q.teacher_and_correction_md[:120]}...\n"
            )
        mistake_summary = "\n".join(mistake_lines)

        # Retrieve textbook reference for this topic
        tb_excerpts = "No textbook excerpts available."
        try:
            excerpts = self.textbook_rag.retrieve_relevant_excerpts(
                query_text=f"{topic.subject} {topic.name} core principles and formulas",
                topics=[topic.name],
                top_k=4,
            )
            if excerpts:
                tb_excerpts = "\n\n".join([f"[{e['book_title']} p.{e['page_number']}]\n{e['text']}" for e in excerpts])
        except Exception as e:
            logger.warning(f"RAG retrieval skipped during study notes generation: {e}")

        prompt = TOPIC_NOTES_PROMPT.format(
            subject=topic.subject,
            topic_name=topic.name,
            textbook_excerpts=tb_excerpts,
            mistake_summary=mistake_summary,
        )

        url = f"{self.gemini_base_url}/models/gemini-2.5-flash:generateContent?key={self.gemini_api_key}"
        payload = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {
                "temperature": 0.2,
            },
        }

        async with httpx.AsyncClient(timeout=90.0) as client:
            resp = await client.post(url, json=payload)
            if resp.status_code != 200:
                raise RuntimeError(f"Gemini API error ({resp.status_code}): {resp.text}")

            data = resp.json()
            markdown_notes = data["candidates"][0]["content"]["parts"][0]["text"].strip()

            return {
                "topic_id": topic.id,
                "topic_name": topic.name,
                "subject": topic.subject,
                "question_count": len(questions),
                "notes_markdown": markdown_notes,
            }
