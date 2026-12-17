"""Generate/resume the curated Vietnamese pronunciation sequences in NetXinh."""
import argparse
import asyncio
import hashlib
import html
import json
import os
import sys
import unicodedata
from pathlib import Path

from generate_learning_voice import normalized
from phonics_audio import SAMPLE_RATE, compose, decode, encode, encode_wave, metrics, prepare

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "frontend/public/phonics-audio"
VOICE = os.getenv("NETXINH_TTS_VOICE", "vi-VN-HoaiMyNeural")
PITCH = os.getenv("NETXINH_TTS_PITCH", "+0Hz")
WORD_RATE = os.getenv("NETXINH_TTS_WORD_RATE", "-5%")
SOUND_RATE = os.getenv("NETXINH_TTS_SOUND_RATE", "-5%")
PROFILE = 3
GAP = .2


def read(path, default):
    return json.loads(path.read_text(encoding="utf8")) if path.exists() else default


def save(path, value):
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
    temp.replace(path)


def asset_key(text, rate):
    return hashlib.sha256(json.dumps([PROFILE, unicodedata.normalize("NFC", text), VOICE, PITCH, rate],
        ensure_ascii=False).encode()).hexdigest()[:24]


def verified(entry):
    path = OUTPUT / Path(entry["src"]).name
    if not entry.get("complete") or hashlib.sha256(path.read_bytes()).hexdigest() != entry["sha256"]:
        raise ValueError("Unverified or modified audio: " + entry["text"])
    signal = decode(path.read_bytes())
    if metrics(signal)["clippedSamples"]:
        raise ValueError("Clipped audio: " + entry["text"])
    return signal


async def synthesize(text, rate):
    import edge_tts
    # NFC/case/punctuation never strip Vietnamese tones. Requested learning text
    # stays separate from sentence punctuation used by the provider.
    variants = [text[:1].upper() + text[1:] + ".", text, text + ".", '"' + text + '"', '(' + text + ')', text + "!"]
    for attempt, provider_text in enumerate(variants):
        try:
            raw, words, timings = bytearray(), [], []
            async with asyncio.timeout(25):
                async for chunk in edge_tts.Communicate(provider_text, VOICE, pitch=PITCH, rate=rate, boundary="WordBoundary").stream():
                    if chunk["type"] == "audio":
                        raw.extend(chunk["data"])
                    elif chunk["type"] == "WordBoundary":
                        words.append(chunk["text"])
                        timings.append({"text": chunk["text"], "start": chunk["offset"] / 10000000,
                            "end": (chunk["offset"] + chunk["duration"]) / 10000000})
            if not raw or normalized("".join(words)) != normalized(text):
                raise ValueError("Incomplete provider word boundaries")
            signal, audit = prepare(decode(bytes(raw)), max(t["end"] for t in timings))
            audit.update(providerText=provider_text, providerTimings=timings)
            return signal, words, audit, bytes(raw)
        except Exception as error:
            print("retry_segment", text, attempt + 1, type(error).__name__, flush=True)
            if attempt == len(variants) - 1:
                raise
            await asyncio.sleep(1 + attempt)


async def segment(text, rate, cache):
    digest = asset_key(text, rate)
    protected_words = {"ba", "mẹ", "bé", "nhà", "cá", "ma", "mà", "má", "mả", "mã", "mạ"}
    if digest in cache:
        existing = cache[digest]
        if text not in protected_words or (existing["pitch"] == PITCH and existing["rate"] == rate):
            verified(existing)
            if existing["src"].endswith(".wav") and existing.get("pcmRevision") == 1:
                return existing
            source = (OUTPUT / Path(existing["sourceSrc"]).name).read_bytes()
            timings = existing["audit"].get("providerTimings", [])
            signal, audit = prepare(decode(source), max((t["end"] for t in timings), default=0.))
            encoded = encode_wave(signal)
            filename = "segment-" + hashlib.sha256(encoded).hexdigest()[:24] + ".wav"
            (OUTPUT / filename).write_bytes(encoded)
            quality = metrics(decode(encoded))
            old_audit = existing["audit"]
            audit.update({k: old_audit[k] for k in ["providerTimings", "providerText", "reusedVerifiedSourceSha256"] if k in old_audit})
            existing = {**existing, "src": "/phonics-audio/" + filename, "sha256": hashlib.sha256(encoded).hexdigest(),
                "durationSeconds": quality["durationSeconds"], "leadingSilenceSeconds": quality["leadingSilenceSeconds"],
                "trailingSilenceSeconds": quality["trailingSilenceSeconds"], "quality": quality, "audit": audit, "codec": "pcm_s16le", "pcmRevision": 1}
            cache[digest] = existing
            save(OUTPUT / "segments.json", cache)
            return existing
    # Keep working phonemes; critical complete words use the requested pitch.
    previous = next((e for e in cache.values() if e["text"] == text and e.get("profile") != PROFILE
        and e.get("providerStreamCompleted") and e.get("voice") == VOICE), None)
    actual_pitch, actual_rate = PITCH, rate
    if previous and text not in protected_words:
        raw = (OUTPUT / Path(previous["src"]).name).read_bytes()
        verified(previous)
        signal, audit = prepare(decode(raw))
        audit["reusedVerifiedSourceSha256"] = previous["sha256"]
        words = previous["providerWords"]
        actual_pitch, actual_rate = previous["pitch"], previous["rate"]
    else:
        signal, words, audit, raw = await synthesize(text, rate)
    encoded = encode_wave(signal)
    filename = "segment-" + hashlib.sha256(encoded).hexdigest()[:24] + ".wav"
    source_name = "source-" + hashlib.sha256(raw).hexdigest()[:24] + ".mp3"
    (OUTPUT / filename).write_bytes(encoded)
    (OUTPUT / source_name).write_bytes(raw)
    quality = metrics(decode(encoded))
    entry = {"text": text, "src": "/phonics-audio/" + filename,
        "sha256": hashlib.sha256(encoded).hexdigest(), "complete": True, "providerStreamCompleted": True,
        "providerWords": words, "voice": VOICE, "pitch": actual_pitch, "rate": actual_rate, "requestedPitch": PITCH, "requestedRate": rate, "profile": PROFILE, "pcmRevision": 1, "codec": "pcm_s16le", "audit": audit,
        "sourceSrc": "/phonics-audio/" + source_name, "sourceSha256": hashlib.sha256(raw).hexdigest(),
        "durationSeconds": quality["durationSeconds"], "leadingSilenceSeconds": quality["leadingSilenceSeconds"],
        "trailingSilenceSeconds": quality["trailingSilenceSeconds"], "quality": quality}
    cache[digest] = entry
    save(OUTPUT / "segments.json", cache)
    print("saved_segment", text, quality["durationSeconds"], flush=True)
    return entry


def preview(entries, tone_samples):
    wanted = {"word-ba", "word-me", "word-be", "word-nha", "animal-fish"}
    rows = []
    for entry in [e for e in entries if e["itemId"] in wanted] + tone_samples:
        signal = decode((OUTPUT / Path(entry["src"]).name).read_bytes())
        import numpy as np
        peaks = [float(np.max(abs(x))) for x in np.array_split(signal, min(480, len(signal)))]
        points = " ".join(f"{i},{45 - p * 42:.2f}" for i, p in enumerate(peaks))
        label = html.escape(entry["text"] + " · " + entry.get("mode", "kiểm tra thanh"))
        comparison = ""
        if entry.get("mode") == "normal":
            source_name = Path(entry["segments"][0]["sourceSrc"]).name
            comparison = f'<details><summary>Nguồn trước xử lý</summary><audio controls preload="none" src="{source_name}"></audio></details>'
            base = entry["pronunciation"].get("baseSyllable")
            spelling = next((e for e in entries if e["itemId"] == entry["itemId"] and e["mode"] == "spelling"), None)
            base_step = next((step for step in spelling["segments"] if step["text"] == base), None) if spelling else None
            if base_step and base != entry["text"]:
                base_name = Path(base_step["src"]).name
                comparison += f'<p>Tiếng nền {html.escape(base)} — so với tiếng hoàn chỉnh {html.escape(entry["text"])}</p><audio controls preload="none" src="{base_name}"></audio>'
        rows.append(f'<article><h2>{label}</h2><audio controls preload="none" src="{Path(entry["src"]).name}"></audio>'
            f'<svg viewBox="0 0 480 50" role="img" aria-label="Biên độ âm thanh"><polyline fill="none" stroke="#80618f" points="{points}"/></svg>'
            f'<p>{entry["durationSeconds"]:.2f} giây · SHA-256: {entry["sha256"][:12]}</p>{comparison}</article>')
    (OUTPUT / "preview.html").write_text('<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width">'
        '<title>Nghe thử phát âm và đủ sáu thanh</title><style>body{background:#fff8ee;color:#44334f;font:18px system-ui;max-width:850px;margin:auto;padding:24px}'
        'article{background:white;border-radius:24px;padding:20px;margin:16px 0}audio,svg{width:100%}p{font-size:14px}</style>'
        '<h1>Giọng mẫu tiếng Việt</h1><p>TTS tổng hợp tiếng Việt. Thông số thực tế được ghi theo từng đoạn trong manifest. Bản đánh vần xuất để nghe duyệt; trong bài học từng bước được phát bằng sự kiện ended.</p>'
        + "".join(rows) + '<script>document.addEventListener("play",function(event){document.querySelectorAll("audio").forEach(function(player){if(player!==event.target)player.pause()})},true)</script></html>', encoding="utf8")


async def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser()
    parser.add_argument("--verify-only", action="store_true")
    parser.add_argument("--item", action="append")
    parser.add_argument("--tone-checks", action="store_true")
    args = parser.parse_args()
    old = read(OUTPUT / "manifest.json", {})
    entries = {e["id"]: e for e in old.get("entries", [])} if old.get("version") == 2 else {}
    cache = read(OUTPUT / "segments.json", {})
    examples = read(ROOT / "backend/src/main/resources/reading/phonics.json", [])
    if args.verify_only:
        if old.get("version") != 2:
            raise ValueError("Generate the current sequence manifest first")
        if old.get("failedItems"):
            raise ValueError("Generation contains failures: " + str(old["failedItems"]))
        for entry in old["entries"]:
            verified(entry)
            for step in entry["segments"]:
                verified(step)
                if not step.get("providerStreamCompleted"):
                    raise ValueError("Incomplete provider stream")
                source = OUTPUT / Path(step["sourceSrc"]).name
                if hashlib.sha256(source.read_bytes()).hexdigest() != step["sourceSha256"]:
                    raise ValueError("Source hash mismatch")
        for tone_sample in old.get("toneSamples", []):
            verified(tone_sample)
        for example in examples:
            for mode in ["normal", "spelling"]:
                entry = entries[example["itemId"] + ":" + mode]
                expected = example["spellingSequence"] if mode == "spelling" else [example["completeWord"]]
                if [s["text"] for s in entry["segments"]] != expected:
                    raise ValueError("Wrong sequence: " + example["itemId"])
        print("verified_words", len(examples), "verified_modes", len(entries), "tone_samples", len(old.get("toneSamples", [])), flush=True)
        return
    if not VOICE.startswith("vi-VN-"):
        raise ValueError("A Vietnamese vi-VN voice is required")
    OUTPUT.mkdir(parents=True, exist_ok=True)
    catalog = {item["id"]: item for lesson in read(ROOT / "backend/src/main/resources/reading/catalog.json", []) for item in lesson["items"]}
    priority = ["word-ba", "word-me", "word-be", "word-nha", "animal-fish"]
    examples.sort(key=lambda e: priority.index(e["itemId"]) if e["itemId"] in priority else len(priority))
    failures = []
    for example in examples:
        if args.item and example["itemId"] not in args.item:
            continue
        try:
            text = catalog[example["itemId"]]["sampleText"]
            if text != example["completeWord"] or example["spellingSequence"][-1] != text:
                raise ValueError("Curated sequence does not end in the complete word")
            normal = await segment(text, WORD_RATE, cache)
            steps = [await segment(t, WORD_RATE if t == text else SOUND_RATE, cache) for t in example["spellingSequence"]]
            for mode, selected in [("normal", [normal]), ("spelling", steps)]:
                entry_id = example["itemId"] + ":" + mode
                gaps = [GAP] * (len(selected) - 1)
                if mode == "normal":
                    encoded = (OUTPUT / Path(normal["src"]).name).read_bytes()
                    signal = verified(normal)
                    cues = [{"startSeconds": 0., "endSeconds": normal["durationSeconds"]}]
                    filename = Path(normal["src"]).name
                else:
                    signal, cues = compose([verified(step) for step in selected], gaps)
                    encoded = encode_wave(signal)
                    filename = "clip-" + hashlib.sha256(encoded).hexdigest()[:24] + ".wav"
                    (OUTPUT / filename).write_bytes(encoded)
                for cue, step in zip(cues, selected):
                    cue["text"] = step["text"]
                entries[entry_id] = {"id": entry_id, "itemId": example["itemId"], "mode": mode, "text": text,
                    "src": "/phonics-audio/" + filename, "sha256": hashlib.sha256(encoded).hexdigest(), "complete": True,
                    "durationSeconds": round(len(signal) / SAMPLE_RATE, 6), "cues": cues, "gapsSeconds": gaps,
                    "segments": selected, "pronunciation": example, "voice": VOICE, "pitch": PITCH if all(s["pitch"] == PITCH for s in selected) else "mixed; see segments",
                    "wordRate": normal["rate"], "soundRate": SOUND_RATE, "quality": metrics(decode(encoded)), "synthesized": True}
            save(OUTPUT / "manifest.json", {"version": 2, "entries": list(entries.values())})
            print("saved_word", text, example["spellingSequence"], flush=True)
        except Exception as error:
            failures.append(example["itemId"])
            print("word_failed", example["itemId"], type(error).__name__, flush=True)
    tone_samples = old.get("toneSamples", []) if old.get("version") == 2 else []
    if args.tone_checks:
        tone_samples = []
        for text in ["ma", "mà", "má", "mả", "mã", "mạ"]:
            try:
                tone_samples.append(await segment(text, WORD_RATE, cache))
            except Exception as error:
                failures.append("tone:" + text)
                print("tone_failed", text, type(error).__name__, flush=True)
    manifest = {"version": 2, "entries": list(entries.values()), "toneSamples": tone_samples, "failedItems": failures}
    save(OUTPUT / "manifest.json", manifest)
    used = {step["src"]: step for entry in entries.values() for step in entry["segments"]}
    used.update({step["src"]: step for step in tone_samples})
    save(OUTPUT / "segments-manifest.json", {"version": 1, "entries": list(used.values())})
    preview(list(entries.values()), tone_samples)
    (OUTPUT / "SOURCES.md").write_text("# Âm thanh đánh vần tiếng Việt\n\n"
        "TTS tổng hợp qua edge-tts 7.4.2: " + VOICE + ". Cấu hình tạo mới: pitch " + PITCH + ". Một số âm tái sử dụng nguồn đã xác minh, thông số thực tế nằm trong từng segment. Không gán CC0 cho đầu ra provider. "
        "Thư viện: https://github.com/rany2/edge-tts . Chỉ gửi học liệu công khai, không gửi bản ghi hoặc hồ sơ trẻ.\n\n"
        "Cấu hình NETXINH_TTS_VOICE / NETXINH_TTS_PITCH / NETXINH_TTS_WORD_RATE / NETXINH_TTS_SOUND_RATE; không cần API key. "
        "Cache khóa theo văn bản NFC đầy đủ dấu, giọng, tốc độ, pitch và phiên bản DSP. Không bỏ dấu tiếng hoàn chỉnh.\n\n"
        "Chỉ nhận stream hoàn tất và WordBoundary bao phủ đủ văn bản. Giữ nguyên file đầu vào/hash và timing để nghe trước/sau; nguồn tái sử dụng được ghi rõ trong audit. "
        "RMS frame 5 ms nhận biết im lặng thay vì lấy đỉnh nhiễu codec làm lời nói. Giữ trọn khoảng thời gian từ cuối do provider báo; "
        "đệm ngắn 30 ms đầu/80 ms cuối, chuẩn hóa peak giới hạn 0,78; không time stretch hoặc cắt theo thời lượng phỏng đoán. "
        "Bản phát dùng WAV PCM 16-bit mono 24 kHz để tránh nén MP3 lần hai và độ đệm codec khác nhau giữa trình duyệt. File MP3 đầu vào được giữ nguyên riêng; kiểm tra lại clipping/hash.\n\n"
        "Manifest v2 ghi từng bước và thứ tự theo dữ liệu đã biên soạn. Trình duyệt nạp đủ file trước khi phát, chuyển bước bằng ended; "
        "timer chỉ dành cho khoảng nghỉ và timeout tải, không giới hạn lời nói. Khoảng nghỉ mục tiêu 200 ms có bù đệm sẵn của hai file. "
        "File clip ghép chỉ dành cho nghe duyệt/xuất mẫu; bài học phát từng file riêng. Preview gồm năm từ bắt buộc và kiểm tra sáu thanh.\n\n"
        "Metadata đúng văn bản và kiểm tra kỹ thuật không thay thế nghe/thẩm định tiếng Việt trên loa và thiết bị thật.\n", encoding="utf8")
    if failures:
        raise SystemExit("Generation incomplete; resume with the same command: " + ", ".join(failures))


if __name__ == "__main__":
    asyncio.run(main())
