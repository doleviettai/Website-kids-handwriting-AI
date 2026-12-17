"""End-to-end multi-page homework grader (Tier 1 ONNX + Grid Analyzer + Tier 2A -> Contract JSON).

Produces output strictly matching ROADMAP.md Section 6 Contract JSON:
- `direction_score = None` and `stroke_order_score = None` (invariant for CAMERA).
- Transparent abstinence / `needs_attention = True` when image is unreadable or
  grid pitch cannot be reliably measured — never fabricates scores.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any, Sequence

import cv2
import numpy as np
from PIL import Image, ImageOps

from app.homework_grader.contract import build_grade_contract, rating_from_score
from app.homework_grader.content.groq_essay_grader import grade_content_with_groq
from app.homework_grader.grid.grid_lines import analyze_notebook_grid
from app.homework_grader.presentation.kids_presentation import compute_presentation_metrics_on_grid
from app.homework_grader.presentation.onnx_inference import OnnxPresentationPredictor, infer_page_v2, load_onnx_predictor
from app.homework_grader.strokes.glyph_extractor import extract_glyphs_by_row
from app.homework_grader.strokes.onnx_tier2b import OnnxTier2BPredictor, evaluate_strokes_2b_onnx, load_tier2b_predictor
from app.homework_grader.strokes.stroke_geometry_2a import evaluate_strokes_2a


def _load_rgb(source: str | Path | np.ndarray, max_side: int = 1536) -> np.ndarray:
    if isinstance(source, np.ndarray):
        if source.ndim == 3 and source.shape[2] == 3 and source.dtype == np.uint8:
            rgb = source
        else:
            raise ValueError("Expected uint8 RGB numpy array [H, W, 3].")
    else:
        with Image.open(source) as im:
            im = ImageOps.exif_transpose(im).convert("RGB")
            rgb = np.array(im)
    h, w = rgb.shape[:2]
    # Smart downscale ONLY for large photos (> 1536 px) to align cleanly with 512px ONNX tiles
    if max_side > 0 and max(h, w) > max_side:
        scale = float(max_side) / float(max(h, w))
        nw = max(1, int(round(w * scale)))
        nh = max(1, int(round(h * scale)))
        rgb = cv2.resize(rgb, (nw, nh), interpolation=cv2.INTER_AREA)
    return rgb


def grade_single_page(
    rgb: np.ndarray,
    predictor: OnnxPresentationPredictor,
    grade_level: str = "LOP_1",
    expected_text: str | None = None,
    batch: int = 2,
    tier2b_predictor: OnnxTier2BPredictor | None = None,
) -> dict[str, Any]:
    """Run Tier 1 ONNX + Grid Analysis + Tier 1 Presentation + Tier 2A Strokes on one page."""
    h, w = rgb.shape[:2]
    if min(h, w) < 220:
        return {
            "abstained": True,
            "abstain_reason": "image_too_small",
            "grid_pitch_px": None,
            "presentation_score": 0,
            "stroke_quality_score": None,
            "line_straightness": 0.0,
            "size_consistency": 0.0,
            "correction_ratio": 0.0,
            "glyph_count": 0,
            "error_codes": ["IMAGE_TOO_SMALL"],
            "findings": [{"code": "IMAGE_TOO_SMALL", "message": "Ảnh trang vở có độ phân giải quá thấp, ba mẹ chụp rõ hơn nhé."}],
            "tier1": None,
            "grid": None,
            "tier2a": None,
        }

    t1 = infer_page_v2(predictor, rgb, batch=batch, override_stride=512, need_raw_masks=False)
    analysis_rgb = t1.get("deskewed_rgb", rgb)
    analysis_masks = t1.get("deskewed_masks", t1["masks"])
    ah, aw = analysis_rgb.shape[:2]
    hw_mask = analysis_masks["handwriting"]

    grid_geom = analyze_notebook_grid(analysis_rgb, handwriting_mask=hw_mask)
    grid_dict = grid_geom.to_dict()
    grid_dict["major_baselines_y"] = grid_geom.major_baselines_y

    # Build writing ROI from detected red left margin (only when genuinely detected)
    roi = None
    if grid_geom.left_margin_x is not None and grid_geom.left_margin_x < aw * 0.40:
        margin_tol = int(round(0.5 * grid_geom.grid_pitch_px)) if grid_geom.grid_pitch_px else 6
        roi = [max(0, int(round(grid_geom.left_margin_x)) - margin_tol), 0, aw, ah]

    pres = compute_presentation_metrics_on_grid(
        analysis_masks,
        grid_info=grid_dict,
        roi=roi,
        writer_dirt_enabled=t1["writer_dirt_enabled"],
        rgb=analysis_rgb,
    )

    t2a = evaluate_strokes_2a(
        hw_mask,
        grid_pitch_px=grid_geom.grid_pitch_px,
        grade_level=grade_level,
        expected_text=expected_text,
        major_baselines_y=grid_geom.major_baselines_y,
    )

    t2b: dict[str, Any] = {"enabled": False, "stroke_quality_score_2b": None, "defect_rates": {}, "confidence": 0.0}
    fused_stroke_score = t2a["stroke_quality_score"]
    extracted_glyphs = t2a.pop("_extracted_glyphs", None)
    if tier2b_predictor is not None and not t2a["abstained"] and grid_geom.grid_pitch_px is not None:
        if extracted_glyphs is not None:
            glyphs_2b = extracted_glyphs
        else:
            rows_2b, _ = extract_glyphs_by_row(hw_mask, grid_pitch_px=grid_geom.grid_pitch_px, expected_text=expected_text)
            glyphs_2b = [g for r in rows_2b for g in r]
        t2b = evaluate_strokes_2b_onnx(
            tier2b_predictor,
            hw_mask,
            glyphs_2b,
            grid_geom.grid_pitch_px,
            major_baselines_y=grid_geom.major_baselines_y,
        )
        if t2b["enabled"] and t2b["stroke_quality_score_2b"] is not None and fused_stroke_score is not None:
            w2b = 0.55 if t2b["confidence"] >= 0.70 else 0.35
            fused_stroke_score = int(round((1.0 - w2b) * fused_stroke_score + w2b * t2b["stroke_quality_score_2b"]))

    error_codes = list(dict.fromkeys(pres["error_codes"] + t2a["error_codes"]))
    findings = list(pres["findings"]) + list(t2a["findings"])

    # Propagate high-confidence Tier 2B CNN defects into error_codes & findings
    if t2b["enabled"] and t2b["confidence"] >= 0.65:
        t2b_defs = t2b.get("defect_rates") or {}
        cnn_drift = float(t2b_defs.get("BASELINE_DRIFT", 0.0))
        if cnn_drift >= 0.35 and "BASELINE_DRIFT" not in error_codes:
            error_codes.append("BASELINE_DRIFT")
            findings.append({
                "code": "BASELINE_DRIFT",
                "message": "Nhiều chữ đang viết lệch khỏi đường kẻ ngang đậm (ĐKN 1), bé đặt chân chữ ngồi đúng trên đường kẻ đậm nhé.",
                "cnn_rate": cnn_drift,
            })
        cnn_height = float(t2b_defs.get("WRONG_HEIGHT_GRID", 0.0))
        cnn_shape = float(t2b_defs.get("BAD_SHAPE_OR_LOOP", 0.0))
        if t2b["confidence"] >= 0.72 and cnn_height >= 0.55 and cnn_shape < 0.30 and "WRONG_HEIGHT_GRID" not in error_codes:
            error_codes.append("WRONG_HEIGHT_GRID")
            findings.append({
                "code": "WRONG_HEIGHT_GRID",
                "message": "Độ cao một số chữ chưa chạm đủ số ô ly chuẩn, bé viết cao đủ dòng kẻ ô ly nhé.",
                "cnn_rate": cnn_height,
            })

    def _apply_plan_a_uplift(raw_score: int, cap: int = 100) -> int:
        # Plan A: +15% real-world primary-school uplift ONLY when raw score > 40; <= 40 stays low.
        if raw_score > 40:
            return min(cap, int(round(raw_score * 1.15)))
        return int(raw_score)

    pres_score = int(pres["presentation_score"])
    if "BASELINE_DRIFT" in error_codes and pres_score >= 86:
        pres_score = max(78, pres_score - 12)
    pres_cap = 92 if "BASELINE_DRIFT" in error_codes else 100
    pres_score = _apply_plan_a_uplift(pres_score, cap=pres_cap)

    major_errors = {"BASELINE_DRIFT", "WRONG_HEIGHT_GRID", "IRREGULAR_STROKES", "HEAVY_CORRECTION"}
    has_major_error = bool(major_errors & set(error_codes))
    if fused_stroke_score is not None:
        if not has_major_error:
            if fused_stroke_score >= 80:
                fused_stroke_score = 100
            else:
                fused_stroke_score = _apply_plan_a_uplift(fused_stroke_score, cap=100)
        else:
            fused_stroke_score = _apply_plan_a_uplift(fused_stroke_score, cap=92)

    abstained = bool(
        "NO_HANDWRITING_DETECTED" in error_codes
        or (t2a["abstained"] and pres_score == 0)
    )

    return {
        "abstained": abstained,
        "abstain_reason": t2a["abstain_reason"] if t2a["abstained"] else None,
        "grid_pitch_px": grid_geom.grid_pitch_px,
        "presentation_score": pres_score,
        "stroke_quality_score": fused_stroke_score,
        "line_straightness": pres["line_straightness"],
        "size_consistency": pres["size_consistency"],
        "correction_ratio": pres["correction_ratio"],
        "glyph_count": t2a["glyph_count"],
        "error_codes": error_codes,
        "findings": findings,
        "tier1": {
            "model_version": t1["model_version"],
            "normalization": t1["normalization"],
            "thresholds": t1["thresholds"],
            "writer_dirt_enabled": t1["writer_dirt_enabled"],
        },
        "grid": grid_geom.to_dict(),
        "tier2a": {
            "abstained": t2a["abstained"],
            "abstain_reason": t2a["abstain_reason"],
            "glyph_count": t2a["glyph_count"],
            "error_codes": t2a["error_codes"],
            "stroke_quality_score_2a": t2a["stroke_quality_score"],
        },
        "tier2b": t2b,
    }


def grade_homework_pages(
    pages: Sequence[str | Path | np.ndarray],
    *,
    grade_level: str = "LOP_1",
    subject: str = "TIENG_VIET",
    expected_text: str | None = None,
    model_dir: str | Path = "models/onnx",
    predictor: OnnxPresentationPredictor | None = None,
    tier2b_predictor: OnnxTier2BPredictor | None = None,
    enable_tier2b: bool = True,
    enable_groq_content: bool = False,
    content_mode: str = "AUTO",
    essay_prompt: str | None = None,
    threads: int | None = None,
    batch: int = 2,
) -> dict[str, Any]:
    """Grade 1..N notebook pages and return ROADMAP Section 6 Contract JSON."""
    if not pages:
        raise ValueError("Cần ít nhất 1 ảnh trang vở để chấm bài.")
    pred = predictor or load_onnx_predictor(model_dir, threads=threads)
    if not enable_tier2b:
        t2b_pred = None
    else:
        t2b_pred = tier2b_predictor if tier2b_predictor is not None else load_tier2b_predictor(model_dir, threads=threads or 4)

    loaded_rgbs: list[np.ndarray] = [_load_rgb(src) for src in pages]

    # Determine Groq Vision content mode early so it can run IN PARALLEL with CPU ONNX inference!
    mode_req = str(content_mode or "NONE").upper()
    effective_mode = "NONE"
    if enable_groq_content and mode_req != "NONE":
        if mode_req == "AUTO":
            gl_up = str(grade_level).upper()
            if gl_up in ("LOP_3", "LOP_4", "LOP_5"):
                effective_mode = "ESSAY"
            elif gl_up in ("LOP_1", "LOP_2") and (essay_prompt or expected_text):
                effective_mode = "DICTATION"
        elif mode_req in ("ESSAY", "DICTATION"):
            effective_mode = mode_req

    groq_executor = None
    groq_future = None
    if effective_mode in ("ESSAY", "DICTATION"):
        prompt_for_groq = essay_prompt if (essay_prompt and essay_prompt.strip()) else expected_text
        groq_executor = ThreadPoolExecutor(max_workers=1)
        groq_future = groq_executor.submit(
            grade_content_with_groq,
            loaded_rgbs,
            grade_level=str(grade_level),
            mode=effective_mode,
            essay_prompt=prompt_for_groq,
        )

    per_page = []
    try:
        for rgb in loaded_rgbs:
            per_page.append(
                grade_single_page(
                    rgb,
                    pred,
                    grade_level=grade_level,
                    expected_text=expected_text,
                    batch=batch,
                    tier2b_predictor=t2b_pred,
                )
            )
    finally:
        if groq_future is not None:
            content_res = groq_future.result()
        else:
            content_res = {"enabled": False, "mode": effective_mode}
        if groq_executor is not None:
            groq_executor.shutdown(wait=False)

    valid_pres = [p for p in per_page if not p["abstained"]]
    pitches = [p["grid_pitch_px"] for p in per_page if p["grid_pitch_px"] is not None]
    avg_pitch = float(np.median(pitches)) if pitches else None

    if not valid_pres:
        contract = build_grade_contract(
            pages_analyzed=len(per_page),
            grid_pitch_px=avg_pitch,
            presentation_score=0,
            stroke_quality_score=None,
            line_straightness=0.0,
            size_consistency=0.0,
            correction_ratio=0.0,
            error_codes=list(dict.fromkeys(c for p in per_page for c in p["error_codes"])),
            suggested_comment_vi="Chưa thể đánh giá tự động do ảnh mờ, độ phân giải quá thấp hoặc không thấy rõ nét chữ. Cô giáo vui lòng xem trực tiếp bài làm.",
            model_version=pred.manifest.get("model_version", "ai-kid-2-grid-v2"),
        )
        contract["needs_attention"] = True
        contract["page_details"] = per_page
        return contract

    weights = [max(1, p["glyph_count"]) for p in valid_pres]
    w_sum = float(sum(weights))

    pres_score = int(round(sum(p["presentation_score"] * w for p, w in zip(valid_pres, weights)) / w_sum))
    straight = float(sum(p["line_straightness"] * w for p, w in zip(valid_pres, weights)) / w_sum)
    size_cons = float(sum(p["size_consistency"] * w for p, w in zip(valid_pres, weights)) / w_sum)
    corr_ratio = float(sum(p["correction_ratio"] * w for p, w in zip(valid_pres, weights)) / w_sum)

    valid_strokes = [p for p in valid_pres if p["stroke_quality_score"] is not None]
    if valid_strokes:
        sw = [max(1, p["glyph_count"]) for p in valid_strokes]
        stroke_score = int(round(sum(p["stroke_quality_score"] * w for p, w in zip(valid_strokes, sw)) / float(sum(sw))))
    else:
        stroke_score = None

    all_codes = list(dict.fromkeys(c for p in per_page for c in p["error_codes"]))
    # Synthesize concise, transparent Vietnamese comment from real measured findings
    unique_msgs = list(dict.fromkeys(f["message"] for p in per_page for f in p["findings"]))
    if not unique_msgs:
        comment_vi = "Trình bày sạch sẽ, chữ viết ngay ngắn và đều nét theo dòng kẻ ô ly. Khen con!"
    else:
        prefix = "Trình bày gọn gàng, sạch sẽ. " if pres_score >= 82 and not any(c in all_codes for c in ("MARGIN_OVERFLOW", "HEAVY_CORRECTION")) else ""
        comment_vi = prefix + " ".join(unique_msgs[:3])

    if stroke_score is not None and stroke_score <= 50:
        pres_weight = 0.25
    else:
        pres_weight = 0.6 if grade_level == "MAU_GIAO" else 0.5
    contract = build_grade_contract(
        pages_analyzed=len(per_page),
        grid_pitch_px=avg_pitch,
        presentation_score=pres_score,
        stroke_quality_score=stroke_score,
        line_straightness=straight,
        size_consistency=size_cons,
        correction_ratio=corr_ratio,
        error_codes=all_codes,
        suggested_comment_vi=comment_vi,
        model_version=pred.manifest.get("model_version", "ai-kid-2-grid-v2"),
        presentation_weight=pres_weight,
    )
    if stroke_score is None:
        contract["needs_attention"] = True

    # Merge parallel Tier-3 Groq Vision content/essay/dictation grading (Grades 1-5)
    if effective_mode in ("ESSAY", "DICTATION"):
        if content_res.get("enabled") and content_res.get("content_score") is not None:
            c_score = float(content_res["content_score"])
            s_val = float(stroke_score if stroke_score is not None else pres_score)
            p_val = float(pres_score)
            if effective_mode == "ESSAY":
                # Grades 3-5 short essay: 70% Content + 15% Presentation + 15% Handwriting
                comb_100 = 0.70 * c_score + 0.15 * p_val + 0.15 * s_val
            else:
                # Grades 1-2 dictation: 50% Content/Spelling + 25% Presentation + 25% Handwriting
                comb_100 = 0.50 * c_score + 0.25 * p_val + 0.25 * s_val
            final_10 = round(round((comb_100 / 10.0) * 4.0) / 4.0, 2)
            contract["suggested_score"] = max(0.0, min(10.0, final_10))
            contract["suggested_rating"] = rating_from_score(contract["suggested_score"])
            groq_msg = (content_res.get("content_comment_vi") or "").strip()
            if groq_msg:
                if unique_msgs:
                    contract["suggested_comment_vi"] = f"{groq_msg} Về chữ viết & trình bày: {unique_msgs[0]}"
                else:
                    contract["suggested_comment_vi"] = f"{groq_msg} Trình bày sạch đẹp, chữ viết đều nét."

    contract["content_grading"] = content_res
    contract["page_details"] = per_page
    return contract
