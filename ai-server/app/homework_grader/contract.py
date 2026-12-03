"""Contract JSON builder matching ROADMAP.md Section 6 for future NétXinh Phase 3 integration.

Invariants:
- CAMERA submissions ALWAYS keep `direction_score = None` and `stroke_order_score = None`.
- Transparent weighted aggregation from real measured presentation & stroke scores.
- Rating strictly follows Thông tư 27: HOAN_THANH_TOT | HOAN_THANH | CAN_CO_GANG.
"""
from typing import Iterable, Optional

MODEL_VERSION = "ai-kid-2-grid-v1"
VALID_RATINGS = ("HOAN_THANH_TOT", "HOAN_THANH", "CAN_CO_GANG")


def _round_quarter(score_10: float) -> float:
    return round(max(0.0, min(10.0, float(score_10))) * 4.0) / 4.0


def rating_from_score(score_10: float) -> str:
    if score_10 >= 8.5:
        return "HOAN_THANH_TOT"
    if score_10 >= 6.0:
        return "HOAN_THANH"
    return "CAN_CO_GANG"


def build_grade_contract(
    *,
    pages_analyzed: int,
    grid_pitch_px: Optional[float],
    presentation_score: int,
    stroke_quality_score: Optional[int],
    line_straightness: float,
    size_consistency: float,
    correction_ratio: float,
    error_codes: Iterable[str],
    suggested_comment_vi: str,
    model_version: str = MODEL_VERSION,
    presentation_weight: float = 0.5,
) -> dict:
    """Build and validate a Contract JSON payload matching ROADMAP Section 6."""
    pres = int(max(0, min(100, round(presentation_score))))
    if stroke_quality_score is None:
        combined_100 = float(pres)
        stroke_out = None
    else:
        stroke_out = int(max(0, min(100, round(stroke_quality_score))))
        w = max(0.0, min(1.0, float(presentation_weight)))
        combined_100 = w * pres + (1.0 - w) * stroke_out

    suggested_score = _round_quarter(combined_100 / 10.0)
    suggested_rating = rating_from_score(suggested_score)
    codes = list(dict.fromkeys(str(c) for c in error_codes))
    needs_attention = suggested_rating == "CAN_CO_GANG" or len(codes) >= 3

    return {
        "model_version": model_version,
        "grading_mode": "AI_ASSISTED",
        "suggested_score": suggested_score,
        "suggested_rating": suggested_rating,
        "needs_attention": bool(needs_attention),
        "suggested_comment_vi": str(suggested_comment_vi).strip(),
        "metrics": {
            "pages_analyzed": int(pages_analyzed),
            "grid_pitch_px": round(float(grid_pitch_px), 2) if grid_pitch_px is not None else None,
            "presentation_score": pres,
            "stroke_quality_score": stroke_out,
            "direction_score": None,      # Invariant for CAMERA input
            "stroke_order_score": None,   # Invariant for CAMERA input
            "line_straightness": round(float(line_straightness), 4),
            "size_consistency": round(float(size_consistency), 4),
            "correction_ratio": round(float(correction_ratio), 4),
            "error_codes": codes,
        },
    }
