package com.example.backend.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Lazy;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

@Service
public class HomeworkPreGradeService {
    private static final Logger log = LoggerFactory.getLogger(HomeworkPreGradeService.class);

    private final HomeworkService homeworkService;

    public HomeworkPreGradeService(@Lazy HomeworkService homeworkService) {
        this.homeworkService = homeworkService;
    }

    @Async("homeworkPreGradeExecutor")
    public void preGradeAsync(long batchId, long enrollmentId) {
        try {
            homeworkService.preGradeDraftIfEligible(batchId, enrollmentId);
        } catch (Exception ex) {
            log.warn("Background AI pre-grade skipped for batch={} enrollment={}: {}",
                    batchId, enrollmentId, ex.getMessage());
        }
    }
}
