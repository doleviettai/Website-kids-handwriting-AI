package com.example.backend.dto;

import jakarta.validation.constraints.*;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

public final class StoryDtos {
    private StoryDtos() {}
    public record Option(String id,String label,String icon) {}
    public record QuestionPlan(String id,String kind,String prompt,List<Option> options,String correctOptionId,String understanding,String explanation) {}
    public record Question(String id,String kind,String prompt,List<Option> options) {}
    public record Definition(String id,String title,String description,String youtubeId,String thumbnail,String category,
        String summary,String lesson,List<QuestionPlan> preschoolActivities,List<QuestionPlan> grade1Activities,
        String verificationStatus,String publicationStatus,String sourceUrl,Map<String,String> verification) {}
    public record Progress(long confirmedViews,long completedActivities,Integer latestAnswered,Integer latestTotal,LocalDateTime lastCompletedAt) {}
    public record Story(String id,String title,String description,String youtubeId,String thumbnail,String category,
        String summary,String lesson,String verificationStatus,String publicationStatus,String sourceUrl,int activityCount,
        String activityStatus,Progress progress) {}
    public record Catalog(long studentId,String grade,String audience,String audienceLabel,List<Story> stories) {}
    public record Detail(long studentId,String grade,String audience,String audienceLabel,Story story) {}
    public record Start(@NotNull @Positive Long studentId,@NotBlank @Pattern(regexp="[a-z0-9-]{1,40}") String storyId,
        @NotBlank @Size(max=36) String requestId,@NotNull @AssertTrue Boolean confirmed,boolean clientReportedEnded) {}
    public record Answer(@NotBlank @Size(max=36) String requestId,@Min(0) @Max(2) int questionIndex,
        @NotBlank @Size(max=40) String optionId) {}
    public record Plan(List<QuestionPlan> questions) {}
    public record Snapshot(String storyId,String title,String summary,String lesson,String sourceUrl,String grade,String audience,
        String audienceLabel,String activityStatus,String viewingEvidence,boolean clientReportedEnded,LocalDateTime confirmedAt) {}
    public record AnswerResult(String questionId,String optionId,boolean correct,String explanation,String understanding) {}
    public record Session(String id,long studentId,String storyId,String title,String summary,String lesson,String sourceUrl,
        String grade,String audience,String audienceLabel,String viewingEvidence,boolean clientReportedEnded,LocalDateTime confirmedAt,
        String activityStatus,int totalQuestions,int answered,int correct,boolean completed,LocalDateTime completedAt,
        List<Question> questions,List<AnswerResult> answers,List<String> understood,String encouragement) {}
    public record HistoryRow(String id,String storyId,String title,String grade,String audienceLabel,int answered,int totalQuestions,
        int correct,LocalDateTime confirmedAt,LocalDateTime completedAt,String lesson,String viewingEvidence) {}
    public record History(List<HistoryRow> content,int page,int totalPages,long totalElements,long completedActivities) {}
}
