package com.example.backend.service;

import com.example.backend.dto.StoryDtos.*;
import com.example.backend.entity.Student;
import com.example.backend.entity.enums.GradeLevel;
import com.example.backend.exception.ApiException;
import java.io.IOException;
import java.time.LocalDate;
import java.util.*;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

/** Reviewed public learning material. Answer keys never leave this server resource. */
@Service
public class StoryCatalog {
    private final List<Definition> definitions;
    public StoryCatalog(ObjectMapper json) throws IOException {
        try(var input=new ClassPathResource("stories/catalog.json").getInputStream()) {
            definitions=List.of(json.readValue(input,Definition[].class));
        }
        Set<String> ids=new HashSet<>(),videos=new HashSet<>();
        for(var story:definitions) {
            if(!story.id().matches("[a-z0-9-]{1,40}")||!ids.add(story.id())
                    ||!story.youtubeId().matches("[A-Za-z0-9_-]{11}")||!videos.add(story.youtubeId())
                    ||!story.sourceUrl().equals("https://www.youtube.com/watch?v="+story.youtubeId())
                    ||!story.thumbnail().equals("https://i.ytimg.com/vi/"+story.youtubeId()+"/hqdefault.jpg"))
                throw new IllegalStateException("Invalid/duplicate Story source: "+story.id());
            if(story.publicationStatus().equals("PUBLISHED")&&!Set.of("VIDEO_VERIFIED","CONTENT_VERIFIED").contains(story.verificationStatus()))
                throw new IllegalStateException("Unverified Story cannot be published");
            if(story.verificationStatus().equals("CONTENT_VERIFIED")) {
                if(story.verification()==null||!story.verification().containsKey("contentSource")||story.lesson().isBlank()||story.summary().isBlank())
                    throw new IllegalStateException("Story content needs evidence");
                validate(story.preschoolActivities());validate(story.grade1Activities());
            } else if(!story.preschoolActivities().isEmpty()||!story.grade1Activities().isEmpty())
                throw new IllegalStateException("Unreviewed activities must stay empty");
        }
    }
    private void validate(List<QuestionPlan> questions) {
        if(questions.size()<2||questions.size()>3)throw new IllegalStateException("Story needs 2–3 reviewed questions per grade");
        Set<String> ids=new HashSet<>();
        for(var q:questions) {
            var options=q.options().stream().map(Option::id).toList();
            if(!ids.add(q.id())||q.prompt().isBlank()||options.size()<2||options.size()>4
                    ||new HashSet<>(options).size()!=options.size()||!options.contains(q.correctOptionId())
                    ||q.understanding().isBlank()||q.explanation().isBlank())
                throw new IllegalStateException("Invalid Story activity");
        }
    }
    public List<Definition> published(){return definitions.stream().filter(s->s.publicationStatus().equals("PUBLISHED")).toList();}
    public Definition published(String id){return published().stream().filter(s->s.id().equals(id)).findFirst()
        .orElseThrow(()->new ApiException(HttpStatus.NOT_FOUND,"Chưa tìm thấy câu chuyện đã xuất bản."));}
    public String audience(Student student,LocalDate today) {
        if(student.getGradeLevel()==GradeLevel.LOP_1)return "GRADE_1";
        if(student.getGradeLevel()!=GradeLevel.MAU_GIAO)return "UNSUPPORTED";
        if(student.getBirthYear()==null)return "PRESCHOOL_UNSPECIFIED";
        int age=today.getYear()-student.getBirthYear();
        return age<=3?"PRESCHOOL_YOUNG":age==4?"PRESCHOOL_MIDDLE":"PRESCHOOL_OLDER";
    }
    public String audienceLabel(String band) {
        return switch(band) {
            case "GRADE_1" -> "Lớp 1";
            case "PRESCHOOL_YOUNG" -> "Mẫu giáo bé";
            case "PRESCHOOL_MIDDLE" -> "Mẫu giáo nhỡ";
            case "PRESCHOOL_OLDER" -> "Mẫu giáo lớn";
            case "PRESCHOOL_UNSPECIFIED" -> "Mầm non · chưa có năm sinh";
            default -> "Chưa có hoạt động cho cấp học này";
        };
    }
    public List<QuestionPlan> activities(Definition story,String band) {
        if(!story.verificationStatus().equals("CONTENT_VERIFIED"))return List.of();
        if(band.equals("GRADE_1"))return story.grade1Activities();
        if(band.startsWith("PRESCHOOL"))return story.preschoolActivities().stream()
            .limit(band.equals("PRESCHOOL_YOUNG")||band.equals("PRESCHOOL_UNSPECIFIED")?2:3).toList();
        return List.of();
    }
    public String activityStatus(Definition story,String band) {
        if(band.equals("UNSUPPORTED"))return "GRADE_NOT_SUPPORTED";
        return story.verificationStatus().equals("CONTENT_VERIFIED")?"AVAILABLE":"CONTENT_PENDING";
    }
}
