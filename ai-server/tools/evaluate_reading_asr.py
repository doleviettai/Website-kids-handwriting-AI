"""Evaluate actual ASR transcripts against a private, user-supplied reading dataset."""
import argparse
import json
import mimetypes
import re
import sys
import unicodedata
from pathlib import Path

AUDIO_TYPES = {".wav": "audio/wav", ".flac": "audio/flac", ".mp3": "audio/mpeg",
               ".m4a": "audio/mp4", ".mp4": "audio/mp4", ".webm": "audio/webm", ".ogg": "audio/ogg"}

def normalize(text):
    text = unicodedata.normalize("NFC", text).lower()
    return re.sub(r"\s+", " ", "".join(
        " " if unicodedata.category(char)[0] in ("P", "Z") or char.isspace() else char
        for char in text)).strip()

def edit_distance(reference, transcript):
    previous = list(range(len(transcript) + 1))
    for i, expected in enumerate(reference, 1):
        current = [i]
        for j, actual in enumerate(transcript, 1):
            current.append(min(previous[j] + 1, current[j - 1] + 1,
                               previous[j - 1] + (expected != actual)))
        previous = current
    return previous[-1]

def metrics(rows):
    if not rows:
        raise ValueError("Dataset has no usable samples")
    edits = words = matched = 0
    for row in rows:
        reference = normalize(row["reference"]).split()
        actual = normalize(row["transcript"]).split()
        if not reference:
            raise ValueError("Reference must contain nonempty text")
        words += len(reference)
        edits += edit_distance(reference, actual)
        matched += reference == actual
    return {"samples": len(rows), "referenceWhitespaceUnits": words, "editErrors": edits,
            "wer": edits / words, "exactSentenceMatches": matched,
            "sentenceMatchRate": matched / len(rows)}

def dataset(root, manifest):
    root = root.resolve()
    rows, seen = [], set()
    for line_no, line in enumerate(manifest.read_text(encoding="utf-8-sig").splitlines(), 1):
        if not line.strip():
            continue
        row = json.loads(line)
        if not isinstance(row.get("audio"), str) or not isinstance(row.get("text"), str) or not normalize(row["text"]):
            raise ValueError("Invalid audio/text at manifest line " + str(line_no))
        path = (root / row["audio"]).resolve()
        if not path.is_relative_to(root) or not path.is_file() or path.suffix.lower() not in AUDIO_TYPES:
            raise ValueError("Audio path must be a supported file inside dataset: " + row["audio"])
        if path in seen:
            raise ValueError("Duplicate audio: " + row["audio"])
        seen.add(path)
        rows.append((row["audio"], path, row["text"]))
    if not rows:
        raise ValueError("No dataset samples")
    return rows

def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("audio_dir", type=Path)
    parser.add_argument("--manifest", type=Path, help="Default: AUDIO_DIR/references.jsonl")
    parser.add_argument("--endpoint", default="http://127.0.0.1:8000/speech/transcribe")
    parser.add_argument("--predictions", type=Path, help="Existing actual transcripts JSONL with audio/transcript")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args(argv)
    samples = dataset(args.audio_dir, args.manifest or args.audio_dir / "references.jsonl")
    predictions = {}
    if args.predictions:
        for line in args.predictions.read_text(encoding="utf-8-sig").splitlines():
            if not line.strip():
                continue
            row = json.loads(line)
            if row["audio"] in predictions:
                raise ValueError("Duplicate prediction")
            predictions[row["audio"]] = row
    rows, failures, models = [], [], set()
    import httpx
    with httpx.Client(timeout=120) as client:
        for name, path, expected in samples:
            try:
                if args.predictions:
                    result = predictions[name]
                else:
                    with path.open("rb") as source:
                        response = client.post(args.endpoint, files={"file": (path.name, source, AUDIO_TYPES[path.suffix.lower()])})
                    response.raise_for_status()
                    result = response.json()
                    if result.get("status") != "success":
                        raise ValueError("ASR did not succeed")
                transcript = result["transcript"]
                if not isinstance(transcript, str):
                    raise ValueError("Transcript must be text")
                model = result.get("modelSha256")
                if model:
                    models.add(model)
                rows.append({"audio": name, "reference": expected, "transcript": transcript})
                print("processed", name, flush=True)
            except Exception as error:
                failures.append({"audio": name, "errorType": type(error).__name__})
    report = {"normalization": "NFC, lowercase, punctuation/whitespace to spaces; Vietnamese diacritics retained",
              "tokenization": "Whitespace units, not linguistic Vietnamese word segmentation",
              "modelSha256": sorted(models), "requestedSamples": len(samples),
              "successfulSamples": len(rows), "failures": failures,
              "metrics": None if failures or len(models) > 1 else metrics(rows),
              "samples": rows, "pronunciationAssessment": False}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
    if failures or len(models) > 1:
        print("Incomplete evaluation or mixed checkpoints: no dataset-wide accuracy reported.", file=sys.stderr)
        return 2
    print(json.dumps(report["metrics"], ensure_ascii=False))
    return 0

if __name__ == "__main__":
    try:
        sys.exit(main())
    except (ValueError, KeyError, OSError, json.JSONDecodeError) as error:
        print(type(error).__name__ + ": " + str(error), file=sys.stderr)
        sys.exit(2)
