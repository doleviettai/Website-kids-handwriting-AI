"""Fetch exact Vietnamese words recorded on Lingua Libre, never synthesize speech.

Run with ai-server's existing venv. Only CC0 recordings with an exact source title
are accepted; unavailable texts remain explicit in the manifest.
"""

import argparse
import hashlib
import html
import io
import json
import re
import time
import unicodedata
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit, quote
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "frontend/public/reading-samples"
CATALOG = ROOT / "backend/src/main/resources/reading/catalog.json"
PREFIX = "LL-Q9199 (vie)-Jessica Nguyen (Pamputt)-"
API = "https://commons.wikimedia.org/w/api.php"


def normalize(text):
    return unicodedata.normalize("NFC", text).casefold().strip().rstrip(".,;:!?")


def get(url):
    for attempt in range(3):
        try:
            request = Request(url, headers={"User-Agent": "NetXinhEducationalSite/1.0 (local educational audio integration)"})
            with urlopen(request, timeout=15) as response:
                data = response.read(2_000_001)
            if len(data) > 2_000_000:
                raise ValueError("Source exceeds 2 MB limit")
            return data
        except HTTPError as error:
            if error.code not in (502, 503, 504) or attempt == 2:
                raise
            time.sleep(min(5, 1 + attempt * 2))


def plain(value):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]*>", "", value or ""))).strip()


def encode_mp3(data):
    import av
    import numpy as np

    converted, count = [], 0
    with av.open(io.BytesIO(data)) as source:
        if len(source.streams.audio) != 1 or source.streams.video:
            raise ValueError("Expected one audio stream")
        resampler = av.AudioResampler(format="fltp", layout="mono", rate=24000)
        for frame in source.decode(audio=0):
            for output in resampler.resample(frame):
                chunk = output.to_ndarray().reshape(-1)
                count += len(chunk)
                if count > 30 * 24000:
                    raise ValueError("Recording exceeds 30 seconds")
                converted.append(chunk)
        converted.extend(output.to_ndarray().reshape(-1) for output in resampler.resample(None))
    samples = np.concatenate(converted)
    if not 0.15 <= len(samples) / 24000 <= 30 or not np.isfinite(samples).all() or np.max(np.abs(samples)) < 0.0001:
        raise ValueError("Empty, silent or invalid source audio")
    target = io.BytesIO()
    with av.open(target, "w", format="mp3") as destination:
        stream = destination.add_stream("libmp3lame", rate=24000)
        stream.layout = "mono"
        stream.bit_rate = 64000
        frame = av.AudioFrame.from_ndarray(samples[None, :].astype("float32"), format="fltp", layout="mono")
        frame.sample_rate = 24000
        for packet in stream.encode(frame):
            destination.mux(packet)
        for packet in stream.encode(None):
            destination.mux(packet)
    return target.getvalue(), len(samples) / 24000


def write_manifest(entries, required, missing):
    OUTPUT.mkdir(parents=True, exist_ok=True)
    value = {"version": 1, "entries": sorted(entries.values(), key=lambda entry: entry["text"]),
             "requiredTexts": required, "missingTexts": sorted(set(required) - set(entries)), "sourceLookupUnavailable": missing}
    (OUTPUT / "manifest.json").write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
    rows = ["# Bản đọc mẫu tiếng Việt", "", "Bản thu giọng người thật từ Lingua Libre/Wikimedia Commons. Không phải transcript hay âm thanh AI giả.",
            "Chỉ dùng nguồn CC0 và tên từ khớp chính xác; không thay âm khác dấu hoặc từ ví dụ cho tên chữ.",
            "File được chuyển mono 24 kHz MP3 64 kbps; không ghép âm tiết hoặc thay nội dung lời nói.",
            "Đây là học liệu tham khảo với giọng vùng miền của người thu, chưa phải bộ phát âm giáo dục được thẩm định.", "",
            f"Đã có {len(entries)}/{len(required)} văn bản trong danh mục yêu cầu. Phần chưa có vẫn dùng TTS giọng vi-VN nếu thiết bị hỗ trợ, nếu không thì báo rõ.", "",
            "| Văn bản | Tác giả / người thu | Nguồn | Giấy phép |", "| --- | --- | --- | --- |"]
    for entry in sorted(entries.values(), key=lambda entry: entry["text"]):
        rows.append(f"| {entry['text']} | {entry['author']} | [Bản gốc]({entry['source']}) | [CC0 1.0]({entry['licenseUrl']}) |")
    rows += ["", "`manifest.json` ghi thời lượng và SHA-256 của từng MP3, hash nguồn và các văn bản còn thiếu.",
             "Tải/kiểm tra lại bằng `ai-server/tools/fetch_reading_samples.py` với venv AI hiện có; script không thay model hay dữ liệu tiến độ."]
    (OUTPUT / "SOURCES.md").write_text("\n".join(rows) + "\n", encoding="utf8")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=0, help="Limit downloads in this run, 0 means all exact matches")
    parser.add_argument("--verify-only", action="store_true", help="Check local hashes and decode files without network access")
    arguments = parser.parse_args()
    items = [item for lesson in json.loads(CATALOG.read_text(encoding="utf8")) for item in lesson["items"]]
    required = sorted({normalize(text) for item in items for text in [item["sampleText"], item.get("exampleText")] if text})
    existing = OUTPUT / "manifest.json"
    entries = {normalize(entry["text"]): entry for entry in json.loads(existing.read_text(encoding="utf8"))["entries"]} if existing.is_file() else {}
    for entry in entries.values():
        target = OUTPUT / Path(entry["src"]).name
        if not target.is_file() or hashlib.sha256(target.read_bytes()).hexdigest() != entry["sha256"]:
            raise ValueError("Existing sample does not match recorded hash; refusing to overwrite")
        entry["author"] = plain(entry["author"])
    if arguments.verify_only:
        import av
        import numpy as np

        for entry in entries.values():
            with av.open(str(OUTPUT / Path(entry["src"]).name)) as recording:
                frames = [frame.to_ndarray() for frame in recording.decode(audio=0)]
                if not frames or not all(np.isfinite(frame).all() for frame in frames):
                    raise ValueError("Invalid local recording: " + entry["text"])
            if entry["license"] != "CC0 1.0" or normalize(entry["text"]) not in required:
                raise ValueError("Invalid source metadata")
        print("verified_local_recordings", len(entries), "required_texts", len(required), flush=True)
        return
    candidates, lookup_errors = {}, []
    write_manifest(entries, required, lookup_errors)
    pending = [text for text in required if text not in entries]
    for offset in range(0, len(pending), 25):
        batch = pending[offset:offset + 25]
        titles = ["File:" + PREFIX + text + ".wav" for text in batch]
        url = API + "?" + urlencode({"action": "query", "format": "json", "titles": "|".join(titles), "prop": "imageinfo", "iiprop": "url|size|extmetadata"})
        try:
            body = json.loads(get(url))
            for page in body.get("query", {}).get("pages", {}).values():
                info = page.get("imageinfo", [{}])[0]
                metadata = info.get("extmetadata", {})
                license_name = metadata.get("LicenseShortName", {}).get("value", "")
                suffix = page.get("title", "").removeprefix("File:" + PREFIX).removesuffix(".wav")
                text = normalize(suffix)
                if text in batch and license_name == "CC0" and info.get("size", 9_000_000) <= 2_000_000:
                    candidates[text] = info
        except Exception as error:
            lookup_errors.append(type(error).__name__)
            print("lookup_error", offset, type(error).__name__, flush=True)
    print("exact_CC0_matches", len(candidates), "existing", len(entries), "required", len(required), flush=True)
    order = sorted(candidates, key=lambda text: (0 if text == "mèo" else 1 if text in {i["sampleText"] for i in items if i["lessonId"] == "animals"} else 2, text))
    downloaded = 0
    for text in order:
        if arguments.limit and downloaded >= arguments.limit:
            break
        info = candidates[text]
        try:
            url = info["url"].split("?", 1)[0]
            if urlsplit(url).hostname != "upload.wikimedia.org":
                raise ValueError("Unexpected download domain")
            source = get(url)
            encoded, duration = encode_mp3(source)
            filename = "vi-" + hashlib.sha256(text.encode("utf8")).hexdigest()[:16] + ".mp3"
            OUTPUT.mkdir(parents=True, exist_ok=True)
            target = OUTPUT / filename
            if target.exists():
                raise ValueError("Refusing to overwrite an unregistered sample")
            target.write_bytes(encoded)
            entries[text] = {"text": text, "src": "/reading-samples/" + filename, "durationSeconds": round(duration, 6),
                "sha256": hashlib.sha256(encoded).hexdigest(), "sourceSha256": hashlib.sha256(source).hexdigest(),
                "source": info.get("descriptionurl", "https://commons.wikimedia.org/wiki/File:" + quote(PREFIX + text + ".wav")),
                "download": url, "author": plain(info["extmetadata"].get("Artist", {}).get("value")),
                "license": "CC0 1.0", "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/",
                "modifications": "Downmix/resample to mono24kHz MP3 64kbps; no speech synthesis or syllable splicing"}
            downloaded += 1
            write_manifest(entries, required, lookup_errors)
            print("saved", text, filename, round(duration, 3), flush=True)
            time.sleep(2)
        except Exception as error:
            print("sample_error", text, type(error).__name__, str(error), flush=True)
            if isinstance(error, HTTPError) and error.code == 429:
                lookup_errors.append("DOWNLOAD_RATE_LIMIT_429")
                print("Rate limited: stopping downloads; rerun later to resume verified entries.", flush=True)
                break
    write_manifest(entries, required, lookup_errors)
    print("coverage", len(entries), "/", len(required), flush=True)


if __name__ == "__main__":
    main()
