"""Real local model loading; synthetic tones test decoding only, never ASR accuracy."""

import io
import hashlib
import json
import os
import re
import sys
import unittest
import unicodedata
import wave
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient

import main
from app.speech import routes
from app.speech.audio import MAX_AUDIO_BYTES, SAMPLE_RATE, decode_audio
from app.speech.contracts import SpeechError
from app.speech.loader import DEFAULT_MODEL_DIR, SpeechRecognizer, speech


def wav_bytes(seconds=1, rate=16000, channels=1, silent=False):
    import numpy as np

    samples = np.zeros(int(rate * seconds)) if silent else 0.15 * np.sin(2 * np.pi * 440 * np.arange(int(rate * seconds)) / rate)
    pcm = np.repeat((samples * 32767).astype("<i2")[:, None], channels, axis=1)
    output = io.BytesIO()
    with wave.open(output, "wb") as destination:
        destination.setnchannels(channels)
        destination.setsampwidth(2)
        destination.setframerate(rate)
        destination.writeframes(pcm.tobytes())
    return output.getvalue()


def real_audio_path():
    configured = os.environ.get("SPEECH_TEST_AUDIO")
    if configured:
        path = Path(configured).resolve()
        if not path.is_file():
            raise AssertionError("SPEECH_TEST_AUDIO does not point to a file")
        return path
    fixture = Path(__file__).resolve().parent / "fixtures/reading-speech.wav"
    if fixture.is_file():
        return fixture
    repo = Path(__file__).resolve().parents[2]
    excluded = {".git", ".venv", "venv", "node_modules", "build", "dist", "__pycache__", "vendor"}
    for directory, folders, filenames in os.walk(repo):
        folders[:] = [name for name in folders if name not in excluded]
        for name in filenames:
            if name.lower() == "audio.wav":
                return Path(directory) / name
    return None


class AudioTests(unittest.TestCase):
    def test_valid_wav_is_float32_mono_16000(self):
        audio = decode_audio(wav_bytes(), "audio/wav")
        self.assertEqual(audio.samples.dtype.name, "float32")
        self.assertEqual(audio.samples.shape, (SAMPLE_RATE,))
        self.assertEqual(audio.duration, 1)

    def test_stereo_resamples_to_mono(self):
        audio = decode_audio(wav_bytes(rate=48000, channels=2), "audio/wav; codecs=pcm")
        self.assertEqual(audio.samples.shape, (16000,))

    def test_flac_decodes(self):
        import soundfile as sf

        audio = decode_audio(wav_bytes(), "audio/wav")
        output = io.BytesIO()
        sf.write(output, audio.samples, 16000, format="FLAC")
        self.assertAlmostEqual(decode_audio(output.getvalue(), "audio/flac").duration, 1)

    def webm_bytes(self, seconds):
        import av
        import numpy as np

        output = io.BytesIO()
        with av.open(output, "w", format="webm") as container:
            stream = container.add_stream("libopus", rate=48000)
            stream.layout = "mono"
            samples = (0.15 * np.sin(2 * np.pi * 440 * np.arange(int(48000 * seconds)) / 48000)).astype(np.float32)[None, :]
            frame = av.AudioFrame.from_ndarray(samples, format="flt", layout="mono")
            frame.sample_rate = 48000
            for packet in stream.encode(frame):
                container.mux(packet)
            for packet in stream.encode(None):
                container.mux(packet)
        return output.getvalue()

    def test_webm_opus_decodes(self):
        audio = decode_audio(self.webm_bytes(1), "audio/webm; codecs=opus")
        self.assertAlmostEqual(audio.duration, 1, places=2)

    def test_compressed_audio_duration_is_bounded(self):
        with self.assertRaises(SpeechError) as raised:
            decode_audio(self.webm_bytes(31), "audio/webm")
        self.assertEqual(raised.exception.code, "AUDIO_TOO_LONG")

    def test_mp4_aac_audio_decodes_for_safari_recordings(self):
        import av
        import numpy as np
        output = io.BytesIO()
        with av.open(output, "w", format="mp4") as container:
            stream = container.add_stream("aac", rate=48000)
            stream.layout = "mono"
            samples = (0.15 * np.sin(2*np.pi*440*np.arange(48000)/48000)).astype(np.float32)[None,:]
            frame = av.AudioFrame.from_ndarray(samples, format="fltp", layout="mono")
            frame.sample_rate = 48000
            for packet in stream.encode(frame):
                container.mux(packet)
            for packet in stream.encode(None):
                container.mux(packet)
        audio = decode_audio(output.getvalue(), "audio/mp4; codecs=mp4a.40.2")
        self.assertEqual(audio.samples.dtype.name, "float32")
        self.assertGreaterEqual(audio.duration, 0.95)
        self.assertLessEqual(audio.duration, 1.1)

    def test_mp4_video_is_rejected(self):
        import av
        import numpy as np

        output = io.BytesIO()
        with av.open(output, "w", format="mp4") as container:
            stream = container.add_stream("mpeg4", rate=10)
            stream.width = stream.height = 16
            stream.pix_fmt = "yuv420p"
            for index in range(10):
                frame = av.VideoFrame.from_ndarray(np.zeros((16, 16, 3), dtype=np.uint8), format="rgb24")
                for packet in stream.encode(frame):
                    container.mux(packet)
            for packet in stream.encode(None):
                container.mux(packet)
        with self.assertRaises(SpeechError) as raised:
            decode_audio(output.getvalue(), "audio/mp4")
        self.assertEqual(raised.exception.code, "INVALID_AUDIO")

    def test_invalid_audio_cases(self):
        cases = [
            (b"", "audio/wav", "EMPTY_AUDIO"),
            (b"RIFF\x00\x00\x00\x00WAVEbroken", "audio/wav", "INVALID_AUDIO"),
            (wav_bytes(silent=True), "audio/wav", "SILENT_AUDIO"),
            (wav_bytes(seconds=0.1), "audio/wav", "AUDIO_TOO_SHORT"),
            (wav_bytes(seconds=31), "audio/wav", "AUDIO_TOO_LONG"),
            (b"x" * (MAX_AUDIO_BYTES + 1), "audio/wav", "AUDIO_TOO_LARGE"),
            (b"not an audio file", "application/pdf", "UNSUPPORTED_AUDIO"),
            (wav_bytes(), "audio/mpeg", "AUDIO_TYPE_MISMATCH"),
        ]
        for data, mime, code in cases:
            with self.subTest(code=code), self.assertRaises(SpeechError) as raised:
                decode_audio(data, mime)
            self.assertEqual(raised.exception.code, code)

    def test_exact_duration_limit(self):
        self.assertEqual(decode_audio(wav_bytes(seconds=30), "audio/wav").duration, 30)

    def test_aac_disguised_as_mp3_is_rejected(self):
        import av
        import numpy as np

        output = io.BytesIO()
        with av.open(output, "w", format="adts") as container:
            stream = container.add_stream("aac", rate=16000)
            stream.layout = "mono"
            samples = (0.15 * np.sin(2 * np.pi * 440 * np.arange(16000) / 16000)).astype(np.float32)[None, :]
            frame = av.AudioFrame.from_ndarray(samples, format="fltp", layout="mono")
            frame.sample_rate = 16000
            for packet in stream.encode(frame):
                container.mux(packet)
            for packet in stream.encode(None):
                container.mux(packet)
        with self.assertRaises(SpeechError) as raised:
            decode_audio(output.getvalue(), "audio/mpeg")
        self.assertEqual(raised.exception.code, "AUDIO_TYPE_MISMATCH")


class SpeechApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client_context = TestClient(main.app)
        cls.client = cls.client_context.__enter__()

    @classmethod
    def tearDownClass(cls):
        cls.client_context.__exit__(None, None, None)

    def upload(self, data, mime="audio/wav"):
        return self.client.post("/speech/transcribe", files={"file": ("audio.wav", data, mime)})

    def test_real_model_and_processor_load_once(self):
        health = self.client.get("/speech/health").json()
        self.assertEqual(health["status"], "ready", health)
        self.assertEqual(speech.processor.feature_extractor.sampling_rate, 16000)
        self.assertEqual(speech.model.config.model_type, "whisper")
        self.assertEqual(len(speech.sha256), 64)
        model_id, processor_id = id(speech.model), id(speech.processor)
        speech.load()
        speech.load()
        self.assertEqual(speech.load_attempts, 1)

        self.assertEqual(id(speech.model), model_id)
        self.assertEqual(id(speech.processor), processor_id)

    def test_http_audio_errors_are_structured(self):
        cases = [
            (b"", "audio/wav", 400, "EMPTY_AUDIO"),
            (b"RIFF\x00\x00\x00\x00WAVEbroken", "audio/wav", 422, "INVALID_AUDIO"),
            (wav_bytes(silent=True), "audio/wav", 422, "SILENT_AUDIO"),
            (wav_bytes(seconds=31), "audio/wav", 422, "AUDIO_TOO_LONG"),
            (b"x" * (MAX_AUDIO_BYTES + 1), "audio/wav", 413, "AUDIO_TOO_LARGE"),
            (b"not audio", "application/pdf", 415, "UNSUPPORTED_AUDIO"),
            (wav_bytes(), "audio/mpeg", 415, "AUDIO_TYPE_MISMATCH"),
        ]
        for data, mime, status, code in cases:
            with self.subTest(code=code):
                response = self.upload(data, mime)
                self.assertEqual(response.status_code, status, response.text)
                body = response.json()
                self.assertEqual(body["status"], "error")
                self.assertEqual(body["error"]["code"], code)
                self.assertNotIn("transcript", body)
                self.assertGreaterEqual(body["processingTimeMs"], 0)

    def test_audio_above_old_body_limit_reaches_audio_validation(self):
        # A silent WAV is deliberately not used as evidence of successful ASR.
        data = wav_bytes(seconds=20, rate=48000, channels=2, silent=True)
        self.assertGreater(len(data), 3_000_000)
        response = self.upload(data)
        self.assertEqual(response.status_code, 422, response.text)
        self.assertEqual(response.json()["error"]["code"], "SILENT_AUDIO")

    def test_multipart_envelope_is_bounded(self):
        response = self.upload(b"x" * (MAX_AUDIO_BYTES + 100000))
        self.assertEqual(response.status_code, 413)
        self.assertEqual(response.json()["status"], "error")

    def test_handwriting_body_limit_is_unchanged(self):
        response = self.client.post("/analyze", content=b" " * 3_000_001, headers={"content-type": "application/json"})
        self.assertEqual(response.status_code, 413)
        self.assertEqual(response.json(), {"message": "Bài viết vượt giới hạn dung lượng."})

    def test_missing_wrong_and_multiple_parts(self):
        responses = [
            self.client.post("/speech/transcribe", json={}),
            self.client.post("/speech/transcribe", files={"other": ("audio.wav", b"", "audio/wav")}),
            self.client.post("/speech/transcribe", files=[("file", ("a.wav", b"", "audio/wav")), ("file", ("b.wav", b"", "audio/wav"))]),
            self.client.post("/speech/transcribe", files={"file": ("a.wav", b"", "audio/wav")}, data={"unexpected": "field"}),
            self.client.post("/speech/transcribe", content=b"broken", headers={"content-type": "multipart/form-data"}),
        ]
        for response in responses:
            self.assertIn(response.status_code, (400, 415), response.text)
            self.assertEqual(response.json()["status"], "error")

    def test_busy_and_inference_failure_never_return_success(self):
        self.assertTrue(speech.ready, speech.health())
        speech._inference_lock.acquire()
        try:
            response = self.upload(wav_bytes())
            self.assertEqual(response.status_code, 503, response.text)
            self.assertEqual(response.json()["error"]["code"], "SPEECH_BUSY")
        finally:
            speech._inference_lock.release()
        with patch.object(speech.model, "generate", side_effect=RuntimeError("test-only inference failure")):
            response = self.upload(wav_bytes())
        self.assertEqual(response.status_code, 503, response.text)
        self.assertEqual(response.json()["error"]["code"], "SPEECH_INFERENCE_FAILED")
        self.assertFalse(speech._inference_lock.locked())
        self.assertEqual(speech.load_attempts, 1)

    def test_real_vietnamese_wav_transcription(self):
        path = real_audio_path()
        if path is None:
            self.skipTest("Thiếu audio.wav lời nói tiếng Việt thật; đặt SPEECH_TEST_AUDIO để kiểm tra inference.")
        self.assertEqual(path.suffix.lower(), ".wav", "SPEECH_TEST_AUDIO must be a WAV speech recording")
        response = self.upload(path.read_bytes())
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertEqual(body["status"], "success")
        self.assertTrue(body["transcript"].strip())
        self.assertEqual(body["modelSha256"], speech.sha256)
        self.assertGreater(body["inferenceTimeMs"], 0)
        self.assertEqual(speech.load_attempts, 1)

        reference_path = path.with_suffix(".json")
        if path.name == "reading-speech.wav" and reference_path.is_file():
            reference = json.loads(reference_path.read_text(encoding="utf8"))
            self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(), reference["sha256"])

            def normalize(text):
                return re.sub(r"[^\w\s]", "", unicodedata.normalize("NFC", text).casefold()).strip()

            self.assertEqual(normalize(body["transcript"]), normalize(reference["expectedTranscript"]))

    def test_empty_model_output_is_an_error(self):
        import torch

        # Error-path injection only; no successful transcript is fabricated.
        with patch.object(speech.model, "generate", return_value=torch.empty((1, 0), dtype=torch.long)):
            response = self.upload(wav_bytes())
        self.assertEqual(response.status_code, 422, response.text)
        self.assertEqual(response.json()["error"]["code"], "EMPTY_TRANSCRIPT")
        self.assertNotIn("transcript", response.json())
        self.assertFalse(speech._inference_lock.locked())

    def test_incompatible_processor_does_not_affect_handwriting(self):
        baseline = self.client.get("/health").json()
        recognizer = SpeechRecognizer()
        with patch("transformers.WhisperProcessor.from_pretrained", side_effect=ValueError("test-only incompatible processor")), self.assertLogs("app.speech.loader", level="ERROR"):
            recognizer.load()
        self.assertFalse(recognizer.ready)
        self.assertEqual(recognizer.load_attempts, 1)
        self.assertEqual(self.client.get("/health").json(), baseline)

    def test_missing_speech_at_startup_preserves_handwriting_state(self):
        baseline = self.client.get("/health").json()
        unavailable = SpeechRecognizer(DEFAULT_MODEL_DIR / "missing-model-for-test")
        with patch.object(main, "speech", unavailable), patch.object(routes, "speech", unavailable):
            with TestClient(main.app) as client:
                self.assertEqual(client.get("/speech/health").json()["status"], "unavailable")
                self.assertEqual(client.get("/health").json(), baseline)
                from test_api import sample

                response = client.post("/analyze", json=sample())
                expected_status = 200 if baseline["models"]["SINGLE_CHAR"]["ready"] else 503
                self.assertEqual(response.status_code, expected_status, response.text)
                response = client.post("/speech/transcribe", files={"file": ("audio.wav", wav_bytes(), "audio/wav")})
                self.assertEqual(response.status_code, 503, response.text)
                self.assertNotIn("transcript", response.json())
        unavailable.load()
        self.assertEqual(unavailable.load_attempts, 1)

    def test_missing_dependency_does_not_trigger_runtime_reload(self):
        baseline = self.client.get("/health").json()
        recognizer = SpeechRecognizer()
        with patch.dict(sys.modules, {"torch": None}), self.assertLogs("app.speech.loader", level="ERROR"):
            recognizer.load()
        recognizer.load()
        self.assertFalse(recognizer.ready)
        self.assertEqual(recognizer.load_attempts, 1)
        self.assertEqual(self.client.get("/health").json(), baseline)

    def test_disabled_speech_never_loads(self):
        recognizer = SpeechRecognizer(enabled=False)
        recognizer.load()
        self.assertEqual(recognizer.health().status, "disabled")
        self.assertEqual(recognizer.load_attempts, 0)


if __name__ == "__main__":
    unittest.main()
