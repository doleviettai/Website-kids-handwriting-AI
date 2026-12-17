"""Pure ONNX Runtime CPU inference for Tier 2B Stroke Quality CNN (zero PyTorch dependency).

Gracefully disables itself when `models/onnx/tier2b_stroke_net.onnx` is not yet trained,
so the production pipeline runs seamlessly on Tier 2A until Tier 2B weights are exported.
"""
from __future__ import annotations

from dataclasses import dataclass
import json
from pathlib import Path
from typing import Any

import numpy as np
import onnxruntime as ort

from .crop_exporter_2b import build_2ch_crop_128, nearest_printed_baseline
from .glyph_extractor import GlyphInfo

DEFAULT_DEFECT_NAMES = ("WRONG_HEIGHT_GRID", "BASELINE_DRIFT", "BAD_SHAPE_OR_LOOP", "POOR_PROPORTION")


@dataclass
class OnnxTier2BPredictor:
    session: ort.InferenceSession
    manifest: dict[str, Any]
    defect_names: tuple[str, ...]
    defect_threshold: float
    window_oly: float
    baseline_frac: float


def load_tier2b_predictor(
    model_dir: str | Path = "models/onnx",
    manifest_name: str = "tier2b_manifest.json",
    threads: int = 4,
) -> OnnxTier2BPredictor | None:
    """Load `tier2b_stroke_net.onnx` if present; otherwise return None for graceful fallback."""
    mdir = Path(model_dir)
    manifest_path = mdir / manifest_name
    if not manifest_path.is_file():
        return None
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    onnx_path = mdir / manifest.get("onnx_file", "tier2b_stroke_net.onnx")
    if not onnx_path.is_file():
        return None

    opts = ort.SessionOptions()
    if threads and threads > 0:
        opts.intra_op_num_threads = int(threads)
        opts.inter_op_num_threads = 1
    session = ort.InferenceSession(str(onnx_path), sess_options=opts, providers=["CPUExecutionProvider"])
    return OnnxTier2BPredictor(
        session=session,
        manifest=manifest,
        defect_names=tuple(manifest.get("defect_names", DEFAULT_DEFECT_NAMES)),
        defect_threshold=float(manifest.get("defect_threshold", 0.55)),
        window_oly=float(manifest.get("window_oly", 9.5)),
        baseline_frac=float(manifest.get("baseline_frac", 0.64)),
    )


def _sigmoid(x: np.ndarray) -> np.ndarray:
    x_clip = np.clip(x, -60.0, 60.0)
    return 1.0 / (1.0 + np.exp(-x_clip))


def _softmax(x: np.ndarray) -> np.ndarray:
    e = np.exp(x - np.max(x, axis=-1, keepdims=True))
    return e / np.maximum(1e-9, np.sum(e, axis=-1, keepdims=True))


def evaluate_strokes_2b_onnx(
    predictor: OnnxTier2BPredictor | None,
    handwriting_mask: np.ndarray,
    glyphs: list[GlyphInfo],
    grid_pitch_px: float | None,
    major_baselines_y: list[float] | None = None,
    max_glyphs: int = 84,
) -> dict[str, Any]:
    """Batch-score all glyph crops on CPU via Tier 2B ONNX."""
    if predictor is None or grid_pitch_px is None or grid_pitch_px < 6.0 or not glyphs:
        return {"enabled": False, "stroke_quality_score_2b": None, "defect_rates": {}, "confidence": 0.0}

    pitch = float(grid_pitch_px)
    work_glyphs = glyphs
    if len(work_glyphs) > max_glyphs:
        idxs = np.linspace(0, len(work_glyphs) - 1, max_glyphs, dtype=int)
        work_glyphs = [work_glyphs[i] for i in idxs]

    batch_arr = np.stack([
        build_2ch_crop_128(
            handwriting_mask,
            g,
            pitch,
            size=128,
            window_oly=predictor.window_oly,
            baseline_frac=predictor.baseline_frac,
            snap_baseline_y=nearest_printed_baseline(
                g.baseline_y,
                major_baselines_y,
                pitch,
                glyph_bbox=g.bbox,
                expected_char=g.expected_char,
                glyph_mask=g.mask_crop,
                allow_half_block=False,
            ),
        )
        for g in work_glyphs
    ], axis=0).astype(np.float32) / 255.0

    q_logits, q_score, d_logits = predictor.session.run(None, {"input": batch_arr})
    q_probs = _softmax(q_logits)  # [N, 3]: POOR, FAIR, GOOD
    d_probs = _sigmoid(d_logits)  # [N, 4]

    # Combine ordinal probability expectation (0.35*POOR + 0.72*FAIR + 0.96*GOOD) with direct reg score
    ord_score = q_probs[:, 0] * 0.35 + q_probs[:, 1] * 0.72 + q_probs[:, 2] * 0.96
    combined = 0.5 * ord_score + 0.5 * q_score.reshape(-1)
    page_score_100 = int(round(float(np.clip(np.median(combined) * 100.0, 20.0, 100.0))))
    conf = float(np.mean(np.max(q_probs, axis=1)))

    defect_rates = {
        name: round(float(np.mean(d_probs[:, i] >= predictor.defect_threshold)), 3)
        for i, name in enumerate(predictor.defect_names)
        if i < d_probs.shape[1]
    }
    return {
        "enabled": True,
        "model_version": predictor.manifest.get("model_version", "tier2b-stroke-v1"),
        "glyph_count": len(work_glyphs),
        "stroke_quality_score_2b": page_score_100,
        "confidence": round(conf, 3),
        "class_probs_mean": {
            "POOR": round(float(q_probs[:, 0].mean()), 3),
            "FAIR": round(float(q_probs[:, 1].mean()), 3),
            "GOOD": round(float(q_probs[:, 2].mean()), 3),
        },
        "defect_rates": defect_rates,
    }
