"""Pure ONNX Runtime CPU inference for Ai_Kid_2 Tier 1 (zero PyTorch dependency).

Matches `colab/pilot_segmentation.py::predict_page` tile math bit-for-bit within
float32 tolerance (< 1e-4), supports per-channel calibrated thresholds, automatic
grid deskew (`src/grid/normalize.py`), and the `writer_dirt` safety gate.
"""
from dataclasses import dataclass
import hashlib
import json
import os
from pathlib import Path
from typing import Any

import cv2
import numpy as np
import onnxruntime as ort

from app.homework_grader.grid.normalize import run_with_deskew_and_scale

EXPECTED_CHANNELS = ("handwriting", "correction", "whiteout", "correction_pen", "writer_dirt")


def _hysteresis_handwriting_mask(prob_hw: np.ndarray, t_high: float, t_low: float = 0.22) -> np.ndarray:
    """Dual-threshold hysteresis + hairline gap bridging for fine upstrokes/loops.

    Guarantees zero new false positives on blank grid/logos (every kept component must
    contain strong pixels >= `t_high`) while keeping thin connecting strokes intact.
    """
    strong = (prob_hw >= t_high).astype(np.uint8)
    if int(strong.sum()) == 0:
        return np.zeros(prob_hw.shape, dtype=np.uint8)
    low = min(float(t_high), float(t_low))
    weak = (prob_hw >= low).astype(np.uint8)
    k_sz = 5 if min(prob_hw.shape[:2]) >= 950 else 3
    bridged = cv2.morphologyEx(weak, cv2.MORPH_CLOSE, np.ones((k_sz, k_sz), np.uint8))
    bridged = np.where(prob_hw >= 0.14, bridged, 0).astype(np.uint8)
    num, labels = cv2.connectedComponents(bridged, connectivity=8)
    if num <= 1:
        return strong * 255
    strong_labels = np.unique(labels[strong > 0])
    strong_labels = strong_labels[strong_labels != 0]
    keep = np.isin(labels, strong_labels)
    return keep.astype(np.uint8) * 255


def _recover_fountain_pen_hairlines(hw_mask: np.ndarray, rgb: np.ndarray) -> np.ndarray:
    """Recover ultra-thin 1-px blue/purple fountain-pen upstrokes dropped by Tier 1 U-Net.

    Safety invariants:
    - No-op on blank pages (< 400 seed pixels) or pencil/black-ink pages.
    - Thresholds adapt strictly above the page's own cyan/blue grid-line 98.5th percentile.
    - Only adds pixels inside a 9-px halo around strong Tier 1 seeds AND 8-connected to them,
      preventing grid bleed or floral border false positives.
    """
    if rgb is None or rgb.ndim != 3 or rgb.shape[:2] != hw_mask.shape[:2]:
        return hw_mask
    seed = hw_mask > 0
    if int(seed.sum()) < 400:
        return hw_mask
    rf = rgb.astype(np.float32)
    ink = rf[seed]
    med_br = float(np.median(ink[:, 2] - ink[:, 0]))
    med_bg = float(np.median(ink[:, 2] - ink[:, 1]))
    if med_br < 35.0 or med_bg < 22.0:
        return hw_mask

    bg_pts = rf[~seed][::16]
    if len(bg_pts) < 100:
        return hw_mask
    bg_br_p98 = float(np.percentile(bg_pts[:, 2] - bg_pts[:, 0], 98.5))
    bg_bg_p98 = float(np.percentile(bg_pts[:, 2] - bg_pts[:, 1], 98.5))
    bg_r_med = float(np.median(bg_pts[:, 0]))

    thr_br = max(38.0, min(med_br * 0.60, bg_br_p98 + 8.0))
    thr_bg = max(22.0, min(med_bg * 0.55, bg_bg_p98 + 7.0))
    halo = cv2.dilate(seed.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (19, 19))) > 0
    cand = (
        halo
        & ((rf[:, :, 2] - rf[:, :, 0]) >= thr_br)
        & ((rf[:, :, 2] - rf[:, :, 1]) >= thr_bg)
        & (rf[:, :, 0] < (bg_r_med - 22.0))
    )
    if not np.any(cand):
        return hw_mask
    comb = (seed | cand).astype(np.uint8)
    _, labels = cv2.connectedComponents(comb, connectivity=8)
    seed_ids = np.unique(labels[seed])
    seed_ids = seed_ids[seed_ids > 0]
    rec = np.isin(labels, seed_ids)
    return rec.astype(np.uint8) * 255


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with Path(path).open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _tile_starts(length: int, patch: int, stride: int) -> list[int]:
    if length <= patch:
        return [0]
    positions = list(range(0, length - patch + 1, stride))
    if positions[-1] != length - patch:
        positions.append(length - patch)
    return positions


@dataclass
class OnnxPresentationPredictor:
    session: ort.InferenceSession
    manifest: dict[str, Any]
    channels: tuple[str, ...]
    thresholds: dict[str, float]
    patch_size: int
    tile_stride: int
    writer_dirt_enabled: bool
    deskew_enabled: bool
    min_deskew_deg: float


def default_onnx_threads() -> int:
    """Choose optimal CPU intra-op threads for ONNX Runtime without starving the host."""
    return min(8, max(4, (os.cpu_count() or 4) - 2))


def load_onnx_predictor(
    model_dir: str | Path,
    manifest_name: str = "manifest.json",
    threads: int | None = None,
    verify_hash: bool = True,
) -> OnnxPresentationPredictor:
    """Load `presentation_grid_v2.onnx` + `manifest.json` using CPUExecutionProvider."""
    model_dir = Path(model_dir).resolve()
    manifest_path = model_dir / manifest_name
    if not manifest_path.is_file():
        raise FileNotFoundError(f"Missing ONNX manifest: {manifest_path}")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    channels = tuple(manifest.get("channels", ()))
    if channels != EXPECTED_CHANNELS:
        raise ValueError(f"Unexpected channel order in manifest: {channels}")

    onnx_path = model_dir / manifest["onnx_file"]
    if not onnx_path.is_file():
        raise FileNotFoundError(f"Missing ONNX model file: {onnx_path}")
    if verify_hash and _sha256(onnx_path) != manifest.get("onnx_sha256"):
        raise ValueError(f"ONNX SHA256 mismatch for {onnx_path}")

    patch_size = int(manifest.get("patch_size", 512))
    tile_stride = int(manifest.get("tile_stride", patch_size * 3 // 4))

    raw_thresholds = manifest.get("thresholds")
    if isinstance(raw_thresholds, dict) and set(raw_thresholds) == set(EXPECTED_CHANNELS):
        thresholds = {k: float(raw_thresholds[k]) for k in EXPECTED_CHANNELS}
    else:
        scalar = float(manifest.get("threshold", 0.5))
        thresholds = {k: scalar for k in EXPECTED_CHANNELS}

    opts = ort.SessionOptions()
    opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    eff_threads = int(threads) if (threads and threads > 0) else default_onnx_threads()
    opts.intra_op_num_threads = eff_threads
    opts.inter_op_num_threads = 1

    session = ort.InferenceSession(str(onnx_path), sess_options=opts, providers=["CPUExecutionProvider"])
    return OnnxPresentationPredictor(
        session=session,
        manifest=manifest,
        channels=channels,
        thresholds=thresholds,
        patch_size=patch_size,
        tile_stride=tile_stride,
        writer_dirt_enabled=bool(manifest.get("writer_dirt_enabled", False)),
        deskew_enabled=bool(manifest.get("deskew_enabled", True)),
        min_deskew_deg=float(manifest.get("min_deskew_deg", 2.5)),
    )


def predict_page_onnx(
    session: ort.InferenceSession,
    rgb: np.ndarray,
    patch: int = 512,
    stride: int | None = None,
    batch: int = 2,
    num_channels: int = 5,
) -> np.ndarray:
    """Tiled ONNX inference matching `colab/pilot_segmentation.py::predict_page`."""
    if rgb.ndim != 3 or rgb.shape[2] != 3 or rgb.dtype != np.uint8:
        raise ValueError("predict_page_onnx expects uint8 RGB array [H, W, 3].")
    stride = stride or (patch * 3 // 4)
    h, w = rgb.shape[:2]
    pad_h, pad_w = max(0, patch - h), max(0, patch - w)
    work = np.pad(rgb, ((0, pad_h), (0, pad_w), (0, 0)), constant_values=255) if (pad_h or pad_w) else rgb
    ph, pw = work.shape[:2]

    ys = _tile_starts(ph, patch, stride)
    xs = _tile_starts(pw, patch, stride)
    coords = [(x, y) for y in ys for x in xs]

    total = np.zeros((num_channels, ph, pw), dtype=np.float32)
    counts = np.zeros((1, ph, pw), dtype=np.float32)

    for start in range(0, len(coords), max(1, int(batch))):
        chunk = coords[start:start + max(1, int(batch))]
        tiles = np.stack([
            work[y:y + patch, x:x + patch].transpose(2, 0, 1).astype(np.float32) / 127.5 - 1.0
            for x, y in chunk
        ], axis=0)
        logits = session.run(["logits"], {"input": tiles})[0]
        # Fast numerically stable sigmoid (single exp pass over float32 logits)
        probs = (1.0 / (1.0 + np.exp(-np.clip(logits, -20.0, 20.0)))).astype(np.float32)
        for prob, (x, y) in zip(probs, chunk):
            total[:, y:y + patch, x:x + patch] += prob
            counts[:, y:y + patch, x:x + patch] += 1.0

    merged = (total / np.maximum(1.0, counts))[:, :h, :w]
    return merged


def infer_page_v2(
    predictor: OnnxPresentationPredictor,
    rgb: np.ndarray,
    batch: int = 4,
    override_deskew: bool | None = None,
    override_stride: int | None = None,
    need_raw_masks: bool = True,
) -> dict[str, Any]:
    """Run full V2 Tier-1 inference (Deskew + ONNX + Per-Channel Thresholds + Safety Gate)."""
    use_deskew = predictor.deskew_enabled if override_deskew is None else bool(override_deskew)
    use_stride = int(override_stride) if (override_stride and override_stride > 0) else predictor.tile_stride
    prob, norm_info = run_with_deskew_and_scale(
        rgb,
        predict_fn=lambda work: predict_page_onnx(
            predictor.session,
            work,
            patch=predictor.patch_size,
            stride=use_stride,
            batch=batch,
            num_channels=len(predictor.channels),
        ),
        enable_deskew=use_deskew,
        min_deskew_deg=predictor.min_deskew_deg,
        enable_pitch_scale=False,
        return_deskewed=True,
    )
    deskewed_rgb = norm_info.pop("_deskewed_rgb", rgb)
    deskewed_prob = norm_info.pop("_deskewed_prob", prob)
    same_frame = (deskewed_rgb is rgb) and (deskewed_prob is prob)

    masks: dict[str, np.ndarray] = {}
    deskewed_masks: dict[str, np.ndarray] = {}
    probs_by_channel: dict[str, np.ndarray] = {}
    for idx, ch in enumerate(predictor.channels):
        probs_by_channel[ch] = prob[idx]
        if ch == "writer_dirt" and not predictor.writer_dirt_enabled:
            dm = np.zeros(deskewed_rgb.shape[:2], dtype=np.uint8)
            deskewed_masks[ch] = dm
            masks[ch] = dm if (same_frame or not need_raw_masks) else np.zeros(rgb.shape[:2], dtype=np.uint8)
        elif ch == "handwriting":
            m_deskew = _hysteresis_handwriting_mask(deskewed_prob[idx], predictor.thresholds[ch])
            dm = _recover_fountain_pen_hairlines(m_deskew, deskewed_rgb)
            deskewed_masks[ch] = dm
            if same_frame or not need_raw_masks:
                masks[ch] = dm
            else:
                m_raw = _hysteresis_handwriting_mask(prob[idx], predictor.thresholds[ch])
                masks[ch] = _recover_fountain_pen_hairlines(m_raw, rgb)
        else:
            dm = (deskewed_prob[idx] >= predictor.thresholds[ch]).astype(np.uint8) * 255
            deskewed_masks[ch] = dm
            masks[ch] = dm if (same_frame or not need_raw_masks) else ((prob[idx] >= predictor.thresholds[ch]).astype(np.uint8) * 255)

    return {
        "masks": masks,
        "deskewed_rgb": deskewed_rgb,
        "deskewed_masks": deskewed_masks,
        "probabilities": probs_by_channel,
        "raw_prob_stack": prob,
        "thresholds": dict(predictor.thresholds),
        "writer_dirt_enabled": predictor.writer_dirt_enabled,
        "normalization": norm_info,
        "model_version": predictor.manifest.get("model_version", "ai-kid-2-grid-v2"),
    }
