"""Groq Vision API grader for Vietnamese primary-school dictation & short essays (Grades 1-5).

Zero external SDK dependency (uses Python stdlib `urllib.request` + `cv2` JPEG encoding).
Reads `GROQ_API_KEY` automatically from environment or project `.env` file so the web
frontend never needs to store or pass API keys.
"""
from __future__ import annotations

import base64
import json
import os
from pathlib import Path
from typing import Any, Sequence
import urllib.error
import urllib.request

import cv2
import numpy as np

GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions"
DEFAULT_GROQ_VISION_MODEL = "qwen/qwen3.8-27b"
FALLBACK_GROQ_VISION_MODELS = (
    "qwen/qwen3.8-27b",
)


def _project_root() -> Path:
    return Path(__file__).resolve().parents[3]


def _read_env_file(env_path: Path) -> dict[str, str]:
    out: dict[str, str] = {}
    if not env_path.is_file():
        return out
    try:
        for raw in env_path.read_text(encoding="utf-8").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k = k.strip()
            v = v.strip().strip('"').strip("'")
            if k:
                out[k] = v
    except OSError:
        pass
    return out


def load_groq_api_key(explicit_key: str | None = None) -> str | None:
    """Resolve GROQ_API_KEY from explicit arg -> environment -> project `.env`."""
    if explicit_key and explicit_key.strip():
        return explicit_key.strip()
    env_val = os.environ.get("GROQ_API_KEY", "").strip()
    if env_val:
        return env_val
    file_vars = _read_env_file(_project_root() / ".env")
    val = file_vars.get("GROQ_API_KEY", "").strip()
    return val or None


def load_groq_vision_model(explicit_model: str | None = None) -> str:
    if explicit_model and explicit_model.strip():
        return explicit_model.strip()
    env_val = os.environ.get("GROQ_VISION_MODEL", "").strip()
    if env_val:
        return env_val
    file_vars = _read_env_file(_project_root() / ".env")
    return file_vars.get("GROQ_VISION_MODEL", "").strip() or DEFAULT_GROQ_VISION_MODEL


def _encode_rgb_to_data_url(rgb: np.ndarray, max_side: int = 1536, jpeg_quality: int = 86) -> str:
    h, w = rgb.shape[:2]
    work = rgb
    if max(h, w) > max_side:
        scale = max_side / float(max(h, w))
        work = cv2.resize(rgb, (max(1, int(round(w * scale))), max(1, int(round(h * scale)))), interpolation=cv2.INTER_AREA)
    bgr = cv2.cvtColor(work, cv2.COLOR_RGB2BGR)
    ok, buf = cv2.imencode(".jpg", bgr, [int(cv2.IMWRITE_JPEG_QUALITY), int(jpeg_quality)])
    if not ok:
        raise RuntimeError("Không mã hóa được ảnh JPEG gửi Groq Vision.")
    b64 = base64.b64encode(buf.tobytes()).decode("ascii")
    return f"data:image/jpeg;base64,{b64}"


def _build_prompts(grade_level: str, mode: str, essay_prompt: str | None) -> tuple[str, str]:
    grade_map = {
        "MAU_GIAO": "Mẫu giáo",
        "LOP_1": "Lớp 1",
        "LOP_2": "Lớp 2",
        "LOP_3": "Lớp 3",
        "LOP_4": "Lớp 4",
        "LOP_5": "Lớp 5",
    }
    grade_vi = grade_map.get(str(grade_level).upper(), str(grade_level))
    prompt_clean = (essay_prompt or "").strip()

    system_prompt = (
        "Bạn là giám khảo chấm bài Tiểu học Việt Nam khách quan, nhất quán theo Thông tư 27 "
        "(khuyến khích đúng lứa tuổi tiểu học nhưng PHẢI chấm theo đúng thang điểm định lượng cố định, không chấm theo cảm tính). "
        "QUY TẮC BẮT BUỘC:\n"
        "1. Đọc trung thực chữ viết tay tiếng Việt có dấu trong ảnh; KHÔNG bịa chữ không có trong ảnh.\n"
        "2. Không bắt lỗi oan những từ bị mờ do ảnh chụp; chỉ đưa vào `spelling_errors` những lỗi chính tả/dùng từ rõ ràng.\n"
        "3. Mỗi tiêu chí trong `rubric` CHỈ chọn đúng các mốc điểm cố định bội số của 5 (45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100) theo đúng bảng chuẩn dưới đây.\n"
        "4. KHÔNG nhận xét về nét chữ hay trình bày vở (phần đó đã có hệ thống ONNX riêng chấm); CHỈ nhận xét về NỘI DUNG, CHÍNH TẢ và DIỄN ĐẠT.\n"
        "5. LUÔN trả về DUY NHẤT một đối tượng JSON hợp lệ (không markdown, không thẻ <think>, không giải thích ngoài JSON)."
    )

    if mode == "DICTATION":
        ref_block = (
            f"Văn bản chính tả mẫu của giáo viên:\n\"\"\"\n{prompt_clean}\n\"\"\"\n"
            if prompt_clean
            else "Không có văn bản mẫu; hãy kiểm tra chính tả và dấu thanh tiếng Việt trực tiếp từ bài học sinh viết.\n"
        )
        user_prompt = (
            f"Học sinh: {grade_vi}. Chế độ: CHÍNH TẢ (Nghe - viết / Tập chép).\n"
            f"{ref_block}"
            "BẢNG CHẤM ĐỊNH LƯỢNG BẮT BUỘC (chỉ chọn mốc bội số của 5):\n"
            "- `dung_chu_de` (Đầy đủ nội dung so với bài mẫu): Đủ 100% câu/từ = 95-100; thiếu 1-2 từ = 85; thiếu 1 câu = 75; thiếu nhiều = 60.\n"
            "- `chinh_ta_ngu_phap` (Chính tả & dấu thanh): 0 lỗi = 95; 1 lỗi = 90; 2 lỗi = 85; 3 lỗi = 80; 4 lỗi = 75; 5-6 lỗi = 65; >=7 lỗi = 55.\n"
            "- `dien_dat_tu_ngu` (Dấu câu & viết hoa đầu câu/tên riêng): Đúng hết = 95; sai 1-2 chỗ = 85; sai 3-4 chỗ = 75; sai nhiều = 65.\n"
            "- `sang_tao_cam_xuc` (Mức độ hoàn thiện bài chép): Rất cẩn thận = 90; khá = 85; trung bình = 75.\n"
            "Trả về JSON đúng cấu trúc:\n"
            "{\n"
            '  "transcribed_text": "nội dung đọc được từ vở",\n'
            '  "rubric": {"dung_chu_de": 95, "chinh_ta_ngu_phap": 85, "dien_dat_tu_ngu": 85, "sang_tao_cam_xuc": 85},\n'
            '  "spelling_errors": [{"written": "từ viết sai", "correct": "từ đúng", "reason": "lý do ngắn"}],\n'
            '  "content_comment_vi": "Lời nhận xét ngắn 2 câu về chính tả & độ chính xác nội dung (không nhận xét nét chữ)."\n'
            "}"
        )
    else:
        topic_block = (
            f"Đề bài / Yêu cầu của giáo viên:\n\"\"\"\n{prompt_clean}\n\"\"\"\n"
            if prompt_clean
            else "Không có đề bài cụ thể; hãy đánh giá nội dung đoạn văn học sinh viết theo trình độ tiểu học.\n"
        )
        user_prompt = (
            f"Học sinh: {grade_vi}. Chế độ: TẬP LÀM VĂN (Viết đoạn văn ngắn).\n"
            f"{topic_block}"
            "BẢNG CHẤM ĐỊNH LƯỢNG BẮT BUỘC (chỉ chọn mốc bội số của 5 để chấm thống nhất):\n"
            "- `dung_chu_de` (Bám sát đề & đủ ý): Đúng đề, đủ >= 5 câu có mở-thân-kết = 95; đúng đề đủ ý (4-5 câu) = 85; hơi ngắn hoặc thiếu 1 ý = 75; sơ sài = 60; lạc đề = 45.\n"
            "- `chinh_ta_ngu_phap` (Chính tả & dấu câu): 0 lỗi = 95; 1 lỗi = 90; 2 lỗi = 85; 3 lỗi = 80; 4 lỗi = 75; 5-6 lỗi = 65; >=7 lỗi = 55.\n"
            "- `dien_dat_tu_ngu` (Mạch lạc & dùng từ): Câu trôi chảy, dùng từ tự nhiên = 90; khá rõ ý, lặp từ nhẹ = 85; vài câu lủng củng = 75; rời rạc = 60.\n"
            "- `sang_tao_cam_xuc` (Hình ảnh & cảm xúc tiểu học): Có chi tiết so sánh/cảm xúc chân thật rất hay = 90; có cảm xúc tự nhiên = 85; kể còn đơn giản = 75; khô khan = 65.\n"
            "Liệt kê tối đa 6 lỗi chính tả/dùng từ rõ ràng nhất vào `spelling_errors` (nếu không có thì để `[]`).\n"
            "Trả về JSON đúng cấu trúc:\n"
            "{\n"
            '  "transcribed_text": "nội dung đọc được từ vở",\n'
            '  "rubric": {"dung_chu_de": 95, "chinh_ta_ngu_phap": 85, "dien_dat_tu_ngu": 85, "sang_tao_cam_xuc": 85},\n'
            '  "spelling_errors": [{"written": "từ viết sai", "correct": "từ đúng", "reason": "lý do ngắn"}],\n'
            '  "content_comment_vi": "Lời phê ngắn 2 câu về nội dung, ý văn và chính tả (không nhận xét nét chữ/trình bày)."\n'
            "}"
        )
    return system_prompt, user_prompt


def _extract_json_object(raw_text: str) -> dict[str, Any]:
    text = (raw_text or "").strip()
    if "</think>" in text:
        text = text.split("</think>", 1)[1].strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if len(lines) >= 3:
            text = "\n".join(lines[1:-1]).strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end > start:
            return json.loads(text[start : end + 1])
        raise


def _clamp_score(val: Any, default: int = 80) -> int:
    try:
        return max(0, min(100, int(round(float(val)))))
    except (TypeError, ValueError):
        return default


def grade_content_with_groq(
    pages_rgb: Sequence[np.ndarray],
    *,
    grade_level: str = "LOP_3",
    mode: str = "ESSAY",
    essay_prompt: str | None = None,
    api_key: str | None = None,
    model: str | None = None,
    timeout_sec: float = 35.0,
) -> dict[str, Any]:
    """Read handwritten Vietnamese content and grade essay/dictation using Groq Vision API."""
    resolved_key = load_groq_api_key(api_key)
    mode_norm = str(mode or "ESSAY").upper()
    if not resolved_key:
        return {
            "enabled": False,
            "mode": mode_norm,
            "model": None,
            "content_score": None,
            "transcribed_text": "",
            "rubric": {},
            "spelling_errors": [],
            "content_comment_vi": "",
            "error": "Chưa cấu hình GROQ_API_KEY trong môi trường hoặc file .env.",
        }
    if not pages_rgb:
        return {
            "enabled": False,
            "mode": mode_norm,
            "model": None,
            "content_score": None,
            "transcribed_text": "",
            "rubric": {},
            "spelling_errors": [],
            "content_comment_vi": "",
            "error": "Không có ảnh trang vở để gửi Groq Vision.",
        }

    # Limit to first 3 pages for Vision API payload efficiency
    image_urls = [_encode_rgb_to_data_url(rgb) for rgb in pages_rgb[:3]]
    system_prompt, user_prompt = _build_prompts(grade_level, mode_norm, essay_prompt)

    user_content: list[dict[str, Any]] = [{"type": "text", "text": user_prompt}]
    for url in image_urls:
        user_content.append({"type": "image_url", "image_url": {"url": url}})

    primary_model = load_groq_vision_model(model)
    candidates = [primary_model] + [m for m in FALLBACK_GROQ_VISION_MODELS if m != primary_model]
    # Try strict json_object first, then auto-retry without strict response_format if Qwen emits <think> or json_validate_failed
    attempts = [(m, True) for m in candidates] + [(primary_model, False)]
    last_err = ""

    for cand_model, use_json_mode in attempts:
        payload: dict[str, Any] = {
            "model": cand_model,
            "temperature": 0.0,
            "top_p": 1.0,
            "seed": 42,
            "max_completion_tokens": 1200,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_content},
            ],
        }
        if use_json_mode:
            payload["response_format"] = {"type": "json_object"}
        req = urllib.request.Request(
            GROQ_API_URL,
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {resolved_key}",
                "Content-Type": "application/json",
                "User-Agent": "Ai_Kid_2-Grader/1.0",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout_sec) as resp:
                body = json.loads(resp.read().decode("utf-8"))
            raw_content = body["choices"][0]["message"]["content"]
            parsed = _extract_json_object(raw_content)

            rubric_raw = parsed.get("rubric") or {}
            rubric = {
                "dung_chu_de": _clamp_score(rubric_raw.get("dung_chu_de"), 85),
                "chinh_ta_ngu_phap": _clamp_score(rubric_raw.get("chinh_ta_ngu_phap"), 85),
                "dien_dat_tu_ngu": _clamp_score(rubric_raw.get("dien_dat_tu_ngu"), 85),
                "sang_tao_cam_xuc": _clamp_score(rubric_raw.get("sang_tao_cam_xuc"), 85),
            }
            raw_errs = parsed.get("spelling_errors") or []
            clean_errs = []
            if isinstance(raw_errs, list):
                for item in raw_errs[:8]:
                    if isinstance(item, dict):
                        w_txt = str(item.get("written", "")).strip()
                        c_txt = str(item.get("correct", "")).strip()
                        if w_txt and c_txt and w_txt.lower() != c_txt.lower():
                            clean_errs.append({
                                "written": w_txt,
                                "correct": c_txt,
                                "reason": str(item.get("reason", "")).strip(),
                            })

            # Compute content_score deterministically from the 4 objective rubric criteria
            if mode_norm == "DICTATION":
                content_score = _clamp_score(
                    0.50 * rubric["chinh_ta_ngu_phap"]
                    + 0.30 * rubric["dung_chu_de"]
                    + 0.15 * rubric["dien_dat_tu_ngu"]
                    + 0.05 * rubric["sang_tao_cam_xuc"],
                    85,
                )
            else:
                content_score = _clamp_score(
                    0.35 * rubric["dung_chu_de"]
                    + 0.30 * rubric["chinh_ta_ngu_phap"]
                    + 0.20 * rubric["dien_dat_tu_ngu"]
                    + 0.15 * rubric["sang_tao_cam_xuc"],
                    85,
                )

            return {
                "enabled": True,
                "mode": mode_norm,
                "model": cand_model,
                "content_score": content_score,
                "transcribed_text": str(parsed.get("transcribed_text", "")).strip(),
                "rubric": rubric,
                "spelling_errors": clean_errs,
                "content_comment_vi": str(parsed.get("content_comment_vi", "")).strip(),
                "error": None,
            }
        except urllib.error.HTTPError as e:
            try:
                err_body = e.read().decode("utf-8", errors="ignore")[:300]
            except Exception:
                err_body = str(e)
            last_err = f"HTTP {e.code} ({cand_model}): {err_body}"
            if e.code in (401, 403):
                break  # Auth failure won't succeed on fallback model
        except Exception as e:
            last_err = f"{type(e).__name__} ({cand_model}): {e}"

    return {
        "enabled": False,
        "mode": mode_norm,
        "model": primary_model,
        "content_score": None,
        "transcribed_text": "",
        "rubric": {},
        "spelling_errors": [],
        "content_comment_vi": "",
        "error": last_err or "Không gọi được Groq Vision API.",
    }
