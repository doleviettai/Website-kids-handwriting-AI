from __future__ import annotations

import io
import time
from typing import Any

import numpy as np
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from PIL import Image, ImageOps

from app.homework_grader.loader import homework_grader
from app.homework_grader.pipeline_grader import grade_homework_pages

router = APIRouter(prefix="/api/homework", tags=["homework-grader"])

VALID_GRADES = {"MAU_GIAO", "LOP_1", "LOP_2", "LOP_3", "LOP_4", "LOP_5"}
VALID_CONTENT_MODES = {"AUTO", "NONE", "DICTATION", "ESSAY"}
MAX_PAGES = 10


def _decode_upload_images(raw_pages: list[bytes]) -> list[np.ndarray]:
    decoded: list[np.ndarray] = []
    for raw in raw_pages:
        if not raw:
            continue
        try:
            with Image.open(io.BytesIO(raw)) as im:
                rgb = np.array(ImageOps.exif_transpose(im).convert("RGB"))
                decoded.append(rgb)
        except Exception as exc:
            raise HTTPException(422, "Ảnh trang vở không hợp lệ hoặc bị hỏng.") from exc
    if not decoded:
        raise HTTPException(422, "Vui lòng gửi ít nhất 1 ảnh trang vở hợp lệ.")
    return decoded


@router.get("/health")
def homework_health() -> dict[str, Any]:
    return homework_grader.status()


@router.post("/grade")
async def grade_homework(
    images: list[UploadFile] = File(...),
    grade_level: str = Form("LOP_1"),
    expected_text: str | None = Form(None),
    content_mode: str = Form("AUTO"),
    essay_prompt: str | None = Form(None),
) -> dict[str, Any]:
    if not homework_grader.is_ready():
        raise HTTPException(
            503,
            "Model chấm bài tập về nhà (ONNX) chưa sẵn sàng. Kiểm tra /api/homework/health.",
        )
    if not images:
        raise HTTPException(422, "Vui lòng chọn ít nhất 1 ảnh trang vở.")
    if len(images) > MAX_PAGES:
        raise HTTPException(422, f"Tối đa {MAX_PAGES} ảnh mỗi lượt chấm.")

    norm_grade = (grade_level or "LOP_1").strip().upper()
    if norm_grade not in VALID_GRADES:
        norm_grade = "LOP_1"
    norm_mode = (content_mode or "AUTO").strip().upper()
    if norm_mode not in VALID_CONTENT_MODES:
        norm_mode = "AUTO"

    raw_pages: list[bytes] = []
    for upload in images:
        raw = await upload.read()
        if raw:
            raw_pages.append(raw)

    pages_rgb = _decode_upload_images(raw_pages)
    clean_expected = (expected_text or "").strip() or None
    clean_prompt = (essay_prompt or "").strip() or None

    t0 = time.perf_counter()
    try:
        result = await run_in_threadpool(
            grade_homework_pages,
            pages_rgb,
            grade_level=norm_grade,
            expected_text=clean_expected,
            predictor=homework_grader.predictor,
            tier2b_predictor=homework_grader.tier2b_predictor,
            enable_tier2b=homework_grader.tier2b_predictor is not None,
            enable_groq_content=True,
            content_mode=norm_mode,
            essay_prompt=clean_prompt,
        )
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    except Exception as exc:
        raise HTTPException(503, f"Không thể chấm bài tập lúc này: {type(exc).__name__}") from exc

    result["elapsed_ms"] = round((time.perf_counter() - t0) * 1000.0, 1)
    # Keep response compact by stripping verbose per-page internals only if huge;
    # keep contract fields + content_grading + metrics intact.
    return result
