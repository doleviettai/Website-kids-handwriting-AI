package com.example.backend.controller;

import com.example.backend.service.SpeechService;
import com.example.backend.dto.SpeechDtos.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/speech")
public class SpeechController {
    private final SpeechService speech;

    @GetMapping("/health")
    public SpeechHealth health() {
        return speech.health();
    }

    @PostMapping(value = "/transcribe", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Transcription transcribe(@AuthenticationPrincipal Jwt jwt,
            @RequestPart("file") MultipartFile file) {
        // The endpoint is protected by SecurityConfig; keeping Jwt in the signature makes
        // the ownership boundary explicit for the next persistence stage.
        return speech.transcribe(file);
    }
}
