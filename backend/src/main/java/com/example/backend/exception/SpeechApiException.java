package com.example.backend.exception;

import org.springframework.http.HttpStatus;

/** Machine-readable speech errors, scoped to the reading/speech controllers. */
public class SpeechApiException extends ApiException {
    public SpeechApiException(String message) { super(HttpStatus.SERVICE_UNAVAILABLE, message); }
}
