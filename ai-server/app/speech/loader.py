"""Load only the supplied local checkpoint, once per process; never train."""

import hashlib
import logging
import os
import threading
import time
from pathlib import Path

from .audio import SAMPLE_RATE, DecodedAudio
from .contracts import ErrorDetail, SpeechError, SpeechHealth

LOGGER = logging.getLogger(__name__)
DEFAULT_MODEL_DIR = Path(__file__).resolve().parents[2] / "model/phowhisper-vivos-final-clean"
REQUIRED_FILES = (
    "config.json", "generation_config.json", "model.safetensors",
    "processor_config.json", "tokenizer.json", "tokenizer_config.json",
)


class SpeechRecognizer:
    def __init__(self, model_dir: Path | None = None, enabled: bool | None = None):
        self.model_dir = model_dir or Path(os.environ.get("SPEECH_MODEL_DIR", str(DEFAULT_MODEL_DIR)))
        self.enabled = enabled if enabled is not None else os.environ.get("SPEECH_ENABLED", "true").lower() not in ("false", "0", "no")
        self.device = os.environ.get("SPEECH_DEVICE", "cpu")
        self.load_attempts = 0
        self.model = None
        self.processor = None
        self.sha256 = ""
        self.error = None
        self._load_lock = threading.Lock()
        self._inference_lock = threading.Lock()

    @property
    def ready(self):
        return self.model is not None and self.processor is not None

    def load(self):
        with self._load_lock:
            if self.load_attempts or not self.enabled:
                return
            self.load_attempts += 1
            try:
                missing = [name for name in REQUIRED_FILES if not (self.model_dir / name).is_file()]
                if missing:
                    raise FileNotFoundError("Missing speech artifacts: " + ", ".join(missing))
                import torch
                from transformers import WhisperForConditionalGeneration, WhisperProcessor

                if self.device not in ("cpu", "cuda") or (self.device == "cuda" and not torch.cuda.is_available()):
                    raise ValueError("SPEECH_DEVICE must be cpu or an available cuda device")
                torch.set_num_threads(max(1, min(4, os.cpu_count() or 1)))
                processor = WhisperProcessor.from_pretrained(str(self.model_dir), local_files_only=True)
                model = WhisperForConditionalGeneration.from_pretrained(
                    str(self.model_dir), local_files_only=True, use_safetensors=True,
                    dtype=torch.float32,
                ).to(self.device).eval()
                # The exported generation config also contains old forced decoder IDs.
                # Explicit Vietnamese/transcribe generation must have one source of truth.
                model.generation_config.forced_decoder_ids = None
                with (self.model_dir / "model.safetensors").open("rb") as source:
                    self.sha256 = hashlib.file_digest(source, "sha256").hexdigest()
                self.processor, self.model = processor, model
                self.error = None
            except Exception as exc:
                self.processor = self.model = None
                code = "SPEECH_MODEL_MISSING" if isinstance(exc, FileNotFoundError) else "SPEECH_MODEL_UNAVAILABLE"
                self.error = ErrorDetail(code=code, message="Model giọng nói chưa sẵn sàng. Ba mẹ kiểm tra cấu hình máy chủ nhé.")
                LOGGER.exception("Speech startup failed; handwriting remains independent")

    def health(self) -> SpeechHealth:
        return SpeechHealth(
            status="disabled" if not self.enabled else "ready" if self.ready else "unavailable",
            model=self.model_dir.name, device=self.device, loadAttempts=self.load_attempts, error=self.error,
        )

    def transcribe(self, audio: DecodedAudio) -> tuple[str, float]:
        if not self.ready:
            raise SpeechError("SPEECH_MODEL_UNAVAILABLE", "Model giọng nói chưa sẵn sàng. Bé thử lại sau nhé.", 503)
        if not self._inference_lock.acquire(blocking=False):
            raise SpeechError("SPEECH_BUSY", "Máy chủ đang xử lý bản ghi khác. Bé thử lại sau nhé.", 503)
        started = time.perf_counter()
        try:
            import torch

            inputs = self.processor(audio.samples, sampling_rate=SAMPLE_RATE, return_tensors="pt", return_attention_mask=True)
            inputs = {key: value.to(self.device) for key, value in inputs.items()}
            with torch.inference_mode():
                tokens = self.model.generate(
                    **inputs, language="vietnamese", task="transcribe", return_timestamps=False,
                    do_sample=False, use_cache=True, max_new_tokens=440, max_time=90.0,
                )
            elapsed = (time.perf_counter() - started) * 1000
            if elapsed >= 90000:
                raise SpeechError("SPEECH_TIMEOUT", "Nhận dạng mất quá nhiều thời gian. Bé thử bản ghi ngắn hơn nhé.", 504)
            transcript = self.processor.batch_decode(tokens, skip_special_tokens=True)[0].strip()
            if not transcript:
                raise SpeechError("EMPTY_TRANSCRIPT", "Chưa nhận ra lời đọc. Bé đọc rõ hơn rồi thử lại nhé.")
            return transcript, elapsed
        except SpeechError:
            raise
        except Exception as exc:
            LOGGER.exception("Speech inference failed")
            raise SpeechError("SPEECH_INFERENCE_FAILED", "Chưa nhận dạng được bản ghi. Bé thử lại nhé.", 503) from exc
        finally:
            self._inference_lock.release()


speech = SpeechRecognizer()
