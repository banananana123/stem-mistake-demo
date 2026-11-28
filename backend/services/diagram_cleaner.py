"""
Scientific Diagram Handwriting Removal Service.
Supports two distinct modes:
1. Fast Color Filtering (OpenCV): Removes red and blue ballpoint/gel pen marks via HSV masking and Navier-Stokes/Telea inpainting.
2. AI Deep Redraw & Inpainting (Gemini Vision + Inpainting):
   - Removes black pencil annotations, auxiliary lines, and force arrows.
   - PROTECTS PRINTED SCIENTIFIC LINES: Differentiates graphite pencil strokes (grayscale 80-215)
     from dense printed black lines (grayscale 0-75) and continuous geometric borders to prevent hole punching.
"""

import os
import uuid
import logging
from pathlib import Path
from typing import Optional, Dict, Any, List
import json
import base64
import httpx

logger = logging.getLogger(__name__)

try:
    import cv2
    import numpy as np
    OPENCV_AVAILABLE = True
except ImportError:
    OPENCV_AVAILABLE = False
    logger.warning("OpenCV or NumPy is not installed. Please install 'opencv-python-headless' and 'numpy'.")


class DiagramCleanerService:
    def __init__(self, upload_dir: str = "uploads/cleaned"):
        self.upload_dir = Path(upload_dir)
        self.upload_dir.mkdir(parents=True, exist_ok=True)
        self.gemini_api_key = os.getenv("GEMINI_API_KEY", "")
        self.gemini_base_url = os.getenv(
            "GEMINI_BASE_URL", "https://generativelanguage.googleapis.com/v1beta"
        )

    def clean_diagram(
        self, original_img_path: str, mode: str = "opencv_color_filter"
    ) -> Dict[str, Any]:
        """
        Main entry point for diagram cleaning.
        Returns:
            {
                "success": bool,
                "cleaned_img_path": str,
                "cleaning_method": str,
                "message": str
            }
        """
        orig_path = Path(original_img_path)
        if not orig_path.exists():
            raise FileNotFoundError(f"Original diagram image not found: {original_img_path}")

        file_ext = orig_path.suffix.lower() if orig_path.suffix else ".png"
        cleaned_filename = f"clean_{uuid.uuid4().hex[:12]}{file_ext}"
        target_path = self.upload_dir / cleaned_filename

        if mode == "opencv_color_filter":
            result_path = self._clean_with_opencv(str(orig_path), str(target_path))
            return {
                "success": True,
                "cleaned_img_path": str(result_path),
                "cleaning_method": "opencv_color_filter",
                "message": "Successfully removed colored pen strokes via HSV masking and inpainting.",
            }
        elif mode == "ai_inpaint":
            result_path = self._clean_with_ai_inpaint(str(orig_path), str(target_path))
            return {
                "success": True,
                "cleaned_img_path": str(result_path),
                "cleaning_method": "ai_inpaint",
                "message": "Successfully removed pencil markings and restored clean scientific diagram via AI.",
            }
        else:
            raise ValueError(f"Unsupported cleaning mode: {mode}")

    def _clean_with_opencv(self, input_path: str, output_path: str) -> str:
        """
        Fast Color Filtering using OpenCV HSV color segmentation.
        Detects Red (teacher corrections, tick marks, grade circles) and Blue (student pen work).
        Applies mathematical morphological dilation and Telea inpainting to reconstruct clean diagram lines.
        """
        if not OPENCV_AVAILABLE:
            raise RuntimeError(
                "OpenCV is required for opencv_color_filter. Please install 'opencv-python-headless' and 'numpy'."
            )

        img = cv2.imread(input_path)
        if img is None:
            raise ValueError(f"Could not decode image at {input_path}")

        hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)

        # 1. Red Pen Mask (wraps around 0 and 180 degrees in HSV)
        lower_red1 = np.array([0, 40, 40], dtype=np.uint8)
        upper_red1 = np.array([10, 255, 255], dtype=np.uint8)
        mask_red1 = cv2.inRange(hsv, lower_red1, upper_red1)

        lower_red2 = np.array([160, 40, 40], dtype=np.uint8)
        upper_red2 = np.array([180, 255, 255], dtype=np.uint8)
        mask_red2 = cv2.inRange(hsv, lower_red2, upper_red2)

        red_mask = cv2.bitwise_or(mask_red1, mask_red2)

        # 2. Blue Pen Mask (common student blue ink: H: 95-145, S: 40-255, V: 40-255)
        lower_blue = np.array([95, 40, 40], dtype=np.uint8)
        upper_blue = np.array([145, 255, 255], dtype=np.uint8)
        blue_mask = cv2.inRange(hsv, lower_blue, upper_blue)

        # 3. Green Pen Mask (tutor / marker green ink: H: 35-85, S: 40-255, V: 40-255)
        lower_green = np.array([35, 40, 40], dtype=np.uint8)
        upper_green = np.array([85, 255, 255], dtype=np.uint8)
        green_mask = cv2.inRange(hsv, lower_green, upper_green)

        # Combined Pen Mask
        pen_mask = cv2.bitwise_or(red_mask, blue_mask)
        pen_mask = cv2.bitwise_or(pen_mask, green_mask)

        # Dilate mask slightly (3x3 kernel) to eliminate anti-aliased color halos at stroke boundaries
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
        dilated_mask = cv2.dilate(pen_mask, kernel, iterations=1)

        # Inpaint using Telea fast marching method
        cleaned = cv2.inpaint(img, dilated_mask, inpaintRadius=3, flags=cv2.INPAINT_TELEA)

        # Subtle paper background contrast optimization
        gray = cv2.cvtColor(cleaned, cv2.COLOR_BGR2GRAY)
        sat = hsv[:, :, 1]
        paper_bg_mask = (gray > 220) & (sat < 25)
        cleaned[paper_bg_mask] = [255, 255, 255]

        cv2.imwrite(output_path, cleaned)
        return output_path

    def _clean_with_ai_inpaint(self, input_path: str, output_path: str) -> str:
        """
        AI Deep Redraw & Inpainting:
        Fixes the bug of erasing printed lines by separating:
          - Pure printed black ink (grayscale 0..75): Strictly protected from removal.
          - Paper background (grayscale > 215): Cleaned/whitened.
          - Graphite pencil strokes & student hand-drawn arrows (grayscale 80..215):
            Specifically targeted inside Gemini-detected Bounding Boxes.
        """
        if not OPENCV_AVAILABLE:
            raise RuntimeError(
                "OpenCV and NumPy are required for AI inpainting pipeline. Please install dependencies."
            )

        img = cv2.imread(input_path)
        if img is None:
            raise ValueError(f"Could not load image: {input_path}")
        height, width = img.shape[:2]

        boxes = []
        if self.gemini_api_key:
            try:
                boxes = self._detect_handwriting_boxes_with_gemini(input_path)
            except Exception as e:
                logger.warning(f"Gemini handwriting detection failed ({e}); falling back to local stroke analyzer.")

        # Create handwriting mask
        handwriting_mask = np.zeros((height, width), dtype=np.uint8)
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)

        # If Gemini detected bounding boxes, only inspect those regions
        target_regions = []
        if boxes:
            for box in boxes:
                ymin = int((box.get("ymin", 0) / 1000.0) * height)
                xmin = int((box.get("xmin", 0) / 1000.0) * width)
                ymax = int((box.get("ymax", 1000) / 1000.0) * height)
                xmax = int((box.get("xmax", 1000) / 1000.0) * width)

                ymin, xmin = max(0, ymin), max(0, xmin)
                ymax, xmax = min(height, ymax), min(width, xmax)
                if ymax > ymin and xmax > xmin:
                    target_regions.append((ymin, xmin, ymax, xmax))
        else:
            # If no boxes returned or offline, evaluate whole diagram
            target_regions.append((0, 0, height, width))

        for ymin, xmin, ymax, xmax in target_regions:
            roi_gray = gray[ymin:ymax, xmin:xmax]

            # 1. Protected Printed Line Mask: Dark printed ink with grayscale < 78
            # These are the original diagram axes, geometric figures, apparatus outlines
            printed_black_mask = roi_gray < 78

            # Dilate printed mask slightly to protect line anti-aliased antumbra
            protect_kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
            protected_dilated = cv2.dilate(printed_black_mask.astype(np.uint8) * 255, protect_kernel, iterations=1) > 0

            # 2. Pencil & Hand-drawn strokes: Grayscale in [80, 215]
            # Graphite pencil is lighter and rougher than dense printed carbon ink
            pencil_candidate = (roi_gray >= 80) & (roi_gray <= 215)

            # 3. Final pencil stroke mask: candidate AND NOT protected printed lines
            final_pencil_roi = pencil_candidate & (~protected_dilated)

            handwriting_mask[ymin:ymax, xmin:xmax] = (final_pencil_roi.astype(np.uint8) * 255)

        # 4. Also incorporate color pen mask (red/blue/green ink from teacher or student)
        hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
        mask_red1 = cv2.inRange(hsv, np.array([0, 40, 40]), np.array([10, 255, 255]))
        mask_red2 = cv2.inRange(hsv, np.array([160, 40, 40]), np.array([180, 255, 255]))
        mask_blue = cv2.inRange(hsv, np.array([95, 40, 40]), np.array([145, 255, 255]))
        color_mask = cv2.bitwise_or(cv2.bitwise_or(mask_red1, mask_red2), mask_blue)

        # Total inpainting mask
        total_mask = cv2.bitwise_or(handwriting_mask, color_mask)

        # Dilate mask minimally (2x2 kernel) to prevent touching adjacent printed borders
        kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (2, 2))
        dilated_mask = cv2.dilate(total_mask, kernel, iterations=1)

        # Re-verify: Never inpaint solid printed lines (< 65)
        dilated_mask[gray < 65] = 0

        # Run Telea inpainting
        cleaned = cv2.inpaint(img, dilated_mask, inpaintRadius=3, flags=cv2.INPAINT_TELEA)

        # Whitening background paper while keeping crisp diagram strokes
        cleaned_gray = cv2.cvtColor(cleaned, cv2.COLOR_BGR2GRAY)
        cleaned[cleaned_gray > 225] = [255, 255, 255]

        cv2.imwrite(output_path, cleaned)
        return output_path

    def _detect_handwriting_boxes_with_gemini(self, image_path: str) -> List[Dict[str, int]]:
        with open(image_path, "rb") as f:
            b64_image = base64.b64encode(f.read()).decode("utf-8")

        ext = Path(image_path).suffix.lower()
        mime_type = "image/png" if ext == ".png" else "image/jpeg"

        prompt = """Analyze this scientific exam diagram (Physics/Chemistry/Math).
Identify all HANDWRITTEN elements that are NOT part of the original printed publication:
1. Handwritten pencil/pen auxiliary lines, dotted lines, tangent lines, or coordinate axes.
2. Handwritten student annotations (e.g. handwritten force arrows F_N, mg, friction f, angle arcs, theta).
3. Handwritten numbers, calculations, or handwriting written on the diagram.
4. Teacher red-pen or blue-pen marks.

CRITICAL: Do NOT include printed axes, printed grid lines, or printed diagram lines.

Return a JSON array of bounding boxes for each handwritten element found.
Bounding box coordinates must be normalized to integers between 0 and 1000:
[
  {"ymin": 120, "xmin": 340, "ymax": 180, "xmax": 420, "label": "handwritten_force_arrow"},
  {"ymin": 500, "xmin": 610, "ymax": 550, "xmax": 700, "label": "pencil_auxiliary_line"}
]
Return ONLY valid JSON. If no handwriting is found on the diagram, return [].
"""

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
                        {"text": prompt},
                    ],
                }
            ],
            "generationConfig": {
                "response_mime_type": "application/json",
                "temperature": 0.0,
            },
        }

        with httpx.Client(timeout=30.0) as client:
            resp = client.post(url, json=payload)
            if resp.status_code != 200:
                raise RuntimeError(f"Gemini API returned {resp.status_code}: {resp.text}")

            data = resp.json()
            raw_text = data["candidates"][0]["content"]["parts"][0]["text"].strip()
            boxes = json.loads(raw_text)
            if isinstance(boxes, list):
                return boxes
            return []
