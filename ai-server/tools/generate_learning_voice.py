"""Generate complete public teaching phrases with a real Vietnamese female TTS.

Synthetic voice is explicitly labelled. Existing human CC0 files are not replaced.
Never accepts a truncated provider stream as a complete recording.
"""
import argparse
import asyncio
import hashlib
import io
import json
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "frontend/public/learning-voice"
VOICE = "vi-VN-HoaiMyNeural"
PRIORITY = ["mèo", "bò", "chim", "chó", "cá", "quả táo", "bông hoa", "Con mèo đang nằm ngủ"]


def number_text(number):
    names = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"]
    if number < 10:
        return names[number]
    if number == 100:
        return "một trăm"
    tens, units = divmod(number, 10)
    base = "mười" if tens == 1 else names[tens] + " mươi"
    return base if units == 0 else base + " " + ("lăm" if units == 5 else "mốt" if units == 1 and tens > 1 else "tư" if units == 4 and tens > 1 else names[units])


def normalized(text):
    return re.sub(r"[^\w]", "", unicodedata.normalize("NFC", text).casefold())


def pad_complete_audio(raw):
    import av
    import numpy as np

    parts = []
    with av.open(io.BytesIO(raw)) as source:
        resampler = av.AudioResampler(format="fltp", layout="mono", rate=24000)
        for frame in source.decode(audio=0):
            parts.extend(output.to_ndarray().reshape(-1) for output in resampler.resample(frame))
        parts.extend(output.to_ndarray().reshape(-1) for output in resampler.resample(None))
    speech = np.concatenate(parts)
    if not np.isfinite(speech).all() or np.max(np.abs(speech)) < 0.0001 or not 0.15 <= len(speech) / 24000 <= 120:
        raise ValueError("Invalid or empty complete recording")
    # Add breathing room. Preserve every decoded source sample, including the ending.
    samples = np.concatenate([np.zeros(6000, dtype="float32"), speech, np.zeros(10800, dtype="float32")])
    destination = io.BytesIO()
    with av.open(destination, "w", format="mp3") as target:
        stream = target.add_stream("libmp3lame", rate=24000)
        stream.layout = "mono"; stream.bit_rate = 96000
        frame = av.AudioFrame.from_ndarray(samples[None, :], format="fltp", layout="mono")
        frame.sample_rate = 24000
        for packet in stream.encode(frame):
            target.mux(packet)
        for packet in stream.encode(None):
            target.mux(packet)
    return destination.getvalue(), len(samples) / 24000, len(speech) / 24000


async def generate(text, entries):
    import edge_tts

    last_error = None
    for attempt in range(2):
        try:
            raw = bytearray(); boundaries = []
            async with asyncio.timeout(25):
                async for chunk in edge_tts.Communicate(text, VOICE, pitch="+4Hz", rate="+0%", boundary="WordBoundary").stream():
                    if chunk["type"] == "audio": raw.extend(chunk["data"])
                    elif chunk["type"] == "WordBoundary": boundaries.append(chunk["text"])
            # edge-tts rejects streams without the provider's turn.end event.
            if not raw or normalized("".join(boundaries)) != normalized(text):
                raise ValueError("Provider word boundaries do not cover the entire requested text")
            encoded, duration, source_duration = pad_complete_audio(bytes(raw))
            filename = "vi-" + hashlib.sha256(text.encode("utf8")).hexdigest()[:16] + ".mp3"
            OUTPUT.mkdir(parents=True, exist_ok=True)
            path = OUTPUT / filename
            if path.exists() and text not in entries:
                raise ValueError("Refusing to replace an unregistered asset")
            path.write_bytes(encoded)
            entries[text] = {"text": text, "src": "/learning-voice/" + filename, "durationSeconds": round(duration, 6),
                "sourceDurationSeconds": round(source_duration, 6), "sha256": hashlib.sha256(encoded).hexdigest(), "complete": True,
                "voice": VOICE, "gender": "Female", "locale": "vi-VN", "provider": "Microsoft Edge online TTS via edge-tts 7.4.2",
                "synthesized": True, "pitch": "+4Hz", "rate": "+0%", "leadingSilenceSeconds": 0.25, "trailingSilenceSeconds": 0.45,
                "providerWords": boundaries, "providerStreamCompleted": True, "modifications": "Decoded all source frames; appended silence only; no trimming"}
            return True
        except Exception as error:
            last_error = type(error).__name__ + ": " + str(error)
            if attempt == 0: await asyncio.sleep(1)
    print("generation_failed", text, last_error, flush=True)
    return False


def save(entries, required):
    OUTPUT.mkdir(parents=True, exist_ok=True)
    manifest = {"version": 1, "entries": list(entries.values()), "requiredTexts": required, "missingTexts": [text for text in required if text not in entries]}
    (OUTPUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
    (OUTPUT / "SOURCES.md").write_text("# Giọng đọc mẫu NetXinh\n\nCác file này là **TTS tổng hợp thực**, không phải bản thu người thật hoặc CC0.\n"
        "Provider: Microsoft Edge online TTS qua edge-tts; giọng nữ vi-VN-HoaiMyNeural, pitch +4Hz, tốc độ nguồn +0%.\n"
        "Nguồn thư viện và cách dùng: https://github.com/rany2/edge-tts . Không tự gán giấy phép CC0 cho đầu ra provider.\n"
        "Chỉ gửi câu học liệu công khai; không gửi âm thanh, token hoặc hồ sơ trẻ. Playback mặc định 0,88x giữ cao độ.\n"
        "Chỉ lưu khi stream kết thúc đầy đủ, metadata từ bao phủ toàn bộ câu, và mọi frame được giải mã; thêm 0,25s đầu/0,45s cuối, không cắt nguồn.\n"
        "Manifest ghi đúng văn bản, giọng, thời lượng/hash, từ provider và phần còn thiếu. Đây chưa phải bộ phát âm được chuyên gia thẩm định.\n", encoding="utf8")


async def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--all", action="store_true")
    parser.add_argument("--numbers", action="store_true")
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--concurrency", type=int, choices=[1, 2], default=1)
    parser.add_argument("--verify-only", action="store_true")
    args = parser.parse_args()
    path = OUTPUT / "manifest.json"
    entries = {entry["text"]: entry for entry in json.loads(path.read_text(encoding="utf8"))["entries"]} if path.exists() else {}
    for entry in entries.values():
        if hashlib.sha256((ROOT / "frontend/public" / entry["src"].lstrip("/")).read_bytes()).hexdigest() != entry["sha256"]:
            raise ValueError("Existing asset hash changed; refusing overwrite")
        if not entry.get("providerStreamCompleted"):
            entry["complete"] = False
    required = list(PRIORITY)
    if args.all:
        for lesson in json.loads((ROOT / "backend/src/main/resources/reading/catalog.json").read_text(encoding="utf8")):
            for item in lesson["items"]:
                for text in [item["sampleText"], item.get("exampleText")]:
                    if text and text not in required: required.append(text)
    if args.all or args.numbers:
        required.extend(text for number in range(101) if (text := number_text(number)) not in required)
    if args.verify_only:
        for entry in entries.values():
            if not entry.get("providerStreamCompleted"):
                raise ValueError("Asset has not been verified as a complete provider stream: " + entry["text"])
        print("verified_complete_assets", len(entries), flush=True)
        return
    failures = 0; saved = 0
    pending = [text for text in required if text not in entries or not entries[text].get("providerStreamCompleted")]
    if args.limit: pending = pending[:args.limit]
    for offset in range(0, len(pending), args.concurrency):
        batch = pending[offset:offset + args.concurrency]
        results = await asyncio.gather(*(generate(text, entries) for text in batch))
        for text, result in zip(batch, results):
            if result:
                saved += 1; failures = 0
                print("saved", text, entries[text]["durationSeconds"], flush=True)
            else: failures += 1
        save(entries, required)
        if failures >= 2: break
        await asyncio.sleep(0.5)
    save(entries, required)
    print("complete_assets", len(entries), "missing", sum(text not in entries for text in required), flush=True)


if __name__ == "__main__":
    asyncio.run(main())
