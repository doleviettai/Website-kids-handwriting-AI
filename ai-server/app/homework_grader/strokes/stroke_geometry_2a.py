"""Tier 2A — Explainable geometric stroke quality evaluation on Vietnamese 4-5 ô-ly grid paper.

Measures explicit stroke error codes from ROADMAP Section 1 & Section 5:
1. WRONG_HEIGHT_GRID   — Height in ô-ly cells vs Vietnamese primary-school standard (2/3/4/5 ô ly)
2. ROUND_TOO_OPEN      — Unclosed circular loops on round letters (o, a, d, đ, b, g, q)
3. SHAKY_STROKE        — True hand tremor / zig-zag curvature reversals (Gaussian-smoothed contours)
4. WRONG_DIACRITIC_POS — Misplaced Vietnamese accents (horizontal shift or excessive vertical gap)
5. POOR_PROPORTION     — Excessively squat or squeezed single-letter width/height ratio
6. IRREGULAR_STROKES   — Chaotic stroke slant variance or uneven scribbled basic strokes

Design invariants:
- Never fabricates stroke scores when `grid_pitch_px` is unavailable or handwriting is absent.
- Always keeps `direction_score = None` and `stroke_order_score = None` for CAMERA images.
"""
import math
import unicodedata
from typing import Any
import cv2
import numpy as np

from .glyph_extractor import GlyphInfo, extract_glyphs_by_row

STANDARD_HEIGHT_OLY = {
    "x": 2.0,     # a, ă, â, c, e, ê, i, m, n, o, ô, ơ, u, ư, v, x
    "rs": 2.5,    # r, s (1.25 đv per QĐ 31/2002)
    "t": 3.0,     # t (1.5 đv)
    "dd": 4.0,    # d, đ, p, q & digits 0-9 (2.0 đv)
    "tall": 5.0,  # b, g, h, k, l, y & standard uppercase letters (2.5 đv)
    "cap_gy": 8.0,  # uppercase G, Y (4.0 đv = 5 above + 3 below)
}
# True closed-oval letters only (exclude 'b' & 'p' whose Vietnamese cursive forms have open arch/knot)
ROUND_LETTERS = set("oaăâoôơdđgq")
NARROW_LETTERS = set("iltj1")


def _base_char(ch: str) -> str:
    if ch in ("đ", "Đ"):
        return ch.lower()
    norm = unicodedata.normalize("NFD", ch)
    return norm[0].lower() if norm else ch.lower()


def expected_height_oly(ch: str, grade_level: str = "LOP_1") -> float:
    """Expected total glyph height in ô-ly cells per MoET Decision 31/2002/QĐ-BGDĐT."""
    scale = 1.0 if grade_level in ("MAU_GIAO", "LOP_1") else 0.5
    if ch.isdigit():
        return STANDARD_HEIGHT_OLY["dd"] * scale
    if ch.isupper():
        if ch in ("G", "Y"):
            return STANDARD_HEIGHT_OLY["cap_gy"] * scale
        return STANDARD_HEIGHT_OLY["tall"] * scale
    b = _base_char(ch)
    if b in ("r", "s"):
        return STANDARD_HEIGHT_OLY["rs"] * scale
    if b == "t":
        return STANDARD_HEIGHT_OLY["t"] * scale
    if b in ("d", "đ", "p", "q"):
        return STANDARD_HEIGHT_OLY["dd"] * scale
    if b in ("b", "g", "h", "k", "l", "y"):
        return STANDARD_HEIGHT_OLY["tall"] * scale
    return STANDARD_HEIGHT_OLY["x"] * scale


def _has_enclosed_hole(mask_crop: np.ndarray, min_hole: float) -> bool:
    padded = cv2.copyMakeBorder((mask_crop > 0).astype(np.uint8) * 255, 4, 4, 4, 4, cv2.BORDER_CONSTANT, value=0)
    contours, hierarchy = cv2.findContours(padded, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
    if hierarchy is None:
        return False
    for idx, hier in enumerate(hierarchy[0]):
        if hier[3] != -1 and float(cv2.contourArea(contours[idx])) >= min_hole:
            return True
    return False


def _check_round_too_open(mask_crop: np.ndarray, pitch: float, strict_unsupervised: bool = False) -> bool:
    """Detect an open loop: no enclosed hole, but ink wraps around a substantial interior bay."""
    h, w = mask_crop.shape[:2]
    if min(h, w) < max(8, int(pitch * 0.8)):
        return False
    if strict_unsupervised:
        # Without expected_text, only test near-circular single-letter crops (not u/n/m/c/v/>)
        aspect = w / float(max(1, h))
        if aspect < 0.72 or aspect > 1.32:
            return False

    pad = max(6, int(round(pitch * 0.45)))
    padded = cv2.copyMakeBorder((mask_crop > 0).astype(np.uint8) * 255, pad, pad, pad, pad, cv2.BORDER_CONSTANT, value=0)
    min_hole = max(14.0, (pitch * pitch) * 0.16)
    if _has_enclosed_hole(mask_crop, min_hole):
        return False

    ys, xs = np.nonzero(padded > 0)
    pts = np.column_stack((xs, ys)).astype(np.int32)
    if len(pts) < 10:
        return False
    hull = cv2.convexHull(pts)
    hull_area = float(cv2.contourArea(hull))
    if hull_area < min_hole * 2.0:
        return False
    hull_mask = np.zeros_like(padded)
    cv2.fillConvexPoly(hull_mask, hull, 255)
    cavity = cv2.subtract(hull_mask, padded)
    cnts, _ = cv2.findContours(cavity, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not cnts:
        return False
    largest_bay = max(cnts, key=cv2.contourArea)
    bay_area = float(cv2.contourArea(largest_bay))
    if bay_area < max(min_hole, hull_area * 0.20):
        return False

    bay_edge = np.zeros_like(padded)
    cv2.drawContours(bay_edge, [largest_bay], -1, 255, 1)
    dil_ink = cv2.dilate(padded, np.ones((5, 5), np.uint8)) > 0
    edge_px = bay_edge > 0
    perim = int(np.count_nonzero(edge_px))
    if perim < 14:
        return False
    wrap_ratio = float(np.count_nonzero(edge_px & dil_ink)) / float(perim)
    # Unsupervised requires tighter wrap (>= 0.74) so genuinely open letters like 'c'/'u' aren't flagged
    thresh = 0.74 if strict_unsupervised else 0.62
    return wrap_ratio >= thresh


def _measure_stroke_shakiness(mask_crop: np.ndarray, pitch: float) -> float:
    """Measure true zig-zag tremor via curvature sign reversals on smoothed external contours.

    Eliminates 1-pixel staircase aliasing on smooth thin cursive strokes while
    remaining sensitive to genuine hand tremor / zig-zag wobble.
    """
    bin_img = (mask_crop > 0).astype(np.uint8) * 255
    contours, _ = cv2.findContours(bin_img, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    if not contours:
        return 0.0

    # Smoothness scale proportional to grid pitch (suppresses 1-px rasterization noise)
    step = max(3, int(round(pitch * 0.18)))
    min_pts = max(18, step * 6)
    reversals_ratios = []

    for cnt in contours:
        pts = cnt.reshape(-1, 2).astype(np.float32)
        if len(pts) < min_pts:
            continue
        # Light 1D Gaussian smoothing along contour sequence (circular padding)
        k_rad = max(2, min(5, step // 2 + 1))
        kx = np.arange(-k_rad, k_rad + 1, dtype=np.float32)
        kern = np.exp(-0.5 * (kx / max(1.0, k_rad * 0.55)) ** 2)
        kern /= kern.sum()
        px = np.convolve(np.pad(pts[:, 0], k_rad, mode="wrap"), kern, mode="valid")
        py = np.convolve(np.pad(pts[:, 1], k_rad, mode="wrap"), kern, mode="valid")
        sub = np.column_stack((px[::step], py[::step]))
        if len(sub) < 7:
            continue

        vecs = np.diff(sub, axis=0)
        lens = np.linalg.norm(vecs, axis=1)
        valid = lens > 1.0
        vecs = vecs[valid]
        if len(vecs) < 6:
            continue

        ang = np.arctan2(vecs[:, 1], vecs[:, 0])
        d_ang = (np.diff(ang) + np.pi) % (2.0 * np.pi) - np.pi
        # Ignore tiny curvature (< 0.18 rad) and sharp intentional corners (> 1.45 rad)
        # Count rapid sign reversals (zig-zag tremor: + then - then +)
        sig = np.where(np.abs(d_ang) >= 0.22, np.sign(d_ang), 0.0)
        nz = sig[sig != 0]
        if len(nz) < 4:
            reversals_ratios.append(0.0)
            continue
        sign_flips = int(np.sum((nz[:-1] * nz[1:]) < 0))
        reversals_ratios.append(float(sign_flips) / max(1, len(d_ang) - 1))

    if not reversals_ratios:
        return 0.0
    return float(np.median(reversals_ratios))


def _principal_slant_deg(mask_crop: np.ndarray) -> float | None:
    """Estimate principal vertical-axis slant angle in [-40, +40] deg for vertical strokes only.

    Ignores horizontally-elongated connected words so word aspect ratios never pollute slant MAD.
    """
    h, w = mask_crop.shape[:2]
    if h < w * 1.15 or h < 10:
        return None
    ys, xs = np.nonzero(mask_crop > 0)
    if len(xs) < 16:
        return None
    pts = np.column_stack((xs.astype(np.float64), ys.astype(np.float64)))
    pts -= pts.mean(axis=0)
    cov = np.cov(pts, rowvar=False)
    eigvals, eigvecs = np.linalg.eigh(cov)
    if eigvals[1] < 4.0 or (eigvals[1] / max(eigvals[0], 1e-6)) < 2.2:
        return None
    vx, vy = eigvecs[0, 1], eigvecs[1, 1]
    if vy < 0:
        vx, vy = -vx, -vy
    if abs(vy) <= abs(vx) * 1.15:
        return None
    ang = math.degrees(math.atan2(vx, max(abs(vy), 1e-6)))
    return float(max(-40.0, min(40.0, ang)))


def _largest_enclosed_hole_area(mask_crop: np.ndarray) -> float:
    padded = cv2.copyMakeBorder((mask_crop > 0).astype(np.uint8) * 255, 4, 4, 4, 4, cv2.BORDER_CONSTANT, value=0)
    contours, hierarchy = cv2.findContours(padded, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
    if hierarchy is None:
        return 0.0
    best = 0.0
    for idx, hier in enumerate(hierarchy[0]):
        if hier[3] != -1:
            best = max(best, float(cv2.contourArea(contours[idx])))
    return best


def _compute_glyph_regularity(glyphs: list[GlyphInfo], pitch: float, slants: list[float]) -> dict[str, Any]:
    """Measure fine-grained self-consistency & geometric regularity across comparable glyphs.

    Prevents 100/100 score saturation by comparing all single-letter crops on a shared
    canonical scale (48x48 prototype IoU + width/height/loop uniformity + continuous slant).
    """
    # Filter isolated single-letter / single-syllable candidates (exclude wide multi-word blobs)
    cands = []
    for g in glyphs:
        if g.mask_crop is None:
            continue
        bw = max(1, g.bbox[2] - g.bbox[0])
        bh = max(1, g.bbox[3] - g.bbox[1])
        h_oly = bh / pitch
        w_oly = bw / pitch
        aspect = bw / float(bh)
        if 0.22 <= aspect <= 1.45 and 0.75 <= h_oly <= 6.2 and w_oly <= 2.6:
            cands.append((g, bw, bh, h_oly, w_oly))

    # Continuous slant smoothness: <=6.5 deg MAD is crisp & uniform (1.0); >=10 deg is noticeably uneven
    if len(slants) >= 5:
        slant_mad = float(np.median(np.abs(np.asarray(slants) - np.median(slants))) * 1.4826)
        slant_score = float(max(0.45, min(1.0, 1.0 - max(0.0, slant_mad - 6.5) * 0.055)))
    else:
        slant_mad = 0.0
        slant_score = 0.96

    # Only run single-letter peer shape matching on repeated-character practice sheets
    isolated_ratio = len(cands) / float(max(1, len(glyphs)))
    if len(cands) < 10 or isolated_ratio < 0.65:
        base = int(round(100.0 * (0.40 + 0.60 * slant_score)))
        return {
            "base_regularity": max(76, min(100, base)),
            "prototype_iou": None,
            "dim_cv": None,
            "uneven_shape": bool(base <= 84),
        }

    # Select dominant character group matching BOTH median height AND median aspect ratio
    # so words like 'bé' (w/h ~ 0.85) are never mixed with single tall letters 'g' (w/h ~ 0.38).
    hs = np.array([c[3] for c in cands], dtype=np.float64)
    med_h_oly = float(np.median(hs))
    h_band = [c for c in cands if 0.76 * med_h_oly <= c[3] <= 1.28 * med_h_oly]
    if len(h_band) < 10:
        p75 = float(np.percentile(hs, 75))
        h_band = [c for c in cands if 0.78 * p75 <= c[3] <= 1.25 * p75]

    if len(h_band) >= 10:
        aspects = np.array([c[1] / float(max(1, c[2])) for c in h_band], dtype=np.float64)
        med_asp = float(np.median(aspects))
        cluster = [c for c in h_band if 0.72 * med_asp <= (c[1] / float(max(1, c[2]))) <= 1.32 * med_asp]
    else:
        cluster = []

    if len(cluster) < 10:
        base = int(round(100.0 * (0.40 + 0.60 * slant_score)))
        return {
            "base_regularity": max(76, min(100, base)),
            "prototype_iou": None,
            "dim_cv": None,
            "uneven_shape": bool(base <= 84),
        }

    if len(cluster) > 72:
        step_c = max(1, len(cluster) // 72)
        cluster = cluster[::step_c][:72]

    # 1. Shared-scale 48x48 center-of-mass aligned Sheet-Wide Peer IoU (top 50% peers)
    canvas_sz = 48
    med_px_dim = float(np.median([max(c[1], c[2]) for c in cluster]))
    shared_scale = 38.0 / max(8.0, med_px_dim)
    aligned_stack = []
    hole_areas = []
    for g, bw, bh, _, _ in cluster:
        crop = (g.mask_crop > 0).astype(np.uint8)
        hole_areas.append(_largest_enclosed_hole_area(crop))
        nw = max(3, min(canvas_sz - 2, int(round(bw * shared_scale))))
        nh = max(3, min(canvas_sz - 2, int(round(bh * shared_scale))))
        resized = cv2.resize(crop * 255, (nw, nh), interpolation=cv2.INTER_AREA) > 96
        norm_stroke = cv2.dilate(resized.astype(np.uint8), np.ones((2, 2), np.uint8)) > 0
        ys, xs = np.nonzero(norm_stroke)
        if len(xs) == 0:
            continue
        cx = float(xs.mean())
        cy = float(ys.mean())
        pad_img = np.zeros((canvas_sz, canvas_sz), dtype=np.float32)
        dx = int(round(canvas_sz / 2.0 - cx))
        dy = int(round(canvas_sz / 2.0 - cy))
        ty = np.clip(ys + dy, 0, canvas_sz - 1)
        tx = np.clip(xs + dx, 0, canvas_sz - 1)
        pad_img[ty, tx] = 1.0
        aligned_stack.append(pad_img)

    if len(aligned_stack) >= 10:
        flat = np.stack([m.ravel() for m in aligned_stack], axis=0)
        inter = flat @ flat.T
        areas = flat.sum(axis=1)
        union = np.maximum(1.0, areas[:, None] + areas[None, :] - inter)
        iou_mat = inter / union
        np.fill_diagonal(iou_mat, -1.0)
        k_peers = max(4, len(aligned_stack) // 2)
        part = np.partition(iou_mat, -k_peers, axis=1)[:, -k_peers:]
        top_k_means = part.mean(axis=1)
        proto_iou = float(np.percentile(top_k_means, 30))
    else:
        proto_iou = 0.58

    shape_score = float(max(0.48, min(1.0, 0.52 + (proto_iou - 0.28) * 1.55)))

    # 2. Dimension & Loop uniformity within cluster
    w_arr = np.asarray([c[4] for c in cluster], dtype=np.float64)
    h_arr = np.asarray([c[3] for c in cluster], dtype=np.float64)
    cv_w = float(np.percentile(w_arr, 75) - np.percentile(w_arr, 25)) / (1.349 * max(1e-6, float(np.median(w_arr))))
    cv_h = float(np.percentile(h_arr, 75) - np.percentile(h_arr, 25)) / (1.349 * max(1e-6, float(np.median(h_arr))))
    dim_cv = 0.55 * cv_w + 0.45 * cv_h
    dim_score = float(max(0.50, min(1.0, 1.0 - max(0.0, dim_cv - 0.08) * 1.55)))

    # Check loop consistency if this letter normally has enclosed loops (e.g. 'g', 'a', 'o', 'd', 'k')
    min_hole = max(10.0, (pitch * pitch) * 0.08)
    with_hole = [a for a in hole_areas if a >= min_hole]
    loop_pen = 0.0
    if len(with_hole) >= max(3, int(0.40 * len(cluster))):
        missing_loop_ratio = 1.0 - (len(with_hole) / float(len(cluster)))
        ha = np.asarray(with_hole, dtype=np.float64)
        hole_cv = float(np.percentile(ha, 75) - np.percentile(ha, 25)) / (1.349 * max(1.0, float(np.median(ha))))
        loop_pen = min(0.18, max(0.0, missing_loop_ratio - 0.15) * 0.25 + max(0.0, hole_cv - 0.28) * 0.22)

    raw_reg = 0.40 * shape_score + 0.25 * dim_score + 0.35 * slant_score - loop_pen
    base_reg = int(round(100.0 * max(0.58, min(1.0, raw_reg))))
    uneven_shape = base_reg <= 86 and (shape_score < 0.82 or dim_score < 0.80 or slant_score < 0.84 or loop_pen >= 0.08)
    return {
        "base_regularity": base_reg,
        "prototype_iou": round(proto_iou, 3),
        "dim_cv": round(dim_cv, 3),
        "uneven_shape": bool(uneven_shape),
    }


def evaluate_strokes_2a(
    handwriting_mask: np.ndarray,
    grid_pitch_px: float | None,
    grade_level: str = "LOP_1",
    expected_text: str | None = None,
    major_baselines_y: list[float] | None = None,
) -> dict[str, Any]:
    """Run Tier 2A geometric stroke analysis on a clean deskewed handwriting mask.

    Returns dict with `stroke_quality_score` (int 20..100 or None if abstained),
    `error_codes`, `findings`, `glyph_count`, and `abstained` flag.
    """
    if grid_pitch_px is None or grid_pitch_px < 6.0:
        return {
            "stroke_quality_score": None,
            "abstained": True,
            "abstain_reason": "grid_pitch_unavailable",
            "glyph_count": 0,
            "error_codes": [],
            "findings": [],
            "glyph_metrics": [],
        }

    rows, row_summaries = extract_glyphs_by_row(
        handwriting_mask,
        grid_pitch_px=grid_pitch_px,
        expected_text=expected_text,
    )
    glyphs: list[GlyphInfo] = [g for row in rows for g in row]
    if not glyphs:
        return {
            "stroke_quality_score": None,
            "abstained": True,
            "abstain_reason": "no_glyphs_detected",
            "glyph_count": 0,
            "error_codes": [],
            "findings": [],
            "glyph_metrics": [],
        }

    pitch = float(grid_pitch_px)
    height_tol = 0.60 if grade_level == "MAU_GIAO" else 0.48
    expected_x_oly = 2.0 if grade_level in ("MAU_GIAO", "LOP_1") else 1.0

    wrong_height_cases = []
    round_open_cases = []
    shaky_cases = []
    diacritic_cases = []
    proportion_cases = []
    glyph_metrics = []

    heights_oly_all = []
    slants: list[float] = []
    stick_like_count = 0
    loop_count = 0
    min_hole_ref = max(10.0, (pitch * pitch) * 0.10)

    for g in glyphs:
        bw = max(1, g.bbox[2] - g.bbox[0])
        bh = max(1, g.bbox[3] - g.bbox[1])
        h_oly = bh / pitch
        w_oly = bw / pitch
        aspect = bw / float(bh)
        heights_oly_all.append(h_oly)

        if g.mask_crop is not None:
            sl = _principal_slant_deg(g.mask_crop)
            if sl is not None:
                slants.append(sl)
            has_loop = _has_enclosed_hole(g.mask_crop, min_hole_ref)
            if has_loop:
                loop_count += 1
            if aspect < 0.42 and not has_loop:
                stick_like_count += 1

        # 1. WRONG_HEIGHT_GRID (exact when expected_char is known)
        if g.expected_char is not None:
            target_oly = expected_height_oly(g.expected_char, grade_level)
            # Multi-letter connected cursive tokens (e.g. 'gh', 'nh') or 5-ô-ly tall loops get slightly wider tolerance
            eff_tol = max(height_tol, 0.78 if target_oly >= 4.5 else height_tol)
            if abs(h_oly - target_oly) > eff_tol:
                wrong_height_cases.append((g.glyph_id, g.expected_char, round(h_oly, 2), round(target_oly, 1)))

        # 2. ROUND_TOO_OPEN
        strict_unsup = g.expected_char is None
        check_round = strict_unsup or (_base_char(g.expected_char) in ROUND_LETTERS)
        round_open = bool(
            check_round
            and g.mask_crop is not None
            and _check_round_too_open(g.mask_crop, pitch, strict_unsupervised=strict_unsup)
        )
        if round_open:
            round_open_cases.append(g.glyph_id)

        # 3. SHAKY_STROKE
        wobble_ratio = _measure_stroke_shakiness(g.mask_crop, pitch) if g.mask_crop is not None else 0.0
        shaky_thresh = 0.40 if pitch < 11.0 else 0.34
        shaky = wobble_ratio >= shaky_thresh
        if shaky:
            shaky_cases.append((g.glyph_id, round(wobble_ratio, 3)))

        # 4. WRONG_DIACRITIC_POS
        diac_err = False
        for d in g.diacritics:
            dx_ratio = abs(d.cx - g.cx) / float(bw)
            if d.position == "above":
                gap_oly = max(0.0, (g.bbox[1] - d.bbox[3]) / pitch)
            else:
                gap_oly = max(0.0, (d.bbox[1] - g.bbox[3]) / pitch)
            if dx_ratio > 0.60 or gap_oly > 1.45:
                diac_err = True
                diacritic_cases.append((g.glyph_id, round(dx_ratio, 2), round(gap_oly, 2)))
                break

        # 5. POOR_PROPORTION (isolated single-letter crops only)
        prop_err = False
        if w_oly < 2.8 and h_oly >= 0.8:
            is_narrow = g.expected_char is not None and _base_char(g.expected_char) in NARROW_LETTERS
            if (h_oly <= expected_x_oly * 1.35 and aspect > 1.65) or (not is_narrow and g.expected_char is not None and w_oly < 0.55):
                prop_err = True
                proportion_cases.append((g.glyph_id, round(aspect, 2)))

        glyph_metrics.append({
            "id": g.glyph_id,
            "expected_char": g.expected_char,
            "height_oly": round(h_oly, 2),
            "width_oly": round(w_oly, 2),
            "wobble_ratio": round(wobble_ratio, 3),
            "round_open": round_open,
            "diacritic_err": diac_err,
            "proportion_err": prop_err,
        })

    n = max(1, len(glyphs))

    # Unsupervised WRONG_HEIGHT_GRID:
    # - On isolated single-character drill sheets (e.g. practicing 'l', 'b', 'h', 'k', 'g' at 2.5..5.2 ô ly),
    #   accept any standard letter height in [0.65, 5.45] ô ly, UNLESS rows/letters jump unevenly!
    # - On general multi-word essays, check 35th-percentile short-body height in valid_band.
    isolated_single_count = sum(1 for g in glyphs if ((g.bbox[2] - g.bbox[0]) / pitch) <= 2.4)
    is_char_drill = (isolated_single_count / float(n)) >= 0.65 and len(heights_oly_all) >= 8
    drill_height_mismatch = False
    if expected_text is None and len(heights_oly_all) >= 5:
        if is_char_drill:
            full_hs = np.asarray([h for h in heights_oly_all if h >= 0.8], dtype=np.float64)
            if len(full_hs) >= 8:
                med_drill_h = float(np.median(full_hs))
                if med_drill_h < 0.65 or med_drill_h > 5.45:
                    wrong_height_cases.append(("page_median", None, round(med_drill_h, 2), expected_x_oly))
                else:
                    # Detect isolated row-height jumps on single-letter drill sheets
                    # (e.g. Row 1 = 3.56 ô ly while 90% of rows sit tightly at 2.6 ô ly),
                    # WITHOUT firing on multi-section worksheets (e.g. 2 rows of 'a' + 2 rows of 'g').
                    row_meds = np.asarray(
                        [float(np.median([(g.bbox[3] - g.bbox[1]) / pitch for g in r])) for r in rows if len(r) >= 4],
                        dtype=np.float64,
                    )
                    if len(row_meds) >= 6:
                        rmed = float(np.median(row_meds))
                        riqr = float(np.percentile(row_meds, 75) - np.percentile(row_meds, 25))
                        bad_rows = [float(rm) for rm in row_meds if abs(rm - rmed) >= 0.58]
                        if riqr <= 0.32 and 1 <= len(bad_rows) <= max(1, int(0.18 * len(row_meds))):
                            drill_height_mismatch = True
                            for br in bad_rows:
                                wrong_height_cases.append(("drill_row_jump", None, round(br, 2), round(rmed, 1)))
        else:
            x_est = float(np.percentile(heights_oly_all, 35))
            valid_band = (0.65, 2.75) if grade_level in ("MAU_GIAO", "LOP_1") else (0.55, 3.45)
            if x_est < valid_band[0] or x_est > valid_band[1]:
                wrong_height_cases.append(("page_median", None, round(x_est, 2), expected_x_oly))

    # Measure within-row baseline float (letters floating off the row baseline)
    baseline_float_count = 0
    for r in rows:
        if len(r) < 4:
            continue
        bots = np.asarray([float(g.bbox[3]) for g in r], dtype=np.float64)
        xs_r = np.asarray([float(g.cx) for g in r], dtype=np.float64)
        row_med_h_oly = float(np.median([(g.bbox[3] - g.bbox[1]) / pitch for g in r]))
        float_tol = max(3.5, (0.36 if row_med_h_oly >= 3.8 else 0.24) * pitch)
        if xs_r.max() - xs_r.min() > 20.0:
            sl_b, int_b = np.polyfit(xs_r, bots, 1)
            res_b = np.abs(bots - (sl_b * xs_r + int_b))
            baseline_float_count += int(np.sum(res_b > float_tol))

    # Strict printed dark-line (ĐKN 1) alignment check: catch entire rows written on faint mid-block lines!
    off_major_rows = 0
    checked_major_rows = 0
    if major_baselines_y and len(major_baselines_y) >= 2:
        sorted_mb = sorted(float(b) for b in major_baselines_y)
        exp_has_desc = bool(expected_text) and any(_base_char(c) in ("g", "y", "p", "q") or c in ("G", "Y") for c in expected_text if not c.isspace())
        for r in rows:
            if len(r) < 3:
                continue
            r_y0 = float(np.median([g.bbox[1] for g in r]))
            r_y1 = float(np.median([g.bbox[3] for g in r]))
            r_h_oly = (r_y1 - r_y0) / pitch
            if r_h_oly < 1.1:
                continue
            checked_major_rows += 1
            dist_bot_oly = min(abs(b - r_y1) for b in sorted_mb) / pitch
            if dist_bot_oly <= 0.55:
                continue  # Sits cleanly on dark printed ĐKN 1
            # Check if this row is a genuine descender sitting cleanly on a dark major waist line
            is_desc_on_major = False
            if r_h_oly >= 3.4:
                # Top-heavy check across row glyphs when unsupervised
                top_heavy_votes = 0
                valid_votes = 0
                for g in r:
                    if g.mask_crop is not None and g.mask_crop.shape[0] >= 8:
                        mh = g.mask_crop.shape[0]
                        band = max(4, min(mh // 2, int(round(2.15 * pitch))))
                        ti = int(np.count_nonzero(g.mask_crop[:band, :] > 0))
                        bi = int(np.count_nonzero(g.mask_crop[mh - band :, :] > 0))
                        if ti + bi >= 20:
                            valid_votes += 1
                            if (ti / float(ti + bi)) >= 0.52:
                                top_heavy_votes += 1
                row_is_desc = exp_has_desc or (r_h_oly >= 6.35) or (valid_votes > 0 and (top_heavy_votes / float(valid_votes)) >= 0.50)
                if row_is_desc:
                    for b in sorted_mb:
                        ab = (b - r_y0) / pitch
                        bl = (r_y1 - b) / pitch
                        if (1.10 <= ab <= 2.65 and 1.45 <= bl <= 3.60) or (3.90 <= ab <= 5.80 and 1.60 <= bl <= 3.70):
                            is_desc_on_major = True
                            break
            if not is_desc_on_major:
                off_major_rows += 1

    # 6. IRREGULAR_STROKES — slant inconsistency & uneven scribbled basic strokes
    slant_mad = float(np.median(np.abs(np.asarray(slants) - np.median(slants))) * 1.4826) if len(slants) >= 8 else 0.0
    stick_ratio = stick_like_count / float(n)
    loop_ratio = loop_count / float(n)
    height_iqr_cv = 0.0
    if len(heights_oly_all) >= 6:
        arr_h = np.asarray(heights_oly_all, dtype=np.float64)
        med_h_oly = float(np.median(arr_h))
        if med_h_oly > 1e-6:
            q25, q75 = np.percentile(arr_h, [25, 75])
            height_iqr_cv = float(q75 - q25) / (1.349 * med_h_oly)

    slant_err_thr = 19.0 if is_char_drill else 26.0
    irregular_scribble = (
        expected_text is None
        and n >= 12
        and (
            (stick_ratio >= 0.55 and loop_ratio < 0.08 and (slant_mad >= 8.5 or (slant_mad >= 6.5 and height_iqr_cv >= 0.25)))
            or slant_mad >= slant_err_thr
        )
    )

    error_codes: list[str] = []
    findings: list[dict[str, Any]] = []
    penalty = 0.0

    if wrong_height_cases and (len(wrong_height_cases) / n >= 0.25 or expected_text is None):
        error_codes.append("WRONG_HEIGHT_GRID")
        sample = wrong_height_cases[0]
        if sample[1] is not None:
            msg = f"Chữ '{sample[1]}' đang cao {sample[2]} ô ly, cần viết chạm đủ chuẩn {sample[3]} ô ly nhé."
        elif drill_height_mismatch:
            msg = f"Độ cao các dòng chữ chưa đều nhau (có dòng/chữ cao {sample[2]} ô ly lệch so với mức chung {sample[3]} ô ly của bài). Bé giữ đều độ cao theo dòng kẻ ô ly nhé."
        else:
            msg = f"Độ cao thân chữ trung bình ({sample[2]} ô ly) đang lệch so với chuẩn {sample[3]} ô ly."
        findings.append({"code": "WRONG_HEIGHT_GRID", "message": msg, "affected_count": len(wrong_height_cases)})
        penalty += min(24.0, 12.0 + 20.0 * (len(wrong_height_cases) / n))

    if baseline_float_count >= max(4, int(0.06 * n)):
        drift_ratio = baseline_float_count / float(n)
        penalty += min(18.0, 4.0 + 32.0 * drift_ratio)
        if drift_ratio >= 0.16 and baseline_float_count >= 6:
            error_codes.append("BASELINE_DRIFT")
            findings.append({
                "code": "BASELINE_DRIFT",
                "message": "Nhiều chữ bị bay lên hoặc tụt xuống khỏi đường kẻ ngang đậm, bé đặt chân chữ bám sát dòng kẻ nhé.",
                "affected_count": baseline_float_count,
            })

    if checked_major_rows >= 3 and off_major_rows >= 2 and (off_major_rows / float(checked_major_rows)) >= 0.40:
        off_ratio = off_major_rows / float(checked_major_rows)
        penalty += min(24.0, 10.0 + 18.0 * off_ratio)
        if "BASELINE_DRIFT" not in error_codes:
            error_codes.append("BASELINE_DRIFT")
            findings.append({
                "code": "BASELINE_DRIFT",
                "message": f"Có {off_major_rows}/{checked_major_rows} hàng chữ đang viết lệch khỏi đường kẻ ngang đậm (ĐKN 1), bé đặt chân chữ ngồi đúng trên đường kẻ đậm nhé.",
                "affected_count": off_major_rows,
            })

    if round_open_cases and (len(round_open_cases) / n >= 0.22 or (len(glyphs) <= 4 and len(round_open_cases) >= 1)):
        error_codes.append("ROUND_TOO_OPEN")
        findings.append({
            "code": "ROUND_TOO_OPEN",
            "message": "Một số nét cong tròn (o, a, d, b...) chưa khép kín miệng nét, bé đưa bút khép tròn đều nhé.",
            "affected_count": len(round_open_cases),
        })
        penalty += min(20.0, 8.0 + 18.0 * (len(round_open_cases) / n))

    if shaky_cases and (len(shaky_cases) / n >= 0.28 or (len(glyphs) <= 3 and len(shaky_cases) >= 1)):
        error_codes.append("SHAKY_STROKE")
        findings.append({
            "code": "SHAKY_STROKE",
            "message": "Một vài nét bút còn hơi run, bé thả lỏng tay và đưa bút chậm đều tay hơn nhé.",
            "affected_count": len(shaky_cases),
        })
        penalty += min(22.0, 8.0 + 20.0 * (len(shaky_cases) / n))

    if diacritic_cases and (len(diacritic_cases) / n >= 0.20 or (len(glyphs) <= 4 and len(diacritic_cases) >= 1)):
        error_codes.append("WRONG_DIACRITIC_POS")
        findings.append({
            "code": "WRONG_DIACRITIC_POS",
            "message": "Vị trí dấu mũ/dấu thanh ở vài chữ hơi lệch hoặc xa thân chữ, bé đặt dấu cân giữa đầu chữ nhé.",
            "affected_count": len(diacritic_cases),
        })
        penalty += min(18.0, 8.0 + 18.0 * (len(diacritic_cases) / n))

    if proportion_cases and (len(proportion_cases) / n >= 0.25 or (len(glyphs) <= 4 and len(proportion_cases) >= 1)):
        error_codes.append("POOR_PROPORTION")
        findings.append({
            "code": "POOR_PROPORTION",
            "message": "Tỉ lệ chiều rộng/cao của một số chữ chưa cân đối theo ô ly.",
            "affected_count": len(proportion_cases),
        })
        penalty += min(16.0, 6.0 + 14.0 * (len(proportion_cases) / n))

    if irregular_scribble:
        error_codes.append("IRREGULAR_STROKES")
        if stick_ratio >= 0.55 and loop_ratio < 0.08:
            msg = "Các nét sổ/nét cơ bản đang xiêu vẹo, độ cao và độ nghiêng chưa đều nhau. Bé cầm bút chắc tay và kéo nét thẳng theo đường kẻ ô ly nhé."
            penalty += min(74.0, 56.0 + max(0.0, slant_mad - 6.0) * 1.8 + height_iqr_cv * 25.0)
        else:
            msg = "Độ nghiêng giữa các nét chữ chưa đều nhau (chỗ nghiêng trái, chỗ nghiêng phải). Bé giữ đều góc nghiêng bút khi viết nhé."
            penalty += min(34.0, 14.0 + max(0.0, slant_mad - 14.0) * 1.8)
        findings.append({"code": "IRREGULAR_STROKES", "message": msg, "slant_mad_deg": round(slant_mad, 2)})

    # Fine-grained self-consistency & micro-uniformity (prevents 100/100 saturation)
    reg = _compute_glyph_regularity(glyphs, pitch, slants)
    base_reg = int(reg["base_regularity"])
    if reg["uneven_shape"] and "IRREGULAR_STROKES" not in error_codes:
        error_codes.append("UNEVEN_STROKE_SHAPE")
        findings.append({
            "code": "UNEVEN_STROKE_SHAPE",
            "message": "Hình dáng và độ rộng/dài nét khuyết giữa các con chữ chưa thật đều nhau. Bé giữ đều tay để các chữ giống nhau hơn nhé.",
            "prototype_iou": reg["prototype_iou"],
            "dim_cv": reg["dim_cv"],
        })

    stroke_score = int(max(20, min(100, round(float(base_reg) - penalty))))
    return {
        "stroke_quality_score": stroke_score,
        "base_regularity": base_reg,
        "prototype_iou": reg["prototype_iou"],
        "abstained": False,
        "abstain_reason": None,
        "glyph_count": len(glyphs),
        "row_count": len(rows),
        "row_summaries": row_summaries,
        "slant_mad_deg": round(slant_mad, 2),
        "stick_ratio": round(stick_ratio, 3),
        "error_codes": error_codes,
        "findings": findings,
        "glyph_metrics": glyph_metrics,
        "_extracted_glyphs": glyphs,
    }
