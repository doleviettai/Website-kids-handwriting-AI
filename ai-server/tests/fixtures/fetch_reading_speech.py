"""Fetch one CC0 human Vietnamese pronunciation; never generate speech/transcripts."""

import hashlib
import io
import json
from pathlib import Path
from urllib.request import Request, urlopen

import av
import numpy as np
import soundfile as sf


def main():
    folder = Path(__file__).resolve().parent
    metadata = json.loads((folder / "reading-speech.json").read_text(encoding="utf-8"))
    target = folder / "reading-speech.wav"
    if target.exists():
        actual = hashlib.sha256(target.read_bytes()).hexdigest()
        if actual != metadata["sha256"]:
            raise ValueError("Existing WAV has an unexpected hash; refusing to overwrite")
        print("Existing public WAV matches expected SHA-256")
        return
    request = Request(metadata["sourceUrl"], headers={"User-Agent": "NetXinhEducationalSite/1.0"})
    with urlopen(request, timeout=20) as response:
        data = response.read(2_000_001)
    if len(data) > 2_000_000:
        raise ValueError("Unexpected source file size")
    samples = []
    with av.open(io.BytesIO(data)) as source:
        resampler = av.AudioResampler(format="fltp", layout="mono", rate=16000)
        for frame in source.decode(audio=0):
            samples.extend(converted.to_ndarray().reshape(-1) for converted in resampler.resample(frame))
        samples.extend(converted.to_ndarray().reshape(-1) for converted in resampler.resample(None))
    audio = np.concatenate(samples)
    if not 4000 <= len(audio) <= 480000:
        raise ValueError("Source pronunciation duration is outside test limits")
    output = io.BytesIO()
    sf.write(output, audio, 16000, format="WAV", subtype="PCM_16")
    result = output.getvalue()
    if hashlib.sha256(result).hexdigest() != metadata["sha256"]:
        raise ValueError("Downloaded/converted WAV does not match recorded SHA-256")
    target.write_bytes(result)
    print("Saved", target, len(result), "bytes; expected transcript:", metadata["expectedTranscript"])


if __name__ == "__main__":
    main()
