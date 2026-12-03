"""Grid orientation (deskew) and cell-pitch normalization for inference.

Fixes two major real-world domain gaps observed in handwriting_v1_run01:
1. Tilted grid photographs (e.g. kenh14_grade1_001 at ~35 deg) where diagonal
   grid lines were misclassified as handwriting strokes.
2. Multi-scale notebooks (e.g. small Grade 2-5 cursive at grid_pitch ~14 px vs
   large Grade 1 training pages at ~30-45 px) where fine strokes broke apart.
"""
import math
import cv2
import numpy as np


def estimate_grid_angle(rgb: np.ndarray) -> tuple[float, float]:
    """Estimate dominant orthogonal grid orientation in [-45, +45] degrees.

    Returns (angle_deg, confidence) where positive angle_deg means the grid is
    tilted counter-clockwise and should be rotated by `-angle_deg` to deskew.
    """
    h, w = rgb.shape[:2]
    scale = min(1.0, 900.0 / max(h, w))
    small = cv2.resize(rgb, (max(64, int(w * scale)), max(64, int(h * scale))), interpolation=cv2.INTER_AREA)
    gray = cv2.cvtColor(small, cv2.COLOR_RGB2GRAY)
    # Enhance thin grid lines via local contrast
    bg = cv2.GaussianBlur(gray.astype(np.float32), (0, 0), 5.0)
    diff = np.clip(bg - gray.astype(np.float32), 0, 255).astype(np.uint8)
    edges = cv2.Canny(diff, 18, 55, apertureSize=3)

    min_len = max(25, int(min(small.shape[:2]) * 0.08))
    lines = cv2.HoughLinesP(edges, 1, np.pi / 360.0, threshold=40, minLineLength=min_len, maxLineGap=10)
    if lines is None or len(lines) < 4:
        return 0.0, 0.0

    # Fold angles modulo 90 degrees into [-45, +45] because grid lines are orthogonal
    hist = np.zeros(180, dtype=np.float64)  # 0.5-deg bins covering [-45, +45)
    total_w = 0.0
    for x1, y1, x2, y2 in lines.reshape(-1, 4):
        dx, dy = float(x2 - x1), float(y2 - y1)
        length = math.hypot(dx, dy)
        if length < min_len:
            continue
        ang = math.degrees(math.atan2(dy, dx))
        # Fold modulo 90 into [-45, 45)
        folded = ((ang + 45.0) % 90.0) - 45.0
        idx = int(round((folded + 45.0) * 2.0)) % 180
        hist[idx] += length
        total_w += length

    if total_w <= 0:
        return 0.0, 0.0

    # Smooth circular histogram (period 180 bins = 90 deg)
    kernel = np.array([1, 2, 4, 2, 1], dtype=np.float64)
    kernel /= kernel.sum()
    padded = np.concatenate([hist[-2:], hist, hist[:2]])
    smooth = np.convolve(padded, kernel, mode='valid')
    best_bin = int(np.argmax(smooth))
    # Peak concentration in a ±2.5 deg window (11 bins)
    window = [hist[(best_bin + d) % 180] for d in range(-5, 6)]
    confidence = float(sum(window) / total_w)
    angle_deg = (best_bin / 2.0) - 45.0
    return float(angle_deg), confidence


def estimate_grid_pitch(rgb: np.ndarray, min_pitch: int = 8, max_pitch: int = 80) -> float | None:
    """Estimate small grid cell pitch (px) via 1D autocorrelation on deskewed page."""
    h, w = rgb.shape[:2]
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).astype(np.float32)
    # Inspect central 60% to avoid margins/headers/borders
    y0, y1 = int(h * 0.20), int(h * 0.80)
    x0, x1 = int(w * 0.20), int(w * 0.80)
    crop = gray[y0:y1, x0:x1]
    if crop.shape[0] < 64 or crop.shape[1] < 64:
        return None

    # Local high-pass to isolate grid lines from uneven lighting
    hp = cv2.GaussianBlur(crop, (0, 0), 3.0) - crop
    pitches = []
    for axis in (1, 0):
        prof = hp.mean(axis=axis)
        prof = prof - prof.mean()
        norm = float(np.dot(prof, prof))
        if norm < 1e-6:
            continue
        ac = np.correlate(prof, prof, mode='full')[len(prof) - 1:] / norm
        hi = min(len(ac) - 1, max_pitch)
        if hi <= min_pitch + 2:
            continue
        seg = ac[min_pitch:hi]
        peak_idx = int(np.argmax(seg))
        if seg[peak_idx] > 0.12:
            pitches.append(float(peak_idx + min_pitch))
    if not pitches:
        return None
    return float(np.median(pitches))


def _rotate_expand(img: np.ndarray, angle_deg: float, border_value=(218, 218, 214)):
    """Rotate image around center on an expanded canvas; returns (rotated, M_fwd, M_inv)."""
    h, w = img.shape[:2]
    cx, cy = w / 2.0, h / 2.0
    m = cv2.getRotationMatrix2D((cx, cy), angle_deg, 1.0)
    cos_a, sin_a = abs(m[0, 0]), abs(m[0, 1])
    nw = int(math.ceil(h * sin_a + w * cos_a))
    nh = int(math.ceil(h * cos_a + w * sin_a))
    m[0, 2] += (nw / 2.0) - cx
    m[1, 2] += (nh / 2.0) - cy
    rotated = cv2.warpAffine(img, m, (nw, nh), flags=cv2.INTER_LINEAR,
                             borderMode=cv2.BORDER_CONSTANT, borderValue=border_value)
    m_inv = cv2.invertAffineTransform(m)
    return rotated, m, m_inv


def run_with_deskew_and_scale(
    rgb: np.ndarray,
    predict_fn,
    enable_deskew: bool = True,
    min_deskew_deg: float = 2.5,
    min_deskew_conf: float = 0.22,
    enable_pitch_scale: bool = False,
    target_pitch_px: float = 26.0,
    max_working_dim: int = 2400,
    return_deskewed: bool = False,
):
    """Framework-agnostic wrapper: Deskew (+ optional pitch scale) -> predict_fn -> inverse map.

    Works identically for PyTorch `predict_page` and ONNX Runtime `predict_page_onnx`
    without importing torch in pure-ONNX deployments.
    """
    orig_h, orig_w = rgb.shape[:2]
    work = rgb
    angle_deg, conf = estimate_grid_angle(rgb) if enable_deskew else (0.0, 0.0)
    deskew_applied = False
    m_inv = None
    if enable_deskew and abs(angle_deg) >= min_deskew_deg and conf >= min_deskew_conf:
        work, _, m_inv = _rotate_expand(work, angle_deg)
        deskew_applied = True

    deskew_rgb = work
    deskew_h, deskew_w = work.shape[:2]
    pitch_px = estimate_grid_pitch(work)
    applied_scale = 1.0
    if enable_pitch_scale and pitch_px is not None and (pitch_px < 18.0 or pitch_px > 46.0):
        applied_scale = float(np.clip(target_pitch_px / pitch_px, 0.75, 1.75))
    if max(deskew_h, deskew_w) * applied_scale > max_working_dim:
        applied_scale = max_working_dim / float(max(deskew_h, deskew_w))

    if abs(applied_scale - 1.0) > 0.06:
        nw = max(64, int(round(deskew_w * applied_scale)))
        nh = max(64, int(round(deskew_h * applied_scale)))
        work = cv2.resize(work, (nw, nh), interpolation=cv2.INTER_CUBIC if applied_scale > 1.0 else cv2.INTER_AREA)
    else:
        applied_scale = 1.0

    prob = predict_fn(work)

    if applied_scale != 1.0:
        prob = np.stack([cv2.resize(ch, (deskew_w, deskew_h), interpolation=cv2.INTER_LINEAR) for ch in prob])
    deskew_prob = prob
    if deskew_applied and m_inv is not None:
        prob = np.stack([
            cv2.warpAffine(ch, m_inv, (orig_w, orig_h), flags=cv2.INTER_LINEAR,
                           borderMode=cv2.BORDER_CONSTANT, borderValue=0.0)
            for ch in prob
        ])

    info = {
        "detected_angle_deg": round(angle_deg, 2),
        "angle_confidence": round(conf, 3),
        "deskew_applied": deskew_applied,
        "estimated_grid_pitch_px": round(pitch_px, 2) if pitch_px is not None else None,
        "applied_scale": round(applied_scale, 3),
    }
    if return_deskewed:
        info["_deskewed_rgb"] = deskew_rgb
        info["_deskewed_prob"] = deskew_prob
    return prob, info


def predict_page_normalized(
    model,
    rgb: np.ndarray,
    device,
    patch: int = 512,
    batch: int = 2,
    enable_deskew: bool = True,
    min_deskew_deg: float = 2.5,
    min_deskew_conf: float = 0.28,
    enable_pitch_scale: bool = False,
    target_pitch_px: float = 26.0,
):
    """Run tiled PilotUNet PyTorch inference with automatic grid deskew."""
    from colab.pilot_segmentation import predict_page

    return run_with_deskew_and_scale(
        rgb,
        predict_fn=lambda work: predict_page(model, work, device, patch=patch, batch=batch),
        enable_deskew=enable_deskew,
        min_deskew_deg=min_deskew_deg,
        min_deskew_conf=min_deskew_conf,
        enable_pitch_scale=enable_pitch_scale,
        target_pitch_px=target_pitch_px,
    )
