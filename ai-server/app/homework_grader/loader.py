from __future__ import annotations

from pathlib import Path
from typing import Any

import cv2

from app.homework_grader.content.groq_essay_grader import load_groq_api_key, load_groq_vision_model
from app.homework_grader.presentation.onnx_inference import OnnxPresentationPredictor, load_onnx_predictor
from app.homework_grader.strokes.onnx_tier2b import OnnxTier2BPredictor, load_tier2b_predictor

AI_SERVER_ROOT = Path(__file__).resolve().parents[2]
HOMEWORK_MODEL_DIR = AI_SERVER_ROOT / "model" / "homework_onnx"


class HomeworkGraderRuntime:
    """Singleton holder for Tier 1 + Tier 2B ONNX predictors loaded once at FastAPI startup."""

    def __init__(self, model_dir: Path = HOMEWORK_MODEL_DIR) -> None:
        self.model_dir = model_dir
        self.predictor: OnnxPresentationPredictor | None = None
        self.tier2b_predictor: OnnxTier2BPredictor | None = None
        self.error: str | None = None

    def load(self) -> None:
        cv2.setNumThreads(1)
        self.error = None
        try:
            self.predictor = load_onnx_predictor(self.model_dir, threads=None)
            self.tier2b_predictor = load_tier2b_predictor(self.model_dir)
        except Exception as exc:
            self.predictor = None
            self.tier2b_predictor = None
            self.error = f"{type(exc).__name__}: {exc}"

    def is_ready(self) -> bool:
        return self.predictor is not None

    def status(self) -> dict[str, Any]:
        return {
            "ready": self.predictor is not None,
            "tier1Loaded": self.predictor is not None,
            "tier2bLoaded": self.tier2b_predictor is not None,
            "modelVersion": (
                self.predictor.manifest.get("model_version", "ai-kid-2-grid-v2")
                if self.predictor is not None
                else None
            ),
            "writerDirtEnabled": bool(self.predictor.writer_dirt_enabled) if self.predictor is not None else False,
            "groqConfigured": bool(load_groq_api_key()),
            "groqVisionModel": load_groq_vision_model(),
            "error": self.error,
        }


homework_grader = HomeworkGraderRuntime()
