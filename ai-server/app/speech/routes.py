import logging
import time

from fastapi import APIRouter, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse
from starlette.datastructures import UploadFile
from starlette.exceptions import HTTPException as StarletteHTTPException

from .audio import MAX_AUDIO_BYTES, decode_audio
from .contracts import ErrorDetail, SpeechError, SpeechFailure, SpeechHealth, TranscriptionResult
from .loader import speech

router = APIRouter(prefix="/speech", tags=["speech"])
LOGGER = logging.getLogger(__name__)


def failure(error: SpeechError, started: float | None = None):
    body = SpeechFailure(
        error=ErrorDetail(code=error.code, message=error.message),
        processingTimeMs=round((time.perf_counter() - started) * 1000, 3) if started else 0,
    )
    return JSONResponse(status_code=error.status_code, content=body.model_dump())


@router.get("/health", response_model=SpeechHealth)
def health():
    return speech.health()


@router.post(
    "/transcribe", response_model=TranscriptionResult,
    responses={code: {"model": SpeechFailure} for code in (400, 413, 415, 422, 503, 504)},
    openapi_extra={"requestBody": {"required": True, "content": {"multipart/form-data": {
        "schema": {"type": "object", "required": ["file"], "properties": {
            "file": {"type": "string", "format": "binary"},
        }},
    }}}},
)
async def transcribe(request: Request):
    started = time.perf_counter()
    try:
        if request.headers.get("content-type", "").partition(";")[0].strip().lower() != "multipart/form-data":
            raise SpeechError("INVALID_MULTIPART", "Gửi bản ghi bằng multipart/form-data, trường file.", 415)
        # Parse at request time: missing python-multipart must not prevent the old app from importing.
        async with request.form(max_files=1, max_fields=0, max_part_size=MAX_AUDIO_BYTES) as form:
            upload = form.get("file")
            if not isinstance(upload, UploadFile) or len(form) != 1:
                raise SpeechError("MISSING_AUDIO", "Ba mẹ chọn một file ghi âm ở trường file nhé.", 400)
            data = await upload.read(MAX_AUDIO_BYTES + 1)
            content_type = upload.content_type
        audio = await run_in_threadpool(decode_audio, data, content_type)
        transcript, inference_ms = await run_in_threadpool(speech.transcribe, audio)
        return TranscriptionResult(
            transcript=transcript, durationSeconds=audio.duration,
            processingTimeMs=round((time.perf_counter() - started) * 1000, 3),
            inferenceTimeMs=round(inference_ms, 3), model=speech.model_dir.name, modelSha256=speech.sha256,
        )
    except SpeechError as exc:
        return failure(exc, started)
    except StarletteHTTPException:
        return failure(SpeechError("INVALID_MULTIPART", "Bản ghi tải lên không hợp lệ. Chỉ gửi một file âm thanh.", 400), started)
    except (ImportError, AssertionError):
        return failure(SpeechError("SPEECH_DEPENDENCY_MISSING", "Máy chủ chưa cài đủ thư viện nhận âm thanh.", 503), started)
    except Exception:
        LOGGER.exception("Speech request failed")
        return failure(SpeechError("SPEECH_REQUEST_FAILED", "Chưa xử lý được bản ghi. Bé thử lại sau nhé.", 503), started)
