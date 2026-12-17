"""Notebook grid-line & baseline analyzer for Vietnamese 4-ô-ly and 5-ô-ly paper.

Measures:
- `grid_pitch_px`: height of 1 small ô-ly cell (px) on a deskewed page.
- `major_baselines_y`: y-coordinates of major horizontal grid baselines.
- `estimated_oly_per_row`: 4 or 5 (inferred from major/minor ratio).
- `left_margin_x`: x-coordinate of the true red/pink vertical margin rule (if detected).
- `confidence`: reliability score in [0, 1]; if < 0.25, `grid_pitch_px` is None
  so downstream graders can safely abstain instead of fabricating height errors.
"""
from dataclasses import dataclass, field
import cv2
import numpy as np


@dataclass
class GridGeometry:
    grid_pitch_px: float | None
    major_step_px: float | None
    estimated_oly_per_row: int | None
    major_baselines_y: list[float] = field(default_factory=list)
    left_margin_x: float | None = None
    confidence: float = 0.0
    notes: list[str] = field(default_factory=list)

    def to_dict(self) -> dict:
        return {
            "grid_pitch_px": round(self.grid_pitch_px, 2) if self.grid_pitch_px is not None else None,
            "major_step_px": round(self.major_step_px, 2) if self.major_step_px is not None else None,
            "estimated_oly_per_row": self.estimated_oly_per_row,
            "major_baseline_count": len(self.major_baselines_y),
            "left_margin_x": round(self.left_margin_x, 1) if self.left_margin_x is not None else None,
            "confidence": round(self.confidence, 3),
            "notes": list(self.notes),
        }


def _compute_autocorr(signal: np.ndarray, max_lag: int) -> np.ndarray | None:
    s = signal.astype(np.float64) - float(np.mean(signal))
    norm = float(np.dot(s, s))
    if norm < 1e-6 or len(s) <= 12:
        return None
    ac = np.correlate(s, s, mode="full")[len(s) - 1:] / norm
    return ac[: min(len(ac), max_lag + 2)]


def _refine_peak(ac: np.ndarray, k: int) -> float:
    lag = float(k)
    if 0 < k < len(ac) - 1:
        y0, y1, y2 = float(ac[k - 1]), float(ac[k]), float(ac[k + 1])
        denom = y0 - 2.0 * y1 + y2
        if abs(denom) > 1e-9:
            shift = 0.5 * (y0 - y2) / denom
            if abs(shift) <= 0.75:
                lag += shift
    return lag


def _find_fundamental_peak(signal: np.ndarray, min_lag: int, max_lag: int) -> tuple[float | None, float]:
    """Find the fundamental 1-ô-ly cell lag via strict local maxima + sub-harmonic check.

    Prevents locking onto the `min_lag` boundary (noise) or the 4x/5x major row band.
    """
    ac = _compute_autocorr(signal, max_lag)
    if ac is None or len(ac) <= min_lag + 3:
        return None, 0.0

    hi = min(len(ac) - 2, max_lag)
    peaks: list[tuple[int, float, float]] = []  # (lag_idx, val, prominence)
    for k in range(max(min_lag + 1, 2), hi):
        v = float(ac[k])
        if v < 0.055:
            continue
        if v > float(ac[k - 1]) and v >= float(ac[k + 1]):
            lo_win = max(1, k - 3)
            hi_win = min(len(ac), k + 4)
            prom = v - float(np.min(ac[lo_win:hi_win]))
            if prom >= 0.012:
                peaks.append((k, v, prom))

    if not peaks:
        return None, 0.0

    # Pick strongest overall peak first
    best_k, best_v, _ = max(peaks, key=lambda p: p[1])

    # Harmonic-comb sub-harmonic check: if best_k looks like a 4x or 5x major row band (>= 28 px),
    # check whether [0..best_k] is subdivided into 4 or 5 small ô-ly cells via local prominence
    # (strong major lines shift raw `ac` negative between multiples, so local prominence is invariant!).
    chosen_k, chosen_v = best_k, best_v
    if best_k >= 28:
        fine_candidate = None   # div in (4, 5): prefer genuine 4-ô-ly / 5-ô-ly subdivision over 2x harmonic
        fine_comb = -1.0
        coarse_candidate = None  # div in (2, 3) fallback
        coarse_comb = -1.0
        for div in (5, 4, 3, 2):
            f_est = best_k / float(div)
            if f_est < min_lag + 0.5:
                continue
            # Check strict local maximum within +-2 px of f_est
            k_center = int(round(f_est))
            k_lo = max(min_lag, k_center - 2)
            k_hi = min(len(ac) - 2, k_center + 2)
            local_k = None
            local_prom_1 = -1.0
            for kc in range(k_lo, k_hi + 1):
                if float(ac[kc]) > float(ac[kc - 1]) and float(ac[kc]) >= float(ac[kc + 1]):
                    base_lr = 0.5 * (
                        float(np.min(ac[max(1, kc - 4):max(2, kc - 1)]))
                        + float(np.min(ac[min(len(ac) - 1, kc + 1):min(len(ac), kc + 5)]))
                    )
                    pr = float(ac[kc]) - base_lr
                    if pr > local_prom_1:
                        local_prom_1 = pr
                        local_k = kc
            if local_k is None or local_prom_1 < 0.008:
                continue

            # Measure local prominence across all interior harmonics {1*f .. (div-1)*f}
            proms = []
            for m_idx in range(1, div):
                hk = int(round(m_idx * f_est))
                if hk < 2 or hk >= len(ac) - 3:
                    continue
                pk = float(np.max(ac[hk - 1:hk + 2]))
                left_min = float(np.min(ac[max(1, hk - 4):max(2, hk - 1)]))
                right_min = float(np.min(ac[min(len(ac) - 1, hk + 2):min(len(ac), hk + 5)]))
                proms.append(pk - 0.5 * (left_min + right_min))
            comb_prom = float(np.mean(proms)) if proms else local_prom_1
            min_prom = float(np.min(proms)) if proms else local_prom_1

            direct_ok = float(ac[local_k]) >= max(0.07, best_v * 0.20)
            comb_ok = (div in (4, 5) and comb_prom >= 0.010 and min_prom >= 0.006)
            if direct_ok or comb_ok:
                score_rank = comb_prom * 2.0 + max(0.0, float(ac[local_k]))
                chosen_conf = max(float(ac[local_k]), min(best_v, 0.20 + comb_prom * 3.0))
                if div in (4, 5) and min_prom >= 0.006:
                    if score_rank > fine_comb:
                        fine_comb = score_rank
                        fine_candidate = (local_k, chosen_conf)
                elif score_rank > coarse_comb:
                    coarse_comb = score_rank
                    coarse_candidate = (local_k, chosen_conf)
        if fine_candidate is not None:
            chosen_k, chosen_v = fine_candidate
        elif coarse_candidate is not None:
            chosen_k, chosen_v = coarse_candidate

    # Safeguard against 2x harmonic lock: no real ô-ly paper has grid lines at 0.5*pitch
    if chosen_k >= 26:
        half_c = int(round(chosen_k / 2.0))
        if half_c >= min_lag + 1:
            best_kh, best_prom_h = None, -1.0
            for kh in range(max(min_lag + 1, half_c - 2), min(len(ac) - 2, half_c + 3)):
                if float(ac[kh]) > float(ac[kh - 1]) and float(ac[kh]) >= float(ac[kh + 1]):
                    base_lr = 0.5 * (
                        float(np.min(ac[max(1, kh - 4):max(2, kh - 1)]))
                        + float(np.min(ac[min(len(ac) - 1, kh + 1):min(len(ac), kh + 5)]))
                    )
                    pr = float(ac[kh]) - base_lr
                    if pr >= 0.014 and float(ac[kh]) >= max(0.08, chosen_v * 0.28) and pr > best_prom_h:
                        best_prom_h = pr
                        best_kh = kh
            if best_kh is not None:
                chosen_k = best_kh
                chosen_v = max(float(ac[best_kh]), min(chosen_v, 0.22 + best_prom_h * 3.0))

    return _refine_peak(ac, chosen_k), float(chosen_v)


def _autocorr_peak(signal: np.ndarray, min_lag: int, max_lag: int) -> tuple[float | None, float]:
    """Find strongest strict local maximum in [min_lag, max_lag]."""
    ac = _compute_autocorr(signal, max_lag)
    if ac is None or len(ac) <= min_lag + 3:
        return None, 0.0
    hi = min(len(ac) - 2, max_lag)
    best_k = None
    best_v = -1.0
    for k in range(max(min_lag + 1, 2), hi):
        v = float(ac[k])
        if v > float(ac[k - 1]) and v >= float(ac[k + 1]) and v > best_v:
            best_k, best_v = k, v
    if best_k is None or best_v < 0.08:
        return None, 0.0
    return _refine_peak(ac, best_k), float(best_v)


def _detect_left_margin(rgb: np.ndarray) -> float | None:
    """Detect ONLY a genuine red/pink vertical margin line on Vietnamese notebooks.

    Avoids false triggers on blue/grey grid columns or decorative flower borders.
    """
    h, w = rgb.shape[:2]
    x0, x1 = max(4, int(w * 0.06)), min(w - 4, int(w * 0.24))
    if x1 <= x0 + 6:
        return None
    band = rgb[int(h * 0.18):int(h * 0.82), x0:x1].astype(np.float32)
    r, g, b = band[:, :, 0], band[:, :, 1], band[:, :, 2]
    red_px = np.maximum(0.0, r - 0.5 * (g + b))
    redness = red_px.mean(axis=0)
    best_r = int(np.argmax(redness))
    peak = float(redness[best_r])
    med = float(np.median(redness))
    std = float(np.std(redness))
    # Require vertical continuity: at least 42% of rows along this column must have visible redness
    col_red = red_px[:, max(0, best_r - 1):min(red_px.shape[1], best_r + 2)].max(axis=1)
    continuity = float(np.mean(col_red >= 12.0))
    if peak >= 7.0 and peak >= med + 3.2 * max(std, 0.5) and continuity >= 0.42:
        return float(x0 + best_r)
    return None


def analyze_notebook_grid(
    rgb: np.ndarray,
    handwriting_mask: np.ndarray | None = None,
    min_pitch_px: int = 8,
    max_pitch_px: int = 75,
) -> GridGeometry:
    """Measure small-cell grid pitch, major horizontal baselines, and red left margin."""
    h, w = rgb.shape[:2]
    if min(h, w) < 160:
        return GridGeometry(None, None, None, [], None, 0.0, ["image_too_small_for_grid"])

    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).astype(np.float32)
    bg = cv2.GaussianBlur(gray, (0, 0), 3.0)
    hp = np.clip(bg - gray, 0.0, 255.0)

    y0, y1 = int(h * 0.14), int(h * 0.90)
    x0, x1 = int(w * 0.16), int(w * 0.92)
    crop = hp[y0:y1, x0:x1]
    if crop.shape[0] < 64 or crop.shape[1] < 64:
        return GridGeometry(None, None, None, [], None, 0.0, ["crop_too_small"])

    # Exclude handwriting pixels from row/col averages rather than forcing 0.0 (zero-fill creates fake row periodicity)
    keep_full = None
    if handwriting_mask is not None and handwriting_mask.shape == (h, w):
        dil = cv2.dilate((handwriting_mask > 0).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
        keep_full = (~dil).astype(np.float32)
        keep_crop = keep_full[y0:y1, x0:x1]
        n_keep = int(keep_crop.sum())
        global_bg = float((crop * keep_crop).sum() / n_keep) if n_keep > 100 else float(crop.mean())
        row_cnt = keep_crop.sum(axis=1)
        col_cnt = keep_crop.sum(axis=0)
        min_rc = max(12.0, 0.15 * crop.shape[1])
        min_cc = max(12.0, 0.15 * crop.shape[0])
        prof_y = np.where(row_cnt >= min_rc, (crop * keep_crop).sum(axis=1) / np.maximum(1.0, row_cnt), global_bg)
        prof_x = np.where(col_cnt >= min_cc, (crop * keep_crop).sum(axis=0) / np.maximum(1.0, col_cnt), global_bg)
    else:
        prof_y = crop.mean(axis=1)
        prof_x = crop.mean(axis=0)

    lag_y, conf_y = _find_fundamental_peak(prof_y, min_pitch_px, max_pitch_px)
    lag_x, conf_x = _find_fundamental_peak(prof_x, min_pitch_px, max_pitch_px)

    candidates = [(lag, c) for lag, c in ((lag_y, conf_y), (lag_x, conf_x)) if lag is not None and c >= 0.08]
    if not candidates:
        return GridGeometry(None, None, None, [], _detect_left_margin(rgb), float(max(conf_y, conf_x)), ["no_periodic_grid_signal"])

    if len(candidates) == 2:
        ratio = max(lag_y, lag_x) / max(1e-6, min(lag_y, lag_x))
        if ratio <= 1.25:
            pitch = 0.5 * (lag_y + lag_x)
            conf = min(1.0, 0.5 * (conf_y + conf_x) * 1.45)
        else:
            # Prefer the smaller fundamental cell pitch if it's a sub-harmonic of the larger
            small = min(lag_y, lag_x)
            pitch = small
            conf = min(1.0, max(conf_y, conf_x))
    else:
        pitch, conf = candidates[0]

    # Infer 4-ô-ly vs 5-ô-ly major row spacing
    major_lag_y, major_conf_y = _autocorr_peak(
        prof_y,
        max(min_pitch_px * 3, int(round(pitch * 3.4))),
        min(crop.shape[0] // 2, int(round(pitch * 5.6))),
    )
    oly_per_row = 4
    major_step = pitch * 4.0
    if major_lag_y is not None and major_conf_y >= 0.12:
        mult = major_lag_y / max(1e-6, pitch)
        if 4.55 <= mult <= 5.45:
            oly_per_row = 5
            major_step = major_lag_y
        elif 3.55 <= mult <= 4.45:
            oly_per_row = 4
            major_step = major_lag_y

    baselines: list[float] = []
    if conf >= 0.15:
        if keep_full is not None:
            kf_band = keep_full[:, x0:x1]
            rc_full = kf_band.sum(axis=1)
            bg_full = float((hp[:, x0:x1] * kf_band).sum() / max(1.0, float(kf_band.sum())))
            full_prof = np.where(rc_full >= max(12.0, 0.15 * kf_band.shape[1]), (hp[:, x0:x1] * kf_band).sum(axis=1) / np.maximum(1.0, rc_full), bg_full)
        else:
            full_prof = hp[:, x0:x1].mean(axis=1)
        smooth_p = cv2.GaussianBlur(full_prof.reshape(-1, 1), (1, 0), 1.2).ravel()
        best_phase = 0.0
        best_score = -1.0
        n_phases = max(16, int(round(major_step)))
        for ph in np.linspace(0.0, major_step, n_phases, endpoint=False):
            ys = np.arange(y0 + ph, y1, major_step)
            idx = np.clip(np.rint(ys).astype(int), 0, h - 1)
            sc = float(smooth_p[idx].mean()) if len(idx) else 0.0
            if sc > best_score:
                best_score = sc
                best_phase = float(ph)
        first_y = float(y0 + best_phase)
        while first_y - major_step >= max(4.0, pitch * 0.5):
            first_y -= major_step
        baselines = [round(float(y), 2) for y in np.arange(first_y, h - max(4.0, pitch * 0.5), major_step)]

    margin_x = _detect_left_margin(rgb)
    notes = []
    if conf < 0.20:
        notes.append("low_grid_confidence")
    return GridGeometry(
        grid_pitch_px=float(pitch) if conf >= 0.15 else None,
        major_step_px=float(major_step) if conf >= 0.15 else None,
        estimated_oly_per_row=oly_per_row if conf >= 0.15 else None,
        major_baselines_y=baselines,
        left_margin_x=margin_x,
        confidence=float(conf),
        notes=notes,
    )
