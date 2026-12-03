"""Glyph & Vietnamese diacritic extractor from clean Tier-1 handwriting masks."""
from dataclasses import dataclass, field
import unicodedata
import cv2
import numpy as np


@dataclass
class DiacriticInfo:
    bbox: list[int]  # [x0, y0, x1, y1]
    area: int
    cx: float
    cy: float
    position: str  # "above" | "below"


@dataclass
class GlyphInfo:
    glyph_id: str
    row_index: int
    bbox: list[int]       # Body bbox [x0, y0, x1, y1]
    full_bbox: list[int]  # Body + diacritics bbox
    area: int
    cx: float
    cy: float
    baseline_y: float
    diacritics: list[DiacriticInfo] = field(default_factory=list)
    expected_char: str | None = None
    mask_crop: np.ndarray | None = None  # uint8 binary mask within `bbox`


def _reattach_split_bodies(bodies: list[dict], ref_pitch: float, max_comb_h_oly: float = 8.5) -> list[dict]:
    """Iteratively re-attach vertically split parts of a single glyph/digraph (e.g. broken on grid lines).

    Supports multi-piece breaks (e.g. '4' peak + leg, 'g' bowl + tail, 'gh' upper 'h' loop)
    while guarding against cross-row merges by capping total height and fragment dimensions.
    """
    if len(bodies) < 2:
        return bodies
    max_v_gap = max(5.0, ref_pitch * 0.62)
    max_desc_loop_gap = max(14.0, ref_pitch * 2.35)
    max_frag_w = max(24.0, ref_pitch * 3.80)
    max_frag_h = max(16.0, ref_pitch * 3.80)
    max_comb_h = max(36.0, ref_pitch * max_comb_h_oly)
    max_single_w = max(28.0, ref_pitch * 8.80)

    items = [
        {**b, "labels": list(b.get("labels") or [b["label"]])}
        for b in bodies
    ]

    for _pass in range(3):
        items.sort(key=lambda c: (c["bbox"][1], c["bbox"][0]))
        used = [False] * len(items)
        out: list[dict] = []
        merged_any = False
        n = len(items)
        for i in range(n):
            if used[i]:
                continue
            a = items[i]
            for j in range(i + 1, n):
                if used[j]:
                    continue
                b = items[j]
                ax0, ay0, ax1, ay1 = a["bbox"]
                bx0, by0, bx1, by1 = b["bbox"]
                v_gap = by0 - ay1
                if v_gap > max_desc_loop_gap:
                    break  # Sorted by y0 -> no subsequent item can be vertically close
                aw, ah = max(1, ax1 - ax0), ay1 - ay0
                bw, bh = max(1, bx1 - bx0), by1 - by0
                nx0, ny0 = min(ax0, bx0), min(ay0, by0)
                nx1, ny1 = max(ax1, bx1), max(ay1, by1)
                comb_h = ny1 - ny0
                comb_w = nx1 - nx0
                x_ov = min(ax1, bx1) - max(ax0, bx0)

                if v_gap > max_v_gap:
                    # Extended bridge ONLY for broken lower descender loop of 5-ô-ly letters ('g', 'y')
                    is_desc_loop_pair = (
                        ah >= ref_pitch * 1.45
                        and bh <= ref_pitch * 1.90
                        and bw <= ref_pitch * 1.55
                        and (ref_pitch * 3.80) <= comb_h <= (ref_pitch * 5.45)
                        and comb_w <= min(ref_pitch * 2.65, max(aw, bw) + max(4.0, 0.35 * ref_pitch))
                        and x_ov >= 0.45 * min(aw, bw)
                    )
                    if not is_desc_loop_pair:
                        continue
                else:
                    # At least one piece must be a fragment (not two full-height rows touching)
                    a_is_frag = ah <= max_frag_h and aw <= max_frag_w
                    b_is_frag = bh <= max_frag_h and bw <= max_frag_w
                    if not (a_is_frag or b_is_frag):
                        continue
                    if comb_h > max_comb_h:
                        continue
                    # If combining with a wide digraph/word (> 3.6 ô ly), fragment must stay within its X span
                    if max(aw, bw) > max_single_w and comb_w > max(aw, bw) + max(4.0, 0.35 * ref_pitch):
                        continue
                    if max(aw, bw) <= max_single_w and comb_w > max_single_w:
                        continue
                    x_tol = max(4.0, 0.28 * ref_pitch)
                    if not (x_ov >= -x_tol and (x_ov >= 0.20 * min(aw, bw) or abs(ax1 - bx0) <= x_tol or abs(bx1 - ax0) <= x_tol)):
                        continue

                tot_area = a["area"] + b["area"]
                a = {
                    "label": a["label"],
                    "labels": a["labels"] + b["labels"],
                    "bbox": [nx0, ny0, nx1, ny1],
                    "w": comb_w,
                    "h": comb_h,
                    "area": tot_area,
                    "cx": (a["cx"] * a["area"] + b["cx"] * b["area"]) / float(tot_area),
                    "cy": (a["cy"] * a["area"] + b["cy"] * b["area"]) / float(tot_area),
                }
                used[j] = True
                merged_any = True
            out.append(a)
        items = out
        if not merged_any:
            break
    return items


def _reattach_hairline_splits(bodies: list[dict], ref_pitch: float) -> list[dict]:
    """Merge adjacent horizontal pieces of a single letter/digraph broken on a hairline connector.

    Only merges components with tiny horizontal gap (<= 0.42 * pitch) and vertical overlap
    within a single letter/digraph width cap (<= 6.8 * pitch), preserving word boundaries.
    """
    if len(bodies) < 2:
        return bodies
    max_h_gap = max(3.5, ref_pitch * 0.36)
    max_thin_stem_gap = max(7.0, ref_pitch * 0.82)
    max_comb_w = max(30.0, ref_pitch * 8.80)
    max_comb_h = max(36.0, ref_pitch * 8.50)

    items = [{**b, "labels": list(b.get("labels") or [b["label"]])} for b in bodies]
    for _pass in range(3):
        items.sort(key=lambda c: (c["bbox"][0], c["bbox"][1]))
        used = [False] * len(items)
        out: list[dict] = []
        merged_any = False
        n = len(items)
        for i in range(n):
            if used[i]:
                continue
            a = items[i]
            for j in range(i + 1, n):
                if used[j]:
                    continue
                b = items[j]
                ax0, ay0, ax1, ay1 = a["bbox"]
                bx0, by0, bx1, by1 = b["bbox"]
                h_gap = bx0 - ax1
                if h_gap > max_thin_stem_gap:
                    break  # Sorted by x0 -> no later component can be horizontally close
                aw, bw = max(1, ax1 - ax0), max(1, bx1 - bx0)
                ah, bh = max(1, ay1 - ay0), max(1, by1 - by0)
                nx0, ny0 = min(ax0, bx0), min(ay0, by0)
                nx1, ny1 = max(ax1, bx1), max(ay1, by1)
                # Standard hairline gap (<= 0.36 * pitch), OR broken thin-stroke stem next to oval (<= 0.82 * pitch)
                is_thin_stem_pair = (
                    min(aw, bw) <= ref_pitch * 0.48
                    and (nx1 - nx0) <= ref_pitch * 2.35
                    and (ny1 - ny0) <= ref_pitch * 5.60
                )
                if h_gap > max_h_gap and not is_thin_stem_pair:
                    continue
                y_ov = min(ay1, by1) - max(ay0, by0)
                # Must share vertical row band (overlap >= 25% of shorter body or close descender/ascender pair)
                if y_ov < max(4.0, 0.22 * min(ah, bh)) and abs(a["cy"] - b["cy"]) > 2.4 * ref_pitch:
                    continue
                if (nx1 - nx0) > max_comb_w or (ny1 - ny0) > max_comb_h:
                    continue
                tot_area = a["area"] + b["area"]
                a = {
                    "label": a["label"],
                    "labels": a["labels"] + b["labels"],
                    "bbox": [nx0, ny0, nx1, ny1],
                    "w": nx1 - nx0,
                    "h": ny1 - ny0,
                    "area": tot_area,
                    "cx": (a["cx"] * a["area"] + b["cx"] * b["area"]) / float(tot_area),
                    "cy": (a["cy"] * a["area"] + b["cy"] * b["area"]) / float(tot_area),
                }
                used[j] = True
                merged_any = True
            out.append(a)
        items = out
        if not merged_any:
            break
    return items


def _reattach_descender_tips(bodies: list[dict], small_marks: list[dict], ref_pitch: float) -> tuple[list[dict], list[dict]]:
    """Re-attach tiny detached bottom stroke tips / broken lower loop curves back onto their parent body."""
    if not bodies or not small_marks:
        return bodies, small_marks
    max_gap = max(4.0, ref_pitch * 0.35)
    max_loop_gap = max(10.0, ref_pitch * 2.35)
    kept_marks: list[dict] = []
    for m in small_marks:
        mx0, my0, mx1, my1 = m["bbox"]
        mw, mh = max(1, mx1 - mx0), max(1, my1 - my0)
        is_round_dot = (0.65 <= (mw / float(mh)) <= 1.55) and mh <= ref_pitch * 0.45 and mw <= ref_pitch * 0.45
        is_loop_curve = (mh <= ref_pitch * 0.90) and (mw >= ref_pitch * 0.38) and not is_round_dot
        attached = False
        if not is_round_dot:
            best_b = None
            best_gap = 1e9
            for b in bodies:
                bx0, by0, bx1, by1 = b["bbox"]
                bw = max(1, bx1 - bx0)
                x_ov = min(mx1, bx1) - max(mx0, bx0)
                v_gap = my0 - by1
                gap_lim = max_loop_gap if is_loop_curve else max_gap
                x_ok = (x_ov >= max(2, 0.25 * mw)) or (bx0 - 0.35 * ref_pitch <= m["cx"] <= bx1 + 0.35 * ref_pitch)
                if -3 <= v_gap <= gap_lim and x_ok and (max(mx1, bx1) - min(mx0, bx0)) <= max(bw + 4, ref_pitch * 2.35):
                    ny0, ny1 = min(by0, my0), max(by1, my1)
                    if (ny1 - ny0) <= (ref_pitch * 5.6 if v_gap > max_gap else ref_pitch * 8.5):
                        if v_gap < best_gap:
                            best_gap = v_gap
                            best_b = b
            if best_b is not None:
                bx0, by0, bx1, by1 = best_b["bbox"]
                nx0, ny0 = min(bx0, mx0), min(by0, my0)
                nx1, ny1 = max(bx1, mx1), max(by1, my1)
                tot_area = best_b["area"] + m["area"]
                best_b["labels"] = list(best_b.get("labels") or [best_b["label"]]) + [m["label"]]
                best_b["bbox"] = [nx0, ny0, nx1, ny1]
                best_b["w"] = nx1 - nx0
                best_b["h"] = ny1 - ny0
                best_b["cx"] = (best_b["cx"] * best_b["area"] + m["cx"] * m["area"]) / float(tot_area)
                best_b["cy"] = (best_b["cy"] * best_b["area"] + m["cy"] * m["area"]) / float(tot_area)
                best_b["area"] = tot_area
                attached = True
        if not attached:
            kept_marks.append(m)
    return bodies, kept_marks


def _normalize_expected_chars(expected_text: str | None) -> list[str]:
    if not expected_text:
        return []
    return [ch for ch in expected_text if not ch.isspace()]


def extract_glyphs_by_row(
    handwriting_mask: np.ndarray,
    grid_pitch_px: float | None = None,
    expected_text: str | None = None,
    min_area: int = 12,
) -> tuple[list[list[GlyphInfo]], list[dict]]:
    """Extract row-grouped glyphs with attached Vietnamese diacritics.

    Returns (rows_of_glyphs, row_summaries).
    """
    binary = (np.asarray(handwriting_mask) > 0).astype(np.uint8)
    h, w = binary.shape
    if int(binary.sum()) < min_area:
        return [], []

    count, labels, stats, centroids = cv2.connectedComponentsWithStats(binary, connectivity=8)
    comps = []
    for idx in range(1, count):
        x, y, cw, ch, area = map(int, stats[idx])
        if area < min_area or ch < 3 or cw < 2:
            continue
        # Ignore huge page-spanning border artifacts
        if cw > w * 0.85 and ch > h * 0.50:
            continue
        # Ignore small decorative floral-border / frame corner noise on real photographed pages
        if grid_pitch_px is not None and min(h, w) >= 600:
            near_edge = (x < w * 0.035) or (x + cw > w * 0.965) or (y < h * 0.032) or (y + ch > h * 0.968)
            in_corner = ((x < w * 0.095) or (x + cw > w * 0.905)) and ((y < h * 0.145) or (y + ch > h * 0.875))
            if (near_edge and ch <= grid_pitch_px * 1.85 and cw <= grid_pitch_px * 1.85) or (
                in_corner and ch <= grid_pitch_px * 1.45 and cw <= grid_pitch_px * 1.45
            ):
                continue
        comps.append({
            "label": idx,
            "bbox": [x, y, x + cw, y + ch],
            "w": cw,
            "h": ch,
            "area": area,
            "cx": float(centroids[idx][0]),
            "cy": float(centroids[idx][1]),
        })
    if not comps:
        return [], []

    # Estimate typical body height to separate diacritics from main letter bodies
    heights = np.array([c["h"] for c in comps], dtype=float)
    med_h = float(np.median(heights))
    ref_h = float(grid_pitch_px * 1.8) if grid_pitch_px is not None else med_h
    diacritic_max_h = max(6.0, min(ref_h * 0.52, med_h * 0.62))
    diacritic_max_area = max(35.0, (ref_h * 0.45) ** 2)

    bodies = []
    small_marks = []
    for c in comps:
        if c["h"] <= diacritic_max_h and c["area"] <= diacritic_max_area:
            small_marks.append(c)
        else:
            bodies.append(c)

    # If everything was tiny (e.g., very small image), treat all as bodies
    if not bodies:
        bodies, small_marks = comps, []
    else:
        ref_pitch = float(grid_pitch_px) if grid_pitch_px is not None else max(8.0, med_h * 0.5)
        bodies, small_marks = _reattach_descender_tips(bodies, small_marks, ref_pitch)
        bodies = _reattach_split_bodies(bodies, ref_pitch)
        bodies = _reattach_hairline_splits(bodies, ref_pitch)
        bodies, small_marks = _reattach_split_bodies(bodies, ref_pitch), small_marks
        bodies, small_marks = _reattach_descender_tips(bodies, small_marks, ref_pitch)

    # Group bodies into horizontal writing rows by vertical center
    row_tol = max(12.0, (grid_pitch_px * 1.6) if grid_pitch_px is not None else (med_h * 0.75))
    bodies.sort(key=lambda c: c["cy"])
    raw_rows: list[list[dict]] = []
    for b in bodies:
        if not raw_rows:
            raw_rows.append([b])
            continue
        row_cy = float(np.median([x["cy"] for x in raw_rows[-1]]))
        if abs(b["cy"] - row_cy) <= row_tol:
            raw_rows[-1].append(b)
        else:
            raw_rows.append([b])

    # Attach diacritics to their nearest horizontally-overlapping body
    attached_map: dict[int, list[DiacriticInfo]] = {}
    search_dy = max(14.0, (grid_pitch_px * 2.0) if grid_pitch_px is not None else (med_h * 1.15))
    for mark in small_marks:
        mx0, my0, mx1, my1 = mark["bbox"]
        mcx, mcy = mark["cx"], mark["cy"]
        best_body = None
        best_dist = 1e9
        best_pos = "above"
        for b in bodies:
            bx0, by0, bx1, by1 = b["bbox"]
            bw = max(1, bx1 - bx0)
            # Horizontal alignment within body +/- 0.45 * body_width
            if mcx < bx0 - 0.45 * bw or mcx > bx1 + 0.45 * bw:
                continue
            if my1 <= by0 + 4 and (by0 - my1) <= search_dy:
                dist = abs(mcx - b["cx"]) + (by0 - my1) * 1.2
                if dist < best_dist:
                    best_dist, best_body, best_pos = dist, b, "above"
            elif my0 >= by1 - 4 and (my0 - by1) <= search_dy * 0.75:
                dist = abs(mcx - b["cx"]) + (my0 - by1) * 1.2
                if dist < best_dist:
                    best_dist, best_body, best_pos = dist, b, "below"
        if best_body is not None:
            attached_map.setdefault(best_body["label"], []).append(
                DiacriticInfo(
                    bbox=mark["bbox"],
                    area=mark["area"],
                    cx=mcx,
                    cy=mcy,
                    position=best_pos,
                )
            )

    expected_chars = _normalize_expected_chars(expected_text)
    single_letter_mode = len(set(expected_chars)) == 1 and len(expected_chars) >= 1

    rows_out: list[list[GlyphInfo]] = []
    row_summaries: list[dict] = []
    global_idx = 0

    for r_idx, row in enumerate(raw_rows):
        row.sort(key=lambda c: c["bbox"][0])
        # Estimate row baseline as 75th percentile of body bottoms (robust to descenders g, y, p, q)
        bottoms = [b["bbox"][3] for b in row]
        row_baseline = float(np.percentile(bottoms, 75))
        glyphs_in_row: list[GlyphInfo] = []
        for b in row:
            x0, y0, x1, y1 = b["bbox"]
            diacs = attached_map.get(b["label"], [])
            fx0 = min([x0] + [d.bbox[0] for d in diacs])
            fy0 = min([y0] + [d.bbox[1] for d in diacs])
            fx1 = max([x1] + [d.bbox[2] for d in diacs])
            fy1 = max([y1] + [d.bbox[3] for d in diacs])
            lbl_list = b.get("labels") or [b["label"]]
            crop = np.isin(labels[y0:y1, x0:x1], lbl_list).astype(np.uint8) * 255
            exp_ch = expected_chars[0] if single_letter_mode else None
            glyphs_in_row.append(
                GlyphInfo(
                    glyph_id=f"R{r_idx + 1:02d}_G{len(glyphs_in_row) + 1:02d}",
                    row_index=r_idx,
                    bbox=[x0, y0, x1, y1],
                    full_bbox=[fx0, fy0, fx1, fy1],
                    area=b["area"],
                    cx=b["cx"],
                    cy=b["cy"],
                    baseline_y=row_baseline,
                    diacritics=diacs,
                    expected_char=exp_ch,
                    mask_crop=crop,
                )
            )
            global_idx += 1

        rows_out.append(glyphs_in_row)
        row_summaries.append({
            "row_index": r_idx,
            "glyph_count": len(glyphs_in_row),
            "baseline_y": round(row_baseline, 2),
            "median_body_height_px": round(float(np.median([g.bbox[3] - g.bbox[1] for g in glyphs_in_row])), 2),
        })

    # If multi-character expected_text matches total glyph count within +-20%, align sequentially
    if not single_letter_mode and expected_chars and global_idx > 0:
        flat_glyphs = [g for row in rows_out for g in row]
        if abs(len(flat_glyphs) - len(expected_chars)) <= max(1, int(0.20 * len(expected_chars))):
            for g, ch in zip(flat_glyphs, expected_chars):
                g.expected_char = ch

    return rows_out, row_summaries
