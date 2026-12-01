from typing import Literal

from pydantic import BaseModel, Field


class SpeechError(Exception):
    def __init__(self, code: str, message: str, status_code: int = 422):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


class ErrorDetail(BaseModel):
    code: str
    message: str


class SpeechFailure(BaseModel):
    status: Literal["error"] = "error"
    error: ErrorDetail
    processingTimeMs: float = Field(ge=0)


class TranscriptionResult(BaseModel):
    status: Literal["success"] = "success"
    transcript: str = Field(min_length=1)
    language: Literal["vi"] = "vi"
    durationSeconds: float = Field(gt=0, le=30)
    processingTimeMs: float = Field(ge=0)
    inferenceTimeMs: float = Field(ge=0)
    model: str
    modelSha256: str


class SpeechHealth(BaseModel):
    status: Literal["ready", "unavailable", "disabled"]
    model: str
    sampleRate: Literal[16000] = 16000
    device: str
    loadAttempts: int
    error: ErrorDetail | None = None
