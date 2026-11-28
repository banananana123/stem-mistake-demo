"""
Vision Parser Service for STEM Mistake Notebook.
Implements the Four-Layer Semantic Separation Pipeline using Gemini 2.5 Flash,
with bulletproof LaTeX escaping, strict responseSchema, and optional DeepSeek Reasoner
integration for reverse-engineering missing marking schemes.
"""

import os
import re
import json
import base64
import logging
from typing import Optional, Dict, Any, List
from pathlib import Path
import httpx

from backend.schemas import FourLayerParseResult

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Strict STEM System Prompt
# ---------------------------------------------------------------------------
SYSTEM_PROMPT = """You are a world-class STEM education AI specialist and senior exam board grader (Physics, Chemistry, Mathematics).
Your task is to analyze scanned science exam question snapshot images containing:
1. Original printed question text and scientific diagrams.
2. The student's original handwritten attempt.
3. The teacher's red-pen grading (crosses, deductions, corrections, comments).
4. (Optional) Student's subsequent handwritten corrections.

You must perform a strict FOUR-LAYER SEMANTIC SEPARATION and return a valid JSON object matching the requested schema.

### FORMATTING RULES (CRITICAL):
1. Math Equations: ALWAYS use LaTeX syntax with single dollar signs `$ ... $` for inline math, and double dollar signs `$$ ... $$` for display equations.
2. Chemistry Formulas: KaTeX `mhchem` is supported. ALWAYS format chemical formulas, ions, and chemical reactions using `\\ce{...}`, for example:
   - `\\ce{2H2 + O2 -> 2H2O}`
   - `\\ce{Fe^{3+} + 3OH- -> Fe(OH)3 v}`
   - `\\ce{CuSO4 . 5H2O}`
3. Keep physical units inside math mode with proper spacing, e.g., `$9.81\\ \\text{m s}^{-2}$` or `$v = 15.0\\ \\text{m/s}$`.
4. Preserve question sub-part labels like (a), (b)(i), (ii).
5. JSON ESCAPING (CRITICAL): Ensure all backslashes in LaTeX (e.g., \\frac, \\text, \\theta, \\beta, \\ce) are properly double-escaped as `\\\\` in JSON string literals.

### FOUR-LAYER EXTRACTION SPECIFICATION:

1. `clean_question_md` (Layer 1 - Pristine Question):
   - Transcribe ONLY the printed question text, instructions, and sub-questions.
   - COMPLETELY IGNORE AND REMOVE all handwritten student pencil/pen strokes and teacher red marks.
   - Do not include student answers or hints here.

2. `student_attempt_md` (Layer 2 - Student's Original Attempt):
   - Faithfully transcribe the student's original handwritten derivation, equations, and answers.
   - Clearly pinpoint the exact step where the first mistake or conceptual flaw occurred using a prominent callout block:
     `> ⚠️ **錯誤分水嶺**: [詳細說明學生在該步驟的具體錯誤，例如：漏考慮滑輪繩索張力分量 / 誤用等速運動公式 / 忽略了可逆反應平衡常數]`

3. `teacher_and_correction_md` (Layer 3 - Teacher Feedback & Student Revision):
   - Transcribe all teacher red-ink annotations: score marks awarded/deducted, checkmarks, crosses, circling, and written commentary (e.g., "-2 分，未配平方程式").
   - Include any handwritten corrections written beside or underneath the original attempt by the student.

4. `final_solution_md` (Layer 4 - Authoritative Scoring Solution):
   - If a Marking Scheme is provided: Format the official answer rigorously with method marks `[1M]` and accuracy marks `[1A]`.
   - If NO Marking Scheme is provided: Anchor onto the teacher's red corrections and the student's corrected answer, and systematically reconstruct the complete, rigorous model solution with step-by-step scoring point allocations `[1M]`, `[1A]`, `[1]`.

5. `error_diagnosis` (Core Root Cause):
   - Exactly one concise sentence identifying the core root cause (e.g., `概念混淆：誤將瞬時速度當作平均速度代入動量守恆`, `粗心計算：分母展開時符號錯誤`, `原理未掌握：未考慮熱化學反應焓變的正負號`).

6. `suggested_topics`:
   - An array of 1 to 4 syllabus topics in English (e.g., `["Mechanics", "Conservation of Momentum"]`, `["Physical Chemistry", "Chemical Equilibrium"]`).
"""

# Gemini 2.5 Flash Structured Response Schema definition
GEMINI_RESPONSE_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "question_number": {"type": "STRING"},
        "subject": {"type": "STRING"},
        "marks_allocated": {"type": "NUMBER"},
        "marks_obtained": {"type": "NUMBER"},
        "clean_question_md": {"type": "STRING"},
        "student_attempt_md": {"type": "STRING"},
        "teacher_and_correction_md": {"type": "STRING"},
        "final_solution_md": {"type": "STRING"},
        "error_diagnosis": {"type": "STRING"},
        "suggested_topics": {
            "type": "ARRAY",
            "items": {"type": "STRING"},
        },
    },
    "required": [
        "clean_question_md",
        "student_attempt_md",
        "teacher_and_correction_md",
        "final_solution_md",
        "error_diagnosis",
        "suggested_topics",
    ],
}

REVERSE_REASONING_PROMPT = """You are DeepSeek-Reasoner, an expert exam syllabus architect and chief STEM grader.
The student has submitted a mistake entry from a paper where NO OFFICIAL MARKING SCHEME is available.
We have extracted the clean question prompt, the student's mistaken attempt, and the teacher's red corrections.

{textbook_context_block}

Your objective:
Using the teacher's corrections as the verified ground-truth anchor (and aligning with textbook principles provided above),
perform rigorous step-by-step derivation to produce the complete, authoritative standard solution (`final_solution_md`)
with explicit grading rubric brackets:
- `[1M]` for valid mathematical/physical method or formula setup
- `[1A]` for correct intermediate or final algebraic/numerical value with correct units and significant figures
- `[1]` for clear reasoning, stated assumption, or correct chemical state symbol

Input Context:
- Subject: {subject}
- Clean Question:
{clean_question_md}

- Student's Handwritten Mistake & Watershed:
{student_attempt_md}

- Teacher's Red Ink & Corrections:
{teacher_and_correction_md}

Output: Return ONLY the standard solution markdown text containing LaTeX math ($...$, $$...$$) and chemistry (\\ce{{...}}) with explicit `[1M]`, `[1A]` marks at the end of each scored step.
"""


class VisionParserService:
    def __init__(self):
        self.gemini_api_key = os.getenv("GEMINI_API_KEY", "")
        self.deepseek_api_key = os.getenv("DEEPSEEK_API_KEY", "")
        self.gemini_base_url = os.getenv(
            "GEMINI_BASE_URL", "https://generativelanguage.googleapis.com/v1beta"
        )
        self.deepseek_base_url = os.getenv("DEEPSEEK_BASE_URL", "https://api.deepseek.com")

    def _encode_image_to_base64(self, image_path: str) -> tuple[str, str]:
        """Reads local image and returns (base64_str, mime_type)."""
        path = Path(image_path)
        if not path.exists():
            raise FileNotFoundError(f"Image not found at path: {image_path}")

        ext = path.suffix.lower()
        mime_map = {
            ".png": "image/png",
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".webp": "image/webp",
        }
        mime_type = mime_map.get(ext, "image/jpeg")

        with open(path, "rb") as f:
            b64_data = base64.b64encode(f.read()).decode("utf-8")
        return b64_data, mime_type

    async def parse_question_snapshot(
        self,
        snapshot_img_path: str,
        marking_scheme_context: Optional[str] = None,
        subject_hint: Optional[str] = None,
        textbook_context: Optional[str] = None,
    ) -> FourLayerParseResult:
        """
        Main pipeline:
        1. Encodes snapshot image.
        2. Calls Gemini 2.5 Flash for vision extraction and 4-layer separation.
        3. If no marking scheme is provided:
           - Injects textbook context (if available).
           - Calls DeepSeek Reasoner for deep pedagogical reverse derivation.
        4. Validates and returns FourLayerParseResult with bulletproof LaTeX JSON parsing.
        """
        if not self.gemini_api_key:
            raise ValueError("GEMINI_API_KEY is not set in environment variables.")

        b64_image, mime_type = self._encode_image_to_base64(snapshot_img_path)

        user_content_prompt = "Please parse this exam question snapshot into the required four-layer JSON structure."
        if subject_hint:
            user_content_prompt += f"\nSubject Hint: {subject_hint}"
        if marking_scheme_context:
            user_content_prompt += f"\nOfficial Marking Scheme Reference:\n{marking_scheme_context}"
        else:
            user_content_prompt += (
                "\nNote: No official Marking Scheme PDF is provided for this question. "
                "Please deduce the standard solution based on the teacher's red-pen corrections."
            )
        if textbook_context:
            user_content_prompt += f"\nRelevant Textbook Reference Excerpts:\n{textbook_context}"

        # Call Gemini 2.5 Flash via REST API with strict responseSchema
        gemini_response_json = await self._call_gemini_2_5_flash(
            b64_image=b64_image,
            mime_type=mime_type,
            user_prompt=user_content_prompt,
        )

        # Parse extracted JSON into dict with LaTeX escape fallback
        result_data = self._clean_and_parse_json(gemini_response_json)

        # DeepSeek Reasoner Reverse Expansion (if no marking scheme and DEEPSEEK_API_KEY is configured)
        if not marking_scheme_context and self.deepseek_api_key:
            try:
                logger.info("Calling DeepSeek Reasoner for deep step reverse derivation with textbook anchor...")
                enhanced_solution = await self._call_deepseek_reasoner(
                    subject=result_data.get("subject", subject_hint or "Physics"),
                    clean_question_md=result_data.get("clean_question_md", ""),
                    student_attempt_md=result_data.get("student_attempt_md", ""),
                    teacher_and_correction_md=result_data.get("teacher_and_correction_md", ""),
                    textbook_context=textbook_context,
                )
                if enhanced_solution and len(enhanced_solution.strip()) > 20:
                    result_data["final_solution_md"] = enhanced_solution.strip()
            except Exception as e:
                logger.warning(f"DeepSeek Reasoner step expansion failed, keeping Gemini solution: {e}")

        return FourLayerParseResult(**result_data)

    async def _call_gemini_2_5_flash(
        self, b64_image: str, mime_type: str, user_prompt: str
    ) -> str:
        """Invokes gemini-2.5-flash with structured JSON response and responseSchema."""
        url = f"{self.gemini_base_url}/models/gemini-2.5-flash:generateContent?key={self.gemini_api_key}"

        payload = {
            "contents": [
                {
                    "role": "user",
                    "parts": [
                        {
                            "inline_data": {
                                "mime_type": mime_type,
                                "data": b64_image,
                            }
                        },
                        {"text": user_prompt},
                    ],
                }
            ],
            "system_instruction": {"parts": [{"text": SYSTEM_PROMPT}]},
            "generationConfig": {
                "response_mime_type": "application/json",
                "response_schema": GEMINI_RESPONSE_SCHEMA,
                "temperature": 0.1,
            },
        }

        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(url, json=payload)
            if resp.status_code != 200:
                raise RuntimeError(
                    f"Gemini 2.5 Flash API error ({resp.status_code}): {resp.text}"
                )

            data = resp.json()
            try:
                candidate = data["candidates"][0]
                text_response = candidate["content"]["parts"][0]["text"]
                return text_response
            except (KeyError, IndexError) as err:
                raise RuntimeError(f"Unexpected response format from Gemini: {data}") from err

    async def _call_deepseek_reasoner(
        self,
        subject: str,
        clean_question_md: str,
        student_attempt_md: str,
        teacher_and_correction_md: str,
        textbook_context: Optional[str] = None,
    ) -> str:
        """
        Invokes DeepSeek Reasoner (deepseek-reasoner) to reverse-engineer standard steps
        and scoring allocations [1M], [1A].
        """
        url = f"{self.deepseek_base_url}/chat/completions"
        headers = {
            "Authorization": f"Bearer {self.deepseek_api_key}",
            "Content-Type": "application/json",
        }

        tb_block = ""
        if textbook_context:
            tb_block = f"Textbook Standard Formula & Theory Anchor:\n{textbook_context}\n"

        prompt = REVERSE_REASONING_PROMPT.format(
            subject=subject,
            clean_question_md=clean_question_md,
            student_attempt_md=student_attempt_md,
            teacher_and_correction_md=teacher_and_correction_md,
            textbook_context_block=tb_block,
        )

        payload = {
            "model": "deepseek-reasoner",
            "messages": [
                {"role": "user", "content": prompt}
            ],
            "temperature": 0.2,
        }

        async with httpx.AsyncClient(timeout=90.0) as client:
            resp = await client.post(url, json=payload, headers=headers)
            if resp.status_code != 200:
                raise RuntimeError(
                    f"DeepSeek Reasoner API error ({resp.status_code}): {resp.text}"
                )

            data = resp.json()
            content = data["choices"][0]["message"]["content"]
            return content

    def _clean_and_parse_json(self, raw_text: str) -> Dict[str, Any]:
        """
        Cleans potential markdown wrapping and parses raw JSON string safely.
        Contains a specialized Safety Regex Fallback for unescaped LaTeX backslashes
        (\\frac, \\theta, \\ce, \\text, \\beta, etc.) that would otherwise break json.loads.
        """
        text = raw_text.strip()
        if text.startswith("```json"):
            text = text[7:]
        elif text.startswith("```"):
            text = text[3:]
        if text.endswith("```"):
            text = text[:-3]
        text = text.strip()

        # Attempt 1: Standard direct JSON parse
        try:
            return json.loads(text)
        except json.JSONDecodeError as err:
            logger.warning(f"Standard JSON decode failed ({err}). Applying LaTeX backslash safety repair...")

        # Attempt 2: LaTeX Safety Preprocessing
        # Fix unescaped backslashes: replace single backslash that is NOT followed by valid JSON escape chars ("\ / b f n r t u)
        # e.g., \frac -> \\frac, \theta -> \\theta, \ce -> \\ce, \left -> \\left
        repaired_text = self._repair_latex_json_escapes(text)
        try:
            return json.loads(repaired_text)
        except json.JSONDecodeError as err2:
            logger.error(f"Failed to parse repaired JSON: {err2}\nRaw snippet: {text[:500]}")
            # Final fallback: strip illegal control characters and parse
            sanitized = re.sub(r'[\x00-\x1f\x7f-\x9f]', lambda m: '\n' if m.group() in '\n\r' else ' ', repaired_text)
            return json.loads(sanitized)

    @staticmethod
    def _repair_latex_json_escapes(json_str: str) -> str:
        """
        Scans a JSON string and escapes unescaped LaTeX backslashes inside string literals.
        Specifically handles commands whose first letter coincides with JSON escapes (b, f, n, r, t)
        like \\frac, \\text, \\theta, \\beta, \\rho, as well as general LaTeX escapes like \\ce, \\alpha.
        """
        latex_conflicts = [
            "frac", "flat", "forall", "frown",
            "theta", "text", "tan", "tau", "times", "to", "top", "triangle", "tilde", "therefore",
            "beta", "bar", "begin", "bmatrix", "bold", "boldsymbol", "bullet", "bmod", "big", "Big",
            "nu", "neq", "nabla", "neg", "notin", "natural",
            "rho", "rightarrow", "rangle", "right", "rfloor", "rceil"
        ]
        # Repair conflict commands first
        for cmd in latex_conflicts:
            json_str = re.sub(r"(?<!\\)\\" + cmd + r"\b", r"\\\\" + cmd, json_str)

        # Repair any remaining unescaped backslashes not followed by valid JSON escape chars
        pattern = r'\\(?![\\"/bfnrt]|u[0-9a-fA-F]{4})'
        return re.sub(pattern, r'\\\\', json_str)
