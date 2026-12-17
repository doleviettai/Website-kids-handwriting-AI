package com.example.backend.dto;

import jakarta.validation.constraints.*;
import java.time.LocalDateTime;
import java.util.List;

public final class ExtendedLearningDtos {
    private ExtendedLearningDtos() {}
    public record NumberItem(String id,int value,String text,String spokenText,int quantity,String illustration,Long writingItemId,Long writingLessonId) {}
    public record NumberCatalog(String ageBand,int maxNumber,List<NumberItem> items,List<String> activities) {}
    public record Preferences(@NotNull @Pattern(regexp="3-4|5-6|6-7") String ageBand,
            @Min(1) @Max(3) int difficulty,@Min(5) @Max(30) int dailyMinutes) {}
    public record CreateSession(@NotNull @Positive Long studentId,@NotBlank String domain,
            @NotBlank String activityType,@Min(1) @Max(3) int difficulty,
            @NotNull @Pattern(regexp="3-4|5-6|6-7") String ageBand,@NotBlank @Size(max=36) String requestId) {}
    public record Choice(String id,String label,String audioText,String illustration,Integer quantity) {}
    public record Pair(@NotBlank @Size(max=100) String leftId,@NotBlank @Size(max=100) String rightId) {}
    public record Answer(@NotBlank @Size(max=36) String requestId,@Min(0) @Max(4) int questionIndex,
            @Size(max=100) String selectedId,@Size(max=255) String answer,
            @Size(max=8) List<@NotBlank @Size(max=100) String> orderedIds,
            @Size(max=6) List<@jakarta.validation.Valid Pair> pairs,@Positive Long readingAttemptId) {}
    public record MemoryCard(String id,boolean faceUp,boolean matched,String label,String audioText,String illustration) {}
    public record Reveal(@NotBlank @Size(max=36) String requestId,@Min(0) @Max(4) int questionIndex,
            @NotBlank @Size(max=80) String cardId) {}
    public record ActivityDefinition(String id,String title,String description) {}
    public record PhonicsExample(String itemId,String onset,String rhyme,List<String> parts,String initialName,String tone,String rhymeName,String baseSyllable,String completeWord,List<String> spellingSequence) {}
    public record VietnameseCatalog(List<ActivityDefinition> activities,List<PhonicsExample> examples) {}
    public record Question(int index,String type,String promptText,String audioText,String illustration,Integer quantity,
            List<Integer> numbers,String operator,String expression,List<String> parts,String maskedText,
            List<Choice> choices,ReadingDtos.Item readingItem,List<Choice> leftItems,List<Choice> rightItems,List<MemoryCard> memoryCards) {}
    public record Session(String id,long studentId,String domain,String activityType,String ageBand,int difficulty,
            int totalQuestions,int answered,int correct,boolean completed,int stars,int xp,Question question,
            Boolean lastAnswerCorrect,String lastFeedback) {}
    public record DomainSummary(long attempts,long correctAttempts,long practicedItems,long completedSessions) {}
    public record Rewards(long stars,long xp,long level) {}
    public record LearningDay(String date,long numberAnswers,long vietnameseAnswers) {}
    public record LearningProgress(String domain,String itemId,int attempts,int correctAttempts,LocalDateTime lastAttemptAt) {}
    public record Summary(long studentId,DomainSummary numbers,DomainSummary vietnamese,Rewards rewards,
            Preferences preferences,double studySeconds,double recordedSeconds,int dailyActiveMinutes,int recommendedRemainingMinutes,
            List<LearningDay> days,List<LearningProgress> progress) {}
    public record HistoryItem(String id,String domain,String activityType,int answered,int correct,int stars,int xp,LocalDateTime startedAt,LocalDateTime completedAt) {}
    public record History(List<HistoryItem> content,int page,int totalPages,long totalElements) {}
}
