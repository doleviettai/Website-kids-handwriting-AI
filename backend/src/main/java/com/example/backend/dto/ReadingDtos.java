package com.example.backend.dto;

import jakarta.validation.constraints.*;
import java.time.LocalDateTime;
import java.util.List;

public final class ReadingDtos {
    private ReadingDtos() {}
    public record Item(String id, String lessonId, String kind, String text, String uppercase,
            String sampleText, String illustration, List<String> acceptedTexts, int difficulty, String exampleText) {}
    public record Lesson(String id, String title, String description, String category, List<Item> items) {}
    public record Word(String expected, String recognized, String status) {}
    public record SyllableMatch(String expected,String recognized,String status,java.util.Map<String,String> expectedParts,
            java.util.Map<String,String> recognizedParts,int matchingParts,int totalParts,List<String> practiceTips) {}
    public record ReadingMatch(String version,boolean correct,double percentage,int matchingParts,int totalParts,
            String expectedText,int decorativeStars,String encouragement,List<SyllableMatch> syllables,List<String> practiceTips) {}
    public record Comparison(boolean matched, double accuracy, String expectedText, String normalizedExpected,
            String normalizedTranscript, List<Word> words, List<String> matchedWords, List<String> unmatchedWords,
            ReadingMatch readingMatch) {
        public Comparison(boolean matched,double accuracy,String expectedText,String normalizedExpected,String normalizedTranscript,
                List<Word> words,List<String> matchedWords,List<String> unmatchedWords) {
            this(matched,accuracy,expectedText,normalizedExpected,normalizedTranscript,words,matchedWords,unmatchedWords,null);
        }
        public Comparison withReadingMatch(ReadingMatch result) {
            return new Comparison(matched,accuracy,expectedText,normalizedExpected,normalizedTranscript,words,matchedWords,unmatchedWords,result);
        }
    }
    public record Attempt(long id, long studentId, String itemId, String expectedText, String transcript,
            Comparison comparison, double durationSeconds, double processingTimeMs, String model,
            LocalDateTime createdAt, String feedback) {}
    public record RequestState(String status, Attempt attempt) {}
    public record AttemptPage(List<Attempt> content, int page, int totalPages, long totalElements) {}
    public record Progress(String itemId, int attempts, int matchedAttempts, LocalDateTime lastAttemptAt) {}
    public record Day(String date, long attempts, long gameRounds) {}
    public record Badge(String id, String title, String description, boolean earned) {}
    public record Summary(long studentId, long attempts, long matchedAttempts, long unmatchedAttempts,
            long practicedItems, long completedLessons, long gameRounds, long correctGameRounds,
            long completedGames, long stars, long xp, long level, double recordedSeconds, double studySeconds,
            long practicedLetters, long practicedWords, long streakDays, List<Progress> progress,
            List<Day> days, List<Badge> badges, List<String> collectionItemIds) {}
    public record CreateGame(@NotNull @Positive Long studentId, @NotBlank String type, @Min(1) @Max(3) int difficulty) {}
    public record Pair(@NotBlank String leftId, @NotBlank String rightId) {}
    public record ActivityEvent(@NotBlank @Size(max=36) String sessionId,
            @NotNull @Pattern(regexp="START|PULSE|END") String event) {}
    public record ActivityResult(String sessionId, double sessionSeconds, double studySeconds, boolean active) {}
    public record GameAnswer(@NotBlank @Size(max=36) String requestId, @Min(0) @Max(4) int questionIndex,
            @Size(max=80) String selectedItemId, @Size(max=255) String answer,
            @Size(max=6) List<Pair> pairs, @Positive Long readingAttemptId) {}
    public record Question(int index, String mode, String promptText, Item item, List<Item> choices,
            List<String> letters, List<Item> leftItems, List<Item> rightItems) {}
    public record GameSession(String id, long studentId, String type, int difficulty, int totalQuestions,
            int answered, int correct, boolean completed, int stars, int xp, Question question,
            Boolean lastAnswerCorrect, String lastFeedback) {}
}
