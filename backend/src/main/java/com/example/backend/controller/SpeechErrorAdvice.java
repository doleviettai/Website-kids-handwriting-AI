package com.example.backend.controller;

import com.example.backend.exception.SpeechApiException;
import java.util.Map;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@Order(Ordered.HIGHEST_PRECEDENCE)
@RestControllerAdvice(assignableTypes={ReadingController.class,SpeechController.class})
public class SpeechErrorAdvice {
    @ExceptionHandler(SpeechApiException.class)
    public ResponseEntity<Map<String,Object>> busy(SpeechApiException error) {
        return ResponseEntity.status(503).header("Retry-After","2").body(Map.of(
                "code","SPEECH_BUSY","message",error.getMessage(),"retryAfterSeconds",2));
    }
}
