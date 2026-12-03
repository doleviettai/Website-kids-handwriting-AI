package com.example.backend.service;

import java.util.List;
import java.util.Map;

public interface HomeworkAiClient {
    record ImagePart(String filename, String contentType, byte[] bytes) {}

    Map<String, Object> gradeHomework(
            List<ImagePart> images,
            String gradeLevel,
            String expectedText,
            String contentMode,
            String essayPrompt
    );
}
