"""Signal processing for public teaching TTS, independent of ASR/model runtime."""
import io
import wave
import numpy as np
import av

SAMPLE_RATE = 24000
LEAD = .03
TAIL = .08


def decode(data):
    chunks = []
    with av.open(io.BytesIO(data)) as source:
        resampler = av.AudioResampler(format="fltp", layout="mono", rate=SAMPLE_RATE)
        for frame in source.decode(audio=0):
            chunks.extend(f.to_ndarray().reshape(-1) for f in resampler.resample(frame))
        chunks.extend(f.to_ndarray().reshape(-1) for f in resampler.resample(None))
    if not chunks:
        raise ValueError("Empty audio")
    signal = np.concatenate(chunks).astype("float32")
    if not np.isfinite(signal).all() or not .15 <= len(signal) / SAMPLE_RATE <= 120 or np.max(abs(signal)) < .0001:
        raise ValueError("Invalid or silent audio")
    return signal


def speech_bounds(signal):
    # Frame RMS rejects isolated MP3 noise peaks. The previous peak threshold
    # treated codec noise (~0.00007 RMS) as speech for over a second after "ba".
    hop = int(.005 * SAMPLE_RATE)
    rms = np.array([np.sqrt(np.mean(x * x)) for x in np.array_split(signal, max(1, len(signal) // hop))])
    threshold = max(.00025, min(.001, float(np.percentile(rms, 10)) * 4))
    active = np.flatnonzero(rms > threshold)
    if not len(active):
        raise ValueError("No audible speech")
    width = len(signal) / len(rms)
    return int(active[0] * width), min(len(signal), int((active[-1] + 1) * width)), threshold


def metrics(signal):
    start, end, threshold = speech_bounds(signal)
    return {
        "durationSeconds": round(len(signal) / SAMPLE_RATE, 6),
        "peak": round(float(np.max(abs(signal))), 6),
        "rms": round(float(np.sqrt(np.mean(signal ** 2))), 6),
        "clippedSamples": int(np.count_nonzero(abs(signal) >= .999)),
        "leadingSilenceSeconds": round(start / SAMPLE_RATE, 6),
        "trailingSilenceSeconds": round((len(signal) - end) / SAMPLE_RATE, 6),
        "silenceRmsThreshold": round(threshold, 7),
    }


def prepare(signal, provider_end=0.):
    first, last, _ = speech_bounds(signal)
    leading, trailing = round(LEAD * SAMPLE_RATE), round(TAIL * SAMPLE_RATE)
    start = max(0, first - leading)
    # Keep the provider's entire final word interval, including its tonal ending.
    end = min(len(signal), max(last, round(provider_end * SAMPLE_RATE)) + trailing)
    speech = signal[start:end].copy()
    gain = min(2., .78 / float(np.max(abs(speech))))
    speech *= gain
    pad_before = max(0, leading - (first - start))
    pad_after = max(0, trailing - (end - last))
    speech = np.pad(speech, (pad_before, pad_after)).astype("float32")
    return speech, {"source": metrics(signal), "retainedSourceStart": start, "retainedSourceEnd": end,
        "providerWordEndSeconds": provider_end, "gain": round(gain, 6),
        "addedLeadingSamples": pad_before, "addedTrailingSamples": pad_after, "processed": metrics(speech)}


def encode(signal):
    target = io.BytesIO()
    with av.open(target, "w", format="mp3") as destination:
        stream = destination.add_stream("libmp3lame", rate=SAMPLE_RATE)
        stream.layout = "mono"
        stream.bit_rate = 96000
        frame = av.AudioFrame.from_ndarray(signal[None, :].astype("float32"), format="fltp", layout="mono")
        frame.sample_rate = SAMPLE_RATE
        for packet in stream.encode(frame):
            destination.mux(packet)
        for packet in stream.encode(None):
            destination.mux(packet)
    result = target.getvalue()
    decoded = decode(result)
    if metrics(decoded)["clippedSamples"] or abs(len(decoded) - len(signal)) > SAMPLE_RATE * .1:
        raise ValueError("Encoded audio quality check failed")
    return result


def encode_wave(signal):
    """PCM avoids a second lossy encoding and browser-specific MP3 padding."""
    target = io.BytesIO()
    with wave.open(target, "wb") as output:
        output.setnchannels(1)
        output.setsampwidth(2)
        output.setframerate(SAMPLE_RATE)
        output.writeframes(np.clip(np.rint(signal * 32768), -32768, 32767).astype("<i2").tobytes())
    return target.getvalue()


def compose(segments, gaps):
    """Preview/export only. The browser plays individual steps using ended events."""
    if not segments or len(gaps) != len(segments) - 1:
        raise ValueError("Invalid audio sequence")
    parts, cues, cursor = [], [], 0
    for index, signal in enumerate(segments):
        cues.append({"startSeconds": round(cursor / SAMPLE_RATE, 6),
                     "endSeconds": round((cursor + len(signal)) / SAMPLE_RATE, 6)})
        parts.append(signal)
        cursor += len(signal)
        if index < len(gaps):
            silence = gaps[index] - metrics(signal)["trailingSilenceSeconds"] - metrics(segments[index + 1])["leadingSilenceSeconds"]
            # Never remove sound to meet a target gap; report unusually long source guards.
            count = max(0, round(silence * SAMPLE_RATE))
            parts.append(np.zeros(count, dtype="float32"))
            cursor += count
    return np.concatenate(parts), cues
