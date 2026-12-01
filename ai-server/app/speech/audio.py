"""Bounded, in-memory decoding. Uploaded names never become filesystem paths."""

import io
import math
from dataclasses import dataclass
from typing import Any

from .contracts import SpeechError

SAMPLE_RATE = 16000
MAX_SECONDS = 30
MIN_SECONDS = 0.25
MAX_AUDIO_BYTES = 10 * 1024 * 1024
MAX_REQUEST_BYTES = MAX_AUDIO_BYTES + 64 * 1024
MAX_SAMPLES = SAMPLE_RATE * MAX_SECONDS

MIME_TYPES = {
    "wav": {"audio/wav", "audio/x-wav", "audio/wave", "audio/vnd.wave"},
    "flac": {"audio/flac", "audio/x-flac"},
    "ogg": {"audio/ogg", "application/ogg"},
    "webm": {"audio/webm", "video/webm"},
    "mp4": {"audio/mp4", "audio/m4a", "audio/x-m4a"},
    "mp3": {"audio/mpeg", "audio/mp3"},
}


@dataclass(frozen=True)
class DecodedAudio:
    samples: Any
    duration: float


def _container(data: bytes) -> str | None:
    if len(data) >= 12 and data[:4] in (b"RIFF", b"RF64") and data[8:12] == b"WAVE":
        return "wav"
    if data.startswith(b"fLaC"):
        return "flac"
    if data.startswith(b"OggS"):
        return "ogg"
    if data.startswith(b"\x1a\x45\xdf\xa3"):
        return "webm"
    if len(data) >= 12 and data[4:8] == b"ftyp":
        return "mp4"
    if data.startswith(b"ID3") or (len(data) > 1 and data[0] == 255 and data[1] & 224 == 224):
        return "mp3"
    return None


def _duration(seconds: float):
    if seconds > MAX_SECONDS:
        raise SpeechError("AUDIO_TOO_LONG", "Mỗi lần ghi âm tối đa 30 giây.")
    if seconds < MIN_SECONDS:
        raise SpeechError("AUDIO_TOO_SHORT", "Bản ghi quá ngắn. Bé đọc rồi thử lại nhé.")


def _decode_soundfile(data: bytes):
    import numpy as np
    import soundfile as sf
    from scipy.signal import resample_poly

    with sf.SoundFile(io.BytesIO(data)) as source:
        if not 8000 <= source.samplerate <= 192000 or not 1 <= source.channels <= 8:
            raise SpeechError("INVALID_AUDIO", "Tần số hoặc số kênh âm thanh không được hỗ trợ.")
        _duration(source.frames / source.samplerate)
        rate = source.samplerate
        samples = source.read(dtype="float32", always_2d=True).mean(axis=1)
    divisor = math.gcd(rate, SAMPLE_RATE)
    if rate != SAMPLE_RATE:
        samples = resample_poly(samples, SAMPLE_RATE // divisor, rate // divisor)
    return np.asarray(samples, dtype=np.float32)


def _decode_av(data: bytes, expected: str):
    import av
    import numpy as np

    parts, count = [], 0
    with av.open(io.BytesIO(data), mode="r") as source:
        formats = set(source.format.name.split(","))
        allowed = {
            "ogg": {"ogg"}, "webm": {"webm", "matroska"},
            "mp4": {"mov", "mp4", "m4a"}, "mp3": {"mp3"},
        }
        if not formats.intersection(allowed[expected]):
            raise SpeechError("AUDIO_TYPE_MISMATCH", "Định dạng thực tế không khớp loại âm thanh gửi lên.", 415)
        if len(source.streams.audio) != 1 or source.streams.video:
            raise SpeechError("INVALID_AUDIO", "Chỉ nhận bản ghi âm, không nhận video.")
        stream = source.streams.audio[0]
        if stream.duration is not None and stream.time_base is not None:
            if float(stream.duration * stream.time_base) > MAX_SECONDS + 0.1:
                raise SpeechError("AUDIO_TOO_LONG", "Mỗi lần ghi âm tối đa 30 giây.")
        resampler = av.AudioResampler(format="fltp", layout="mono", rate=SAMPLE_RATE)

        def append(frame):
            nonlocal count
            chunk = frame.to_ndarray().reshape(-1)
            count += len(chunk)
            if count > MAX_SAMPLES:
                raise SpeechError("AUDIO_TOO_LONG", "Mỗi lần ghi âm tối đa 30 giây.")
            parts.append(chunk)

        for frame in source.decode(stream):
            if not 8000 <= frame.sample_rate <= 192000 or len(frame.layout.channels) > 8:
                raise SpeechError("INVALID_AUDIO", "Tần số hoặc số kênh âm thanh không được hỗ trợ.")
            for converted in resampler.resample(frame):
                append(converted)
        for converted in resampler.resample(None):
            append(converted)
    return np.concatenate(parts) if parts else np.empty(0, dtype=np.float32)


def decode_audio(data: bytes, content_type: str | None) -> DecodedAudio:
    if not data:
        raise SpeechError("EMPTY_AUDIO", "Bản ghi chưa có dữ liệu âm thanh.", 400)
    if len(data) > MAX_AUDIO_BYTES:
        raise SpeechError("AUDIO_TOO_LARGE", "Bản ghi âm tối đa 10 MiB.", 413)
    kind = _container(data)
    mime = (content_type or "").partition(";")[0].strip().lower()
    if kind is None or mime not in set().union(*MIME_TYPES.values()):
        raise SpeechError("UNSUPPORTED_AUDIO", "Hỗ trợ WAV, FLAC, Ogg, WebM, MP3 hoặc M4A/MP4 âm thanh.", 415)
    if mime not in MIME_TYPES[kind]:
        raise SpeechError("AUDIO_TYPE_MISMATCH", "Định dạng thực tế không khớp loại âm thanh gửi lên.", 415)
    try:
        import numpy as np

        samples = _decode_soundfile(data) if kind in ("wav", "flac") else _decode_av(data, kind)
        if not np.isfinite(samples).all():
            raise SpeechError("INVALID_AUDIO", "Bản ghi chứa dữ liệu âm thanh không hợp lệ.")
        _duration(len(samples) / SAMPLE_RATE)
        # DC offset alone is not speech. This check is not a pronunciation/VAD score.
        centered = samples.astype(np.float64) - float(samples.mean())
        if float(np.sqrt(np.mean(centered * centered))) < 0.0001:
            raise SpeechError("SILENT_AUDIO", "Chưa nghe rõ giọng nói. Bé đọc gần micro hơn nhé.")
        return DecodedAudio(np.ascontiguousarray(samples, dtype=np.float32), len(samples) / SAMPLE_RATE)
    except SpeechError:
        raise
    except ImportError as exc:
        raise SpeechError("AUDIO_DEPENDENCY_MISSING", "Máy chủ chưa sẵn sàng giải mã âm thanh.", 503) from exc
    except Exception as exc:
        raise SpeechError("INVALID_AUDIO", "Không đọc được bản ghi. Ba mẹ chọn file âm thanh hợp lệ nhé.") from exc
