"""Export 128x128 2-channel domain-invariant glyph crops for Tier 2B CNN.

Channel 0: Normalized Tier-1 handwriting ink mask (strips paper color, shadows & ink hue).
Channel 1: Canonical MoET QĐ 31/2002 ô-ly grid anchored at the true printed baseline `ĐKN 1`.

Window geometry (`window_oly = 9.5`, `baseline_frac = 0.64`):
- 6.08 ô ly above `ĐKN 1` -> fits full 5-ô-ly ascenders/capitals + Vietnamese diacritics/tones.
- 3.42 ô ly below `ĐKN 1` -> fits full 3-ô-ly descenders (`g, y, G, Y`) without clipping.
"""
import json
from pathlib import Path
import unicodedata
import cv2
import numpy as np

from .glyph_extractor import GlyphInfo


def _char_expected_above_below(ch: str) -> tuple[float, float]:
    """MoET QĐ 31/2002 (above ĐKN 1, below ĐKN 1) heights in ô ly for Cỡ Lớn (LOP_1)."""
    if not ch:
        return 2.0, 0.0
    if ch.isdigit():
        return 4.0, 0.0
    if ch.isupper():
        return (5.0, 3.0) if ch in ("G", "Y") else (5.0, 0.0)
    b = ch.lower() if ch in ("đ", "Đ") else (unicodedata.normalize("NFD", ch)[0].lower() if ch else "")
    if b in ("g", "y"):
        return 2.0, 3.0
    if b in ("p", "q"):
        return 2.0, 2.0
    if b in ("b", "h", "k", "l"):
        return 5.0, 0.0
    if b in ("d", "đ"):
        return 4.0, 0.0
    if b == "t":
        return 3.0, 0.0
    if b in ("r", "s"):
        return 2.5, 0.0
    return 2.0, 0.0


def _compute_half_block_lines(sorted_b: list[float], pitch: float) -> list[float]:
    """Compute 2-ô-ly midpoint horizontal grid lines on 4-ô-ly paper (empty on 5-ô-ly paper)."""
    if len(sorted_b) < 2:
        return []
    steps = [b1 - b0 for b0, b1 in zip(sorted_b, sorted_b[1:]) if 3.4 * pitch <= (b1 - b0) <= 4.6 * pitch]
    if not steps:
        return []
    half_lines = [
        0.5 * (b0 + b1)
        for b0, b1 in zip(sorted_b, sorted_b[1:])
        if 3.4 * pitch <= (b1 - b0) <= 4.6 * pitch
    ]
    med_step = float(np.median(steps))
    half_lines.insert(0, sorted_b[0] - 0.5 * med_step)
    half_lines.append(sorted_b[-1] + 0.5 * med_step)
    return half_lines


def _snap_with_half_block(
    target_y: float,
    major_baselines_y: list[float] | None,
    pitch: float,
    max_snap_oly: float,
    allow_half_block: bool = True,
) -> float:
    """Snap target_y to nearest major baseline, or optionally 2-ô-ly half-block line on 4-ô-ly paper."""
    if not major_baselines_y:
        return target_y
    sorted_b = sorted(float(b) for b in major_baselines_y)
    best_major = min(sorted_b, key=lambda by: abs(by - target_y))
    dist_major = abs(best_major - target_y)

    # On 4-ô-ly paper (adjacent major lines separated by ~4*pitch), tall 5-8 ô-ly rows spaced
    # every 6 or 10 ô ly alternate between major lines and exact 2-ô-ly mid-block grid lines.
    if allow_half_block and dist_major > 1.35 * pitch:
        half_lines = _compute_half_block_lines(sorted_b, pitch)
        if half_lines:
            best_half = min(half_lines, key=lambda hy: abs(hy - target_y))
            if abs(best_half - target_y) <= 0.48 * pitch:
                return float(best_half)

    if dist_major <= max_snap_oly * pitch:
        return float(best_major)
    return float(best_major) if not allow_half_block else target_y


def _is_top_heavy_descender_mask(glyph_mask: np.ndarray | None, pitch: float) -> bool | None:
    """Distinguish descenders (g, y, p, q, ng: oval/body in upper ~2.2 ô ly) from ascenders (b, d, h, k, l, ba: body in lower ~2.2 ô ly)."""
    if glyph_mask is None or glyph_mask.size == 0 or glyph_mask.shape[0] < 8:
        return None
    h = glyph_mask.shape[0]
    band = max(4, min(h // 2, int(round(2.15 * pitch))))
    top_ink = int(np.count_nonzero(glyph_mask[:band, :] > 0))
    bot_ink = int(np.count_nonzero(glyph_mask[h - band :, :] > 0))
    tot = top_ink + bot_ink
    if tot < 20:
        return None
    return (top_ink / float(tot)) >= 0.52


def nearest_printed_baseline(
    y_ref: float,
    major_baselines_y: list[float] | None,
    grid_pitch_px: float,
    max_snap_oly: float = 1.45,
    expected_below_oly: float | None = None,
    expected_above_oly: float | None = None,
    glyph_bbox: list[int] | None = None,
    expected_char: str | None = None,
    glyph_mask: np.ndarray | None = None,
    allow_half_block: bool = True,
) -> float:
    """Snap to the true printed `ĐKN 1` writing baseline, accounting for descenders (g, y, p, q, G, Y, gh).

    - When `allow_half_block=False` (strict production mode), ONLY true dark printed major baselines
      (`major_baselines_y`) are valid `ĐKN 1` anchors, so writing on faint mid-block lines is caught
      as `BASELINE_DRIFT`.
    """
    pitch = max(4.0, float(grid_pitch_px))

    if expected_below_oly is None and expected_char:
        ch_clean = expected_char.strip()
        if ch_clean:
            ab_pairs = [_char_expected_above_below(c) for c in ch_clean if not c.isspace()]
            if ab_pairs:
                expected_above_oly = max(p[0] for p in ab_pairs)
                expected_below_oly = max(p[1] for p in ab_pairs)

    if expected_below_oly is not None and expected_below_oly > 0.5:
        if glyph_bbox is not None and expected_above_oly is not None and expected_above_oly > 0.5:
            target_from_top = float(glyph_bbox[1]) + float(expected_above_oly) * pitch
            return _snap_with_half_block(target_from_top, major_baselines_y, pitch, max_snap_oly, allow_half_block=allow_half_block)

        target_y = float(y_ref) - float(expected_below_oly) * pitch
        return _snap_with_half_block(target_y, major_baselines_y, pitch, max_snap_oly, allow_half_block=allow_half_block)

    if not major_baselines_y:
        return float(y_ref)

    # Unsupervised descender check (only when expected_below_oly is unknown):
    if expected_below_oly is None and glyph_bbox is not None:
        gy0, gy1 = float(glyph_bbox[1]), float(glyph_bbox[3])
        h_oly = (gy1 - gy0) / pitch
        sorted_b = sorted(float(b) for b in major_baselines_y)
        half_lines = _compute_half_block_lines(sorted_b, pitch) if allow_half_block else []
        all_lines = sorted(sorted_b + half_lines)

        # Case A: Tall 8-ô-ly descenders (G, Y, gh, ngh: 5 above + 3 below -> h_oly >= 6.35)
        if h_oly >= 6.35:
            waist_tall = [
                by for by in all_lines
                if 3.9 <= ((by - gy0) / pitch) <= 5.8
                and 1.6 <= ((gy1 - by) / pitch) <= 3.7
            ]
            if waist_tall:
                return min(
                    waist_tall,
                    key=lambda by: abs((by - gy0) / pitch - 5.0) + abs((gy1 - by) / pitch - 3.0),
                )

        # Case B: 4-5 ô-ly descenders (g, y: 2+3; p, q: 2+2; ng: 2+3)
        if 3.3 <= h_oly < 6.35:
            top_heavy = _is_top_heavy_descender_mask(glyph_mask, pitch)
            if top_heavy is not False:
                best_near_bot = min(sorted_b, key=lambda by: abs(by - gy1))
                bot_off_major = abs(best_near_bot - gy1) > 0.55 * pitch
                cand_pool = all_lines if top_heavy is True else (sorted_b if bot_off_major else [])
                waist_cands = []
                for by in cand_pool:
                    above_b = (by - gy0) / pitch
                    below_b = (gy1 - by) / pitch
                    if 2.35 <= below_b <= 3.6 and 1.10 <= above_b <= 2.65:
                        waist_cands.append((by, abs(above_b - 2.0) + abs(below_b - 3.0)))
                    elif 1.45 <= below_b < 2.35 and 1.10 <= above_b <= 2.45:
                        waist_cands.append((by, abs(above_b - 2.0) + abs(below_b - 2.0)))
                if waist_cands:
                    return min(waist_cands, key=lambda pair: pair[1])[0]

    return _snap_with_half_block(float(y_ref), major_baselines_y, pitch, max_snap_oly, allow_half_block=allow_half_block)


def build_2ch_crop_128(
    handwriting_mask: np.ndarray,
    glyph: GlyphInfo,
    grid_pitch_px: float,
    size: int = 128,
    window_oly: float = 9.5,
    baseline_frac: float = 0.64,
    snap_baseline_y: float | None = None,
) -> np.ndarray:
    """Return uint8 array [2, size, size]: ch0=normalized glyph mask, ch1=canonical ô-ly grid."""
    h, w = handwriting_mask.shape[:2]
    x0, y0, x1, y1 = glyph.full_bbox
    pitch = max(4.0, float(grid_pitch_px))
    win = max(24.0, pitch * float(window_oly))
    cx = 0.5 * (x0 + x1)

    anchor_y = float(snap_baseline_y) if snap_baseline_y is not None else float(glyph.baseline_y)
    top_y = anchor_y - win * float(baseline_frac)
    left_x = cx - win * 0.50

    ix0, iy0 = int(round(left_x)), int(round(top_y))
    iw = max(16, int(round(win)))
    patch = np.zeros((iw, iw), dtype=np.uint8)

    sx0, sy0 = max(0, ix0), max(0, iy0)
    sx1, sy1 = min(w, ix0 + iw), min(h, iy0 + iw)
    if sx1 > sx0 and sy1 > sy0:
        dx0, dy0 = sx0 - ix0, sy0 - iy0
        patch[dy0 : dy0 + (sy1 - sy0), dx0 : dx0 + (sx1 - sx0)] = (
            handwriting_mask[sy0:sy1, sx0:sx1] > 0
        ).astype(np.uint8) * 255

    ch0 = cv2.resize(patch, (size, size), interpolation=cv2.INTER_AREA)

    # Channel 1: canonical MoET QĐ 31/2002 ô-ly grid
    # k = 0 -> ĐKN 1 (255); k in (2, 4) -> ĐKN 3 & ĐKN 5 (195); k in (5, -2, -3) -> ĐKN 6 & lower limits (150)
    ch1 = np.zeros((size, size), dtype=np.uint8)
    step = size / float(window_oly)
    base_y = size * float(baseline_frac)
    for k in range(-4, 7):
        yy = int(round(base_y - k * step))
        if 0 <= yy < size:
            if k == 0:
                val = 255
            elif k in (2, 4):
                val = 195
            elif k in (5, -2, -3):
                val = 150
            else:
                val = 95
            ch1[yy, :] = val
    for k in range(-5, 6):
        xx = int(round(size * 0.5 + k * step))
        if 0 <= xx < size:
            ch1[:, xx] = 150 if (k % 4 == 0) else 95

    return np.stack([ch0, ch1], axis=0)


def export_glyph_crops_2b(
    handwriting_mask: np.ndarray,
    glyphs: list[GlyphInfo],
    grid_pitch_px: float,
    output_dir: str | Path,
    page_stem: str = "page",
    major_baselines_y: list[float] | None = None,
) -> list[dict]:
    """Save 2-channel 128x128 `.npy` crops + visual preview PNGs and manifest."""
    out = Path(output_dir)
    out.mkdir(parents=True, exist_ok=True)
    records = []
    for g in glyphs:
        snap_y = nearest_printed_baseline(
            g.baseline_y,
            major_baselines_y,
            grid_pitch_px,
            glyph_bbox=g.bbox,
            expected_char=g.expected_char,
            glyph_mask=g.mask_crop,
        )
        arr = build_2ch_crop_128(
            handwriting_mask,
            g,
            grid_pitch_px,
            snap_baseline_y=snap_y,
        )
        name = f"{page_stem}_{g.glyph_id}"
        npy_path = out / f"{name}.npy"
        np.save(npy_path, arr)
        vis = np.full((128, 128, 3), 255, dtype=np.uint8)
        vis[arr[1] > 0] = [205, 220, 240]
        vis[arr[1] >= 240] = [130, 165, 225]
        vis[arr[0] > 64] = [30, 120, 70]
        cv2.imwrite(str(out / f"{name}.png"), cv2.cvtColor(vis, cv2.COLOR_RGB2BGR))
        records.append({
            "id": name,
            "npy": npy_path.name,
            "expected_char": g.expected_char,
            "bbox": g.full_bbox,
            "grid_pitch_px": round(grid_pitch_px, 2),
            "baseline_y": round(float(snap_y), 1),
        })
    (out / f"{page_stem}_crops_manifest.json").write_text(
        json.dumps(records, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return records
