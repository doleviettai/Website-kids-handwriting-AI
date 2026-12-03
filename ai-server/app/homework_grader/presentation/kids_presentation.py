"""Kids kindergarten/primary-school presentation analysis wrapper for NétXinh.

Measures truthful presentation traits on Vietnamese 4-5 ô-ly notebooks:
- Writing-zone ROI filtering for correction/whiteout/correction_pen (ignores decorative
  borders, header illustrations, and page edges).
- Within-row baseline straightness, within-row size consistency (robust to mixed 2-oly
  and 5-oly letter rows like 'a' vs 'g'), and trimmed inter-glyph spacing uniformity.
- Never fabricates online direction or stroke-order scores (`None` for CAMERA).
"""
import io
from typing import Any

import cv2
import numpy as np
from PIL import Image

from .pilot_features import measure as v5_measure

COLORS = {
    "handwriting": (28, 167, 96),
    "correction": (239, 151, 37),
    "whiteout": (0, 172, 207),
    "correction_pen": (220, 49, 86),
    "writer_dirt": (155, 88, 210),
}


def _cluster_sparse_rows(
    ink_mask: np.ndarray,
    roi: list[int] | None = None,
    grid_pitch_px: float | None = None,
) -> list[dict[str, Any]]:
    """Group handwriting connected components into writing rows with per-glyph stats."""
    h, w = ink_mask.shape[:2]
    work = ink_mask.copy()
    if roi is not None:
        x1, y1, x2, y2 = [int(round(v)) for v in roi]
        clipped = np.zeros_like(work)
        clipped[max(0, y1):min(h, y2), max(0, x1):min(w, x2)] = work[max(0, y1):min(h, y2), max(0, x1):min(w, x2)]
        work = clipped

    binary = (work > 0).astype(np.uint8)
    count, _, stats, centroids = cv2.connectedComponentsWithStats(binary, connectivity=8)
    comps = []
    for idx in range(1, count):
        x, y, cw, ch, area = map(int, stats[idx])
        if area < 12 or ch < 4:
            continue
        if cw > w * 0.85 and ch > h * 0.50:
            continue
        comps.append(dict(x=x, y=y, w=cw, h=ch, area=area, cy=float(centroids[idx][1]), y_bot=float(y + ch)))
    if not comps:
        return []

    heights = np.array([c["h"] for c in comps], dtype=float)
    med_h = float(np.median(heights))

    # Fast O(N) vertical re-attachment of split top-loop + bottom-stem of one letter (e.g. 'l', 'g')
    # MUST run BEFORE `min_body_h` filtering so a 18px top-loop isn't discarded before re-joining its 32px stem!
    ref_p = float(grid_pitch_px) if grid_pitch_px else max(8.0, med_h * 0.5)
    max_v_gap = max(5.0, ref_p * 0.50)
    max_cw = max(18.0, ref_p * 2.25)
    max_ch = max(32.0, ref_p * 6.50)
    max_top_h = max(14.0, ref_p * 2.80)
    max_bot_h = max(24.0, ref_p * 4.80)
    comps.sort(key=lambda c: (c["y"], c["x"]))
    used = [False] * len(comps)
    reattached = []
    for i in range(len(comps)):
        if used[i]:
            continue
        a = comps[i]
        ax0, ay0, ax1, ay1 = a["x"], a["y"], a["x"] + a["w"], a["y"] + a["h"]
        if a["h"] <= max_top_h and a["w"] <= max_cw:
            for j in range(i + 1, len(comps)):
                if used[j]:
                    continue
                b = comps[j]
                bx0, by0, bx1, by1 = b["x"], b["y"], b["x"] + b["w"], b["y"] + b["h"]
                if by0 - ay1 > max_v_gap:
                    break
                if b["h"] > max_bot_h or b["w"] > max_cw:
                    continue
                nx0, ny0, nx1, ny1 = min(ax0, bx0), min(ay0, by0), max(ax1, bx1), max(ay1, by1)
                if (nx1 - nx0) > max_cw or (ny1 - ny0) > max_ch:
                    continue
                x_ov = min(ax1, bx1) - max(ax0, bx0)
                if x_ov >= -2 and (x_ov >= 0.25 * min(a["w"], b["w"]) or abs(ax1 - bx0) <= 3 or abs(bx1 - ax0) <= 3):
                    tot = a["area"] + b["area"]
                    a = dict(
                        x=nx0, y=ny0, w=nx1 - nx0, h=ny1 - ny0, area=tot,
                        cy=(a["cy"] * a["area"] + b["cy"] * b["area"]) / float(tot),
                        y_bot=float(ny1),
                    )
                    used[j] = True
                    break
        reattached.append(a)

    med_h_after = float(np.median([c["h"] for c in reattached]))
    min_body_h = max(4.0, med_h_after * 0.42)
    bodies = [c for c in reattached if c["h"] >= min_body_h] or reattached

    merge_tol = max(10.0, (grid_pitch_px * 1.45) if grid_pitch_px else (med_h * 0.72))

    bodies.sort(key=lambda c: c["cy"])
    rows: list[list[dict[str, Any]]] = []
    for comp in bodies:
        if not rows:
            rows.append([comp])
            continue
        row_cy = float(np.median([c["cy"] for c in rows[-1]]))
        if abs(comp["cy"] - row_cy) <= merge_tol:
            rows[-1].append(comp)
        else:
            rows.append([comp])

    result = []
    word_merge_gap = max(4.0, (grid_pitch_px * 0.65) if grid_pitch_px else (med_h * 0.40))
    for i, row in enumerate(rows, 1):
        row.sort(key=lambda c: c["x"])
        x0 = min(c["x"] for c in row)
        y0 = min(c["y"] for c in row)
        x1 = max(c["x"] + c["w"] for c in row)
        y1 = max(c["y"] + c["h"] for c in row)

        # Merge horizontally close strokes into word clusters so intra-word letter gaps
        # don't mix with inter-word spaces and cause false WRONG_SPACING alarms.
        words: list[dict[str, float]] = []
        for c in row:
            cx0, cy0, cx1, cy1 = float(c["x"]), float(c["y"]), float(c["x"] + c["w"]), float(c["y"] + c["h"])
            if not words or (cx0 - words[-1]["x1"]) > word_merge_gap:
                words.append(dict(x0=cx0, y0=cy0, x1=cx1, y1=cy1, cy=float(c["cy"]), h=float(c["h"]), n=1.0))
            else:
                wprev = words[-1]
                wprev["x1"] = max(wprev["x1"], cx1)
                wprev["y0"] = min(wprev["y0"], cy0)
                wprev["y1"] = max(wprev["y1"], cy1)
                wprev["cy"] = (wprev["cy"] * wprev["n"] + float(c["cy"])) / (wprev["n"] + 1.0)
                wprev["h"] = max(wprev["h"], float(c["h"]))
                wprev["n"] += 1.0

        gaps = []
        for a, b in zip(words, words[1:]):
            gap = b["x0"] - a["x1"]
            if gap > word_merge_gap:
                gaps.append(float(gap))
        result.append(
            dict(
                id=f"K{i:03d}",
                bbox=[x0, y0, x1, y1],
                height_px=max(1, y1 - y0),
                ink_pixels=sum(c["area"] for c in row),
                glyph_count=len(row),
                word_gaps=gaps,
                words=words,
                comps=row,
            )
        )
    return result


def _writing_proximity_mask(ink_mask: np.ndarray, radius_px: int) -> np.ndarray:
    """Boolean mask covering the active writing zone around real handwriting strokes.

    Uses O(N) Euclidean distanceTransform instead of a huge (2r+1)x(2r+1) ellipse dilate
    (~30x faster on large pages with mathematically equivalent disk proximity).
    """
    ink = ink_mask > 0
    if not np.any(ink):
        return np.zeros_like(ink, dtype=bool)
    r = max(4, min(42, int(radius_px)))
    inv = np.where(ink, np.uint8(0), np.uint8(255))
    dist = cv2.distanceTransform(inv, cv2.DIST_L2, 3)
    return dist <= float(r)


def _achromatic_mask(rgb: np.ndarray | None, shape: tuple[int, int]) -> np.ndarray:
    """True for low-saturation (white/grey) pixels — real whiteout/eraser smudge is never colorful."""
    if rgb is None or rgb.shape[:2] != shape:
        return np.ones(shape, dtype=bool)
    hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
    return hsv[:, :, 1] <= 58


def _not_red_teacher_or_watermark(rgb: np.ndarray | None, shape: tuple[int, int]) -> np.ndarray:
    """Exclude pure red/pink teacher marks & printed watermarks (e.g. 'Lê Vân', 'méo') from correction."""
    if rgb is None or rgb.shape[:2] != shape:
        return np.ones(shape, dtype=bool)
    r = rgb[:, :, 0].astype(np.int16)
    gb = np.maximum(rgb[:, :, 1], rgb[:, :, 2]).astype(np.int16)
    is_red = (r >= 125) & ((r - gb) >= 42)
    if not np.any(is_red):
        return np.ones(shape, dtype=bool)
    # Dilate by 2px to cover anti-aliased fringes around red strokes
    dil_red = cv2.dilate(is_red.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    return ~dil_red


def _filter_min_blob_area(mask_bool: np.ndarray, min_area: int) -> int:
    """Count active pixels after discarding tiny isolated noise specks (< min_area)."""
    if not np.any(mask_bool):
        return 0
    num, _, stats, _ = cv2.connectedComponentsWithStats(mask_bool.astype(np.uint8), connectivity=8)
    total = 0
    for idx in range(1, num):
        area = int(stats[idx, cv2.CC_STAT_AREA])
        if area >= min_area:
            total += area
    return total


def _robust_cv(values: list[float]) -> float | None:
    """Trimmed robust coefficient of variation (IQR / (1.349 * median)) to resist outliers."""
    if len(values) < 3:
        return None
    arr = np.asarray(values, dtype=np.float64)
    med = float(np.median(arr))
    if med < 1e-6:
        return None
    q25, q75 = np.percentile(arr, [25, 75])
    iqr_std = float(q75 - q25) / 1.349
    return float(iqr_std / med)


def measure_kids_practice(
    masks: dict[str, np.ndarray],
    probabilities: dict[str, np.ndarray] | None = None,
    roi: list[int] | None = None,
    angle_deg: float = 0.0,
    writer_dirt_enabled: bool = False,
    grid_pitch_px: float | None = None,
    rgb: np.ndarray | None = None,
) -> dict[str, Any]:
    """Measure presentation traits for a kindergarten/primary-school practice page.

    Returns truthful diagnostic metrics + friendly Vietnamese feedback.
    Never fabricates handwriting beauty scores or online stroke scores.
    """
    ink = masks["handwriting"]
    h, w = ink.shape[:2]
    handwriting_px = int(np.count_nonzero(ink > 0))

    base = v5_measure(
        masks,
        probabilities=probabilities,
        roi=roi,
        angle_deg=angle_deg,
        algorithm="v5",
    )
    lines = base.get("lines", [])
    used_sparse_fallback = False

    if handwriting_px > 0 and not lines:
        sparse_rows = _cluster_sparse_rows(ink, roi=roi, grid_pitch_px=grid_pitch_px)
        if sparse_rows:
            used_sparse_fallback = True
            lines = sparse_rows

    # Compute within-row size consistency, cross-row drill consistency & column alignment
    rows_for_stats = _cluster_sparse_rows(ink, roi=roi, grid_pitch_px=grid_pitch_px) if handwriting_px > 0 else []
    pitch_ref = float(grid_pitch_px) if grid_pitch_px is not None else 14.0
    within_row_cvs = []
    within_row_gaps: list[float] = []
    for r in rows_for_stats:
        words = r.get("words", [])
        if len(words) >= 3:
            raw_whs = [float(wd["y1"] - wd["y0"]) for wd in words]
            med_wh = float(np.median(raw_whs))
            whs = [h for h in raw_whs if h >= med_wh * 0.48]
            if len(whs) >= 3:
                cv_h = _robust_cv(whs)
                if cv_h is not None:
                    within_row_cvs.append(cv_h)
        gaps = r.get("word_gaps", [])
        if len(gaps) >= 2:
            within_row_gaps.extend(gaps)

    if within_row_cvs:
        size_cv = float(np.median(within_row_cvs))
    else:
        heights = [float(ln.get("height_px", 0)) for ln in lines if ln.get("height_px", 0) > 0]
        size_cv = _robust_cv(heights) if len(heights) >= 3 else None

    # Detect structured columnar practice sheets (>= 5 rows sharing modal column count >= 4)
    col_jitter_oly: float | None = None
    col_p95_shift_oly: float | None = None
    word_counts = [len(r["words"]) for r in rows_for_stats if len(r.get("words", [])) >= 4]
    if len(word_counts) >= 5:
        modal_c = max(set(word_counts), key=word_counts.count)
        col_rows = [r for r in rows_for_stats if len(r.get("words", [])) == modal_c]
        med_word_w = float(np.median([w["x1"] - w["x0"] for r in col_rows for w in r["words"]])) if col_rows else 999.0
        if len(col_rows) >= max(5, int(0.50 * len(rows_for_stats))) and med_word_w <= pitch_ref * 2.8:
            # 1. Cross-row height consistency (catches Row 1 = 3.5 ô ly vs Row 2..N = 2.5 ô ly)
            valid_row_hs = []
            for r in col_rows:
                whs = [w["y1"] - w["y0"] for w in r["words"] if (w["y1"] - w["y0"]) >= pitch_ref * 1.1]
                if len(whs) >= max(3, modal_c - 1):
                    valid_row_hs.append(float(np.median(whs)))
            row_med_hs = np.asarray(valid_row_hs, dtype=np.float64)
            med_rh = float(np.median(row_med_hs)) if len(row_med_hs) >= 5 else 0.0
            if med_rh > 4.0:
                iqr_rh = float(np.percentile(row_med_hs, 75) - np.percentile(row_med_hs, 25)) / med_rh
                bad_rh = [rh for rh in row_med_hs if abs(rh - med_rh) / med_rh >= 0.22]
                if iqr_rh <= 0.18 and 1 <= len(bad_rh) <= max(1, int(0.18 * len(row_med_hs))):
                    max_dev_ratio = max(abs(rh - med_rh) / med_rh for rh in bad_rh)
                    cross_pen_cv = 0.24 + (max_dev_ratio - 0.20) * 1.65
                    size_cv = max(float(size_cv or 0.0), cross_pen_cv)

            # 2. Detrended vertical column alignment across rows
            row_ys = np.array([float(np.median([w["cy"] for w in r["words"]])) for r in col_rows], dtype=np.float64)
            col_xs = np.array([[0.5 * (w["x0"] + w["x1"]) for w in r["words"]] for r in col_rows], dtype=np.float64)
            if row_ys.max() - row_ys.min() > 20.0:
                all_devs = []
                col_stds = []
                for c_idx in range(modal_c):
                    slope_c, int_c = np.polyfit(row_ys, col_xs[:, c_idx], 1)
                    devs_c = np.abs(col_xs[:, c_idx] - (slope_c * row_ys + int_c))
                    all_devs.append(devs_c)
                    col_stds.append(float(np.std(devs_c)))
                col_jitter_oly = round(float(np.mean(col_stds)) / max(4.0, pitch_ref), 4)
                col_p95_shift_oly = round(float(np.percentile(np.concatenate(all_devs), 95)) / max(4.0, pitch_ref), 4)

    spacing_cv = _robust_cv(within_row_gaps) if len(within_row_gaps) >= 4 else None

    outside_px = 0
    if roi is not None and handwriting_px > 0:
        x1, y1, x2, y2 = [int(round(v)) for v in roi]
        inside = np.zeros_like(ink, dtype=bool)
        inside[max(0, y1):min(h, y2), max(0, x1):min(w, x2)] = True
        outside_px = int(np.count_nonzero((ink > 0) & ~inside))
    outside_roi_ratio = round(outside_px / max(1, handwriting_px), 4) if roi is not None else None

    # Filter correction to active writing zone; filter whiteout/correction_pen to direct
    # stroke overlap inside the robust (2%..98%) writing body box + low-saturation pixels
    # (excludes top header illustrations & outer floral borders).
    prox_corr = _writing_proximity_mask(ink, int(round(pitch_ref * 1.4))) if handwriting_px > 0 else np.zeros((h, w), dtype=bool)
    prox_white = _writing_proximity_mask(ink, 3) if handwriting_px > 0 else np.zeros((h, w), dtype=bool)
    if handwriting_px > 0:
        ys_hw, xs_hw = np.nonzero(ink > 0)
        y_lo, y_hi = int(np.percentile(ys_hw, 2)), int(np.percentile(ys_hw, 98))
        x_lo, x_hi = int(np.percentile(xs_hw, 2)), int(np.percentile(xs_hw, 98))
        bbox_mask = np.zeros((h, w), dtype=bool)
        bbox_mask[y_lo:y_hi + 1, x_lo:x_hi + 1] = True
        prox_white = prox_white & bbox_mask
    achrom = _achromatic_mask(rgb, (h, w))
    not_red = _not_red_teacher_or_watermark(rgb, (h, w))
    min_speck = max(20, int(round(0.08 * pitch_ref * pitch_ref)))

    corr_px = _filter_min_blob_area((masks["correction"] > 0) & prox_corr & not_red, min_speck)
    whiteout_px = _filter_min_blob_area((masks["whiteout"] > 0) & prox_white & achrom, min_speck)
    pen_px = _filter_min_blob_area((masks["correction_pen"] > 0) & prox_white & achrom, min_speck)
    dirt_px = _filter_min_blob_area((masks["writer_dirt"] > 0) & prox_corr, min_speck) if writer_dirt_enabled else 0

    total_corr_px = corr_px + int(round(0.65 * whiteout_px)) + pen_px
    correction_ratio = round(total_corr_px / max(1, handwriting_px), 4) if handwriting_px > 0 else 0.0
    whiteout_ratio = round(whiteout_px / max(1, handwriting_px), 4) if handwriting_px > 0 else 0.0
    correction_pen_ratio = round(pen_px / max(1, handwriting_px), 4) if handwriting_px > 0 else 0.0

    findings: list[dict[str, str]] = []
    if handwriting_px == 0:
        findings.append(
            dict(
                code="NO_HANDWRITING_DETECTED",
                message="Chưa thấy nét chữ rõ trên trang vở. Ba mẹ chụp lại gần hơn và đủ sáng nhé.",
            )
        )
    else:
        if outside_roi_ratio is not None and outside_roi_ratio >= 0.08:
            findings.append(
                dict(
                    code="MARGIN_OVERFLOW",
                    message="Một vài chữ đang hơi tràn ra ngoài lề vở. Mình cùng chú ý đường kẻ lề nhé.",
                )
            )
        if spacing_cv is not None and spacing_cv >= 0.72:
            findings.append(
                dict(
                    code="WRONG_SPACING",
                    message="Khoảng cách giữa các chữ/từ chưa thật đều. Bé thử chừa khoảng cách bằng nhau giữa các chữ nhé.",
                )
            )
        if (col_jitter_oly is not None and col_jitter_oly >= 0.16) or (col_p95_shift_oly is not None and col_p95_shift_oly >= 0.36):
            findings.append(
                dict(
                    code="COLUMN_MISALIGNED",
                    message="Một số con chữ chưa thẳng cột dọc theo đường kẻ ô ly. Bé căn nét đầu chữ bám sát đường kẻ dọc nhé.",
                )
            )
        if size_cv is not None and size_cv >= 0.38:
            findings.append(
                dict(
                    code="UNEVEN_SIZE",
                    message="Độ cao chữ giữa các dòng/trong dòng có chỗ cao thấp chưa đều. Bé nhìn theo ô ly để viết đều hơn nhé.",
                )
            )
        if correction_ratio >= 0.10:
            findings.append(
                dict(
                    code="HEAVY_CORRECTION",
                    message="Trang vở có khá nhiều chỗ tẩy/gạch xóa. Bé viết chậm rãi từng nét để vở sạch đẹp hơn nhé.",
                )
            )

    if not findings:
        feedback = "Trang vở của bé trông gọn gàng và sạch sẽ lắm! Ba mẹ khen bé nhé."
    else:
        feedback = " ".join(item["message"] for item in findings)

    return dict(
        page_mode="kids_practice",
        assessment_method="PRESENTATION_DIAGNOSTIC_ONLY",
        direction_score=None,
        stroke_order_score=None,
        used_sparse_fallback=used_sparse_fallback,
        writer_dirt_enabled=writer_dirt_enabled,
        metrics=dict(
            line_count=max(len(lines), len(rows_for_stats)),
            handwriting_pixels=handwriting_px,
            outside_roi_pixels=outside_px if roi is not None else None,
            outside_roi_ratio=outside_roi_ratio,
            size_cv=round(size_cv, 4) if size_cv is not None else None,
            spacing_cv=round(spacing_cv, 4) if spacing_cv is not None else None,
            correction_ratio=correction_ratio,
            whiteout_ratio=whiteout_ratio,
            correction_pen_ratio=correction_pen_ratio,
            writer_dirt_pixels=dirt_px if writer_dirt_enabled else None,
            col_jitter_oly=col_jitter_oly,
            col_p95_shift_oly=col_p95_shift_oly,
        ),
        findings=findings,
        feedback_vi=feedback,
    )


def compute_presentation_metrics_on_grid(
    masks: dict[str, np.ndarray],
    grid_info: dict[str, Any] | None = None,
    roi: list[int] | None = None,
    writer_dirt_enabled: bool = False,
    rgb: np.ndarray | None = None,
) -> dict[str, Any]:
    """Compute transparent Tier-1 presentation_score (0..100), straightness & size consistency."""
    pitch = (grid_info or {}).get("grid_pitch_px")
    diag = measure_kids_practice(
        masks,
        roi=roi,
        writer_dirt_enabled=writer_dirt_enabled,
        grid_pitch_px=float(pitch) if pitch is not None else None,
        rgb=rgb,
    )
    m = diag["metrics"]
    hw_px = int(m["handwriting_pixels"])
    if hw_px < 120:
        return {
            "presentation_score": 0,
            "line_straightness": 0.0,
            "size_consistency": 0.0,
            "correction_ratio": float(m["correction_ratio"]),
            "error_codes": ["NO_HANDWRITING_DETECTED"],
            "findings": diag["findings"],
            "raw_metrics": m,
        }

    # Measure within-row vertical alignment using word centers (robust to ascenders/descenders)
    ink = masks["handwriting"]
    rows = _cluster_sparse_rows(ink, roi=roi, grid_pitch_px=float(pitch) if pitch is not None else None)

    straightness_scores = []
    for row in rows:
        items = row.get("words", [])
        if len(items) < 3:
            continue
        xs = np.array([0.5 * (wd["x0"] + wd["x1"]) for wd in items], dtype=np.float64)
        ys = np.array([wd["cy"] for wd in items], dtype=np.float64)
        med_h = float(np.median([wd["y1"] - wd["y0"] for wd in items]))
        if xs.max() - xs.min() < 15.0 or med_h < 4.0:
            continue
        slope, intercept = np.polyfit(xs, ys, 1)
        residuals = np.abs(ys - (slope * xs + intercept))
        mad = float(np.median(residuals)) * 1.4826
        tilt_pen = max(0.0, abs(slope) - 0.05) * 1.4
        row_straight = max(0.0, min(1.0, 1.0 - (mad / max(8.0, med_h * 1.15)) - tilt_pen))
        straightness_scores.append(row_straight)

    line_straightness = float(np.median(straightness_scores)) if straightness_scores else 0.90

    size_cv = m["size_cv"]
    if size_cv is not None:
        size_consistency = float(max(0.0, min(1.0, 1.0 - max(0.0, size_cv - 0.14) * 1.10)))
    else:
        size_consistency = 0.90

    spacing_cv = m["spacing_cv"]
    if spacing_cv is not None:
        spacing_score = float(max(0.0, min(1.0, 1.0 - max(0.0, spacing_cv - 0.35) * 0.80)))
    else:
        spacing_score = 0.92

    margin_penalty = 0.20 if (m["outside_roi_ratio"] is not None and m["outside_roi_ratio"] >= 0.08) else 0.0
    col_j = m.get("col_jitter_oly")
    col_p95 = m.get("col_p95_shift_oly")
    col_penalty = 0.0
    if col_j is not None and col_p95 is not None:
        col_penalty = min(0.45, max(0.0, col_j - 0.11) * 2.2 + max(0.0, col_p95 - 0.26) * 0.85)
    spacing_margin = max(0.0, spacing_score - margin_penalty - col_penalty)

    corr_ratio = float(m["correction_ratio"])
    cleanliness = float(max(0.0, min(1.0, 1.0 - max(0.0, corr_ratio - 0.02) * 5.0)))
    heavy_corr_pen = 18.0 if corr_ratio >= 0.10 else 0.0
    col_score_pen = 14.0 if "COLUMN_MISALIGNED" in [f["code"] for f in diag["findings"]] else 0.0

    score_100 = int(round(
        100.0 * (0.35 * line_straightness + 0.25 * size_consistency + 0.20 * spacing_margin + 0.20 * cleanliness) - heavy_corr_pen - col_score_pen
    ))
    return {
        "presentation_score": max(0, min(100, score_100)),
        "line_straightness": round(line_straightness, 4),
        "size_consistency": round(size_consistency, 4),
        "correction_ratio": round(corr_ratio, 4),
        "error_codes": [f["code"] for f in diag["findings"]],
        "findings": diag["findings"],
        "raw_metrics": m,
    }


def render_overlay_png(
    rgb: np.ndarray,
    masks: dict[str, np.ndarray],
    roi: list[int] | None = None,
    writer_dirt_enabled: bool = False,
    alpha: float = 0.42,
) -> bytes:
    """Render a color-coded visual overlay PNG for parent/child review."""
    canvas = rgb.astype(np.float32).copy()
    order = ["handwriting", "correction", "whiteout", "correction_pen"]
    if writer_dirt_enabled:
        order.append("writer_dirt")
    for name in order:
        mask = masks.get(name)
        if mask is None:
            continue
        active = mask > 0
        if not np.any(active):
            continue
        color = np.asarray(COLORS[name], dtype=np.float32)
        canvas[active] = canvas[active] * (1.0 - alpha) + color * alpha
    out = np.clip(np.rint(canvas), 0, 255).astype(np.uint8)
    if roi is not None:
        x1, y1, x2, y2 = [int(round(v)) for v in roi]
        cv2.rectangle(out, (x1, y1), (x2, y2), (56, 189, 248), 2)
    buf = io.BytesIO()
    Image.fromarray(out).save(buf, format="PNG", compress_level=6)
    return buf.getvalue()
