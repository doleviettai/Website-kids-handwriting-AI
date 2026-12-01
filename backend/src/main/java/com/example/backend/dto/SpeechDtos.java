package com.example.backend.dto;

public final class SpeechDtos {
    private SpeechDtos() {}
    public record ErrorDetail(String code, String message) {}
    public record SpeechHealth(String status, String model, Integer sampleRate,
            String device, Integer loadAttempts, ErrorDetail error) {}
    public record Transcription(String status, String transcript, String language, double durationSeconds,
            double processingTimeMs, double inferenceTimeMs, String model, String modelSha256) {}
}
