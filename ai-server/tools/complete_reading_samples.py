"""Complete only missing public reading samples; never upload learner audio."""
import argparse
import asyncio
import hashlib
import html
import json
import sys
import unicodedata
import re
from pathlib import Path

from generate_learning_voice import generate

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / "frontend/public"
MANIFEST = PUBLIC / "learning-voice/manifest.json"
REVIEW = PUBLIC / "learning-voice/reading-review.json"

def key(text):
    return re.sub(r"[.,;:!?]+$", "", re.sub(r"\s+", " ", unicodedata.normalize("NFC", text).lower()).strip())

def read(path):
    return json.loads(path.read_text(encoding="utf8"))

def required_texts():
    result = {}
    for lesson in read(ROOT / "backend/src/main/resources/reading/catalog.json"):
        for item in lesson["items"]:
            for text in (item["sampleText"], item.get("exampleText")):
                if text:
                    result.setdefault(key(text), text)
    return result

def coverage():
    covered = set()
    for folder, filename, complete in (
        ("learning-voice", "manifest.json", True),
        ("phonics-audio", "segments-manifest.json", True),
        ("reading-samples", "manifest.json", False),
    ):
        for entry in read(PUBLIC / folder / filename)["entries"]:
            if complete and not entry.get("complete"):
                continue
            path = PUBLIC / entry["src"].lstrip("/")
            if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest() != entry["sha256"]:
                raise ValueError("Missing or changed public sample: " + entry["src"])
            covered.add(key(entry["text"]))
    return covered

def save_review(report):
    REVIEW.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
    rows = []
    for entry in report["newEntries"]:
        rows.append("<tr><td>" + html.escape(entry["text"]) + "</td><td><audio controls preload='none' src='"
                    + html.escape(entry["src"], quote=True) + "'></audio></td><td>"
                    + html.escape(entry["src"]) + "</td></tr>")
    page = ("<!doctype html><html lang='vi'><meta charset='utf-8'><title>Nghe duyệt mẫu luyện đọc</title>"
            "<style>body{font:18px sans-serif;max-width:1100px;margin:2rem auto;padding:1rem}"
            "td{padding:1rem;border-bottom:1px solid #ddd}audio{max-width:300px}</style>"
            "<h1>Giọng tổng hợp mới cho luyện đọc</h1><p>Nguồn: Microsoft Edge TTS, vi-VN-HoaiMyNeural."
            " Cần con người nghe duyệt; chưa xác nhận phát âm giáo dục.</p>"
            "<p>Chỉ phát một mẫu mỗi lần. Đối chiếu văn bản, dấu, tên chữ và đuôi câu.</p>"
            "<table><tr><th>Văn bản</th><th>Nghe</th><th>File mới</th></tr>" + "".join(rows) + "</table>"
            "<script>document.addEventListener('play',e=>{document.querySelectorAll('audio').forEach(a=>"
            "{if(a!==e.target)a.pause()})},true)</script></html>")
    (PUBLIC / "learning-voice/reading-review.html").write_text(page, encoding="utf8")

async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--verify-only", action="store_true")
    args = parser.parse_args()
    required = required_texts()
    covered = coverage()
    missing = [text for normalized, text in required.items() if normalized not in covered]
    print("required", len(required), "covered", len(required.keys() & covered), "missing", len(missing), flush=True)
    if args.verify_only:
        if missing:
            print("missingTexts", json.dumps(missing, ensure_ascii=False))
            return 1
        return 0
    manifest = read(MANIFEST)
    entries = {entry["text"]: entry for entry in manifest["entries"]}
    report = read(REVIEW) if REVIEW.is_file() else {
        "provider": "Microsoft Edge online TTS via existing edge-tts",
        "synthesized": True, "humanReview": "PENDING",
        "baselineMissingTexts": missing, "newEntries": [], "failedTexts": [],
    }
    requested = missing[:args.limit] if args.limit else missing
    failures = []
    consecutive_failures = 0
    for text in requested:
        provider_text = text
        success = await generate(provider_text, entries)
        # A final sentence stop preserves all words/diacritics and helps short TTS requests.
        # Keep the exact provider text in metadata; never substitute another word.
        if not success and not re.search(r"[.!?]$", text):
            provider_text = text + "."
            success = await generate(provider_text, entries)
        if success:
            consecutive_failures = 0
            entry = entries[provider_text]
            entry["requestedText"] = text
            entry["providerText"] = provider_text
            manifest["entries"] = list(entries.values())
            complete_keys = {key(e["text"]) for e in entries.values() if e.get("complete")}
            manifest["missingTexts"] = [t for t in manifest.get("requiredTexts", []) if key(t) not in complete_keys]
            MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
            report["newEntries"] = [e for e in report["newEntries"] if key(e["text"]) != key(text)] + [entry]
            print("saved", text, entry["src"], flush=True)
        else:
            failures.append(text)
            consecutive_failures += 1
        report["failedTexts"] = failures
        report["remainingTexts"] = [t for k, t in required.items() if k not in coverage()]
        save_review(report)
        if consecutive_failures >= 5:
            print("Stopped after five consecutive provider failures; resume later.", flush=True)
            break
        await asyncio.sleep(0.5)
    report["remainingTexts"] = [t for k, t in required.items() if k not in coverage()]
    save_review(report)
    print("newEntries", len(report["newEntries"]), "remaining", len(report["remainingTexts"]), flush=True)
    return 1 if report["remainingTexts"] else 0

if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
