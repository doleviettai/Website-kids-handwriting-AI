package com.example.backend;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.example.backend.dto.StoryDtos.*;
import com.example.backend.entity.*;
import com.example.backend.entity.enums.*;
import com.example.backend.repository.*;
import com.example.backend.service.*;
import java.time.Year;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.ObjectMapper;

/** Real SQL/API authorization and rollback. No invented viewing evidence or browser scores. */
@SpringBootTest(properties="debug=false") @Transactional
class StoryApiTests {
    @Autowired WebApplicationContext context;
    @Autowired UserRepository users;
    @Autowired StudentRepository students;
    @Autowired JwtService jwt;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;
    @Autowired StoryService stories;
    @Autowired StoryCatalog catalog;
    @Autowired ExtendedLearningService existingLearning;
    MockMvc mvc;User parent;Student child;String token;
    @BeforeEach void setup() {
        mvc=MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        parent=user(UserRole.PARENT);child=child(parent,GradeLevel.MAU_GIAO,Year.now().getValue()-5);token=bearer(parent);
    }
    User user(UserRole role) {
        User user=new User();user.setEmail("story-"+UUID.randomUUID()+"@example.test");user.setPasswordHash("test-only");user.setRole(role);return users.saveAndFlush(user);
    }
    Student child(User owner,GradeLevel grade,int birthYear) {
        Student student=new Student();student.setParent(owner);student.setNickname("Kiểm thử Story");student.setGradeLevel(grade);student.setBirthYear((short)birthYear);return students.saveAndFlush(student);
    }
    String bearer(User user){return "Bearer "+jwt.issue(user);}
    Session start(String storyId){return stories.start(parent.getId(),new Start(child.getId(),storyId,UUID.randomUUID().toString(),true,false));}
    @Test void catalogPublishesOnlyReviewedSourcesAndDoesNotExposeAnswerKeys() throws Exception {
        var result=stories.catalog(parent.getId(),child.getId());
        assertThat(result.stories()).hasSize(3).allSatisfy(s->assertThat(s.publicationStatus()).isEqualTo("PUBLISHED"));
        assertThat(catalog.published("ngon-nen-mo").youtubeId()).isEqualTo("H9PUkH9CjIE");
        assertThat(catalog.published("rua-va-tho").preschoolActivities()).hasSize(3);
        assertThat(catalog.published("ga-mai-do").grade1Activities()).hasSize(3);
        mvc.perform(get("/api/stories").param("studentId",child.getId().toString()).header("Authorization",token))
            .andExpect(status().isOk()).andExpect(jsonPath("$.audience").value("PRESCHOOL_OLDER"));
        mvc.perform(get("/api/stories/vit-con-xau-xi").param("studentId",child.getId().toString()).header("Authorization",token)).andExpect(status().isNotFound());
        Session session=start("rua-va-tho");
        String payload=mvc.perform(get("/api/stories/sessions/"+session.id()).header("Authorization",token)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(payload).doesNotContain("correctOptionId").doesNotContain("expectedAnswer");
    }
    @Test void audienceComesFromGradeAndBirthYearAndQuestionsDifferAcrossStories() {
        for(int age:new int[]{3,4,5}) {
            child.setBirthYear((short)(Year.now().getValue()-age));students.saveAndFlush(child);
            var c=stories.catalog(parent.getId(),child.getId());
            assertThat(c.audience()).isEqualTo(age==3?"PRESCHOOL_YOUNG":age==4?"PRESCHOOL_MIDDLE":"PRESCHOOL_OLDER");
            assertThat(start("rua-va-tho").totalQuestions()).isEqualTo(age==3?2:3);
        }
        child.setGradeLevel(GradeLevel.LOP_1);students.saveAndFlush(child);
        Session turtle=start("rua-va-tho"),hen=start("ga-mai-do");
        assertThat(turtle.audience()).isEqualTo("GRADE_1");
        assertThat(turtle.questions().getFirst().id()).isEqualTo("turtle-g1");
        assertThat(hen.questions().getFirst().id()).isEqualTo("hen-g1");
        assertThat(hen.questions()).doesNotContainAnyElementsOf(turtle.questions());
        child.setGradeLevel(GradeLevel.LOP_2);students.saveAndFlush(child);
        assertThat(start("rua-va-tho").totalQuestions()).isZero();
    }
    @Test void viewingConfirmationIsHonestAndPendingActivitiesCannotBeCompleted() throws Exception {
        var session=start("ngon-nen-mo");
        assertThat(session.viewingEvidence()).isEqualTo("SELF_REPORTED");
        assertThat(session.completed()).isFalse();assertThat(session.completedAt()).isNull();
        assertThat(session.totalQuestions()).isZero();
        mvc.perform(post("/api/stories/sessions/"+session.id()+"/answers").header("Authorization",token).contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsString(new Answer(UUID.randomUUID().toString(),0,"anything")))).andExpect(status().isConflict());
        var request=new Start(child.getId(),"ngon-nen-mo",UUID.randomUUID().toString(),false,false);
        mvc.perform(post("/api/stories/sessions").header("Authorization",token).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(request))).andExpect(status().isBadRequest());
    }
    @Test void completeAnswersPersistServerScoreGradeLessonAndReplayIsIdempotent() throws Exception {
        child.setGradeLevel(GradeLevel.LOP_1);students.saveAndFlush(child);
        String requestId=UUID.randomUUID().toString();
        var input=new Start(child.getId(),"rua-va-tho",requestId,true,true);
        Session session=stories.start(parent.getId(),input);
        assertThat(stories.start(parent.getId(),input).id()).isEqualTo(session.id());
        var first=new Answer(UUID.randomUUID().toString(),0,"turtle");
        session=stories.answer(parent.getId(),session.id(),first);
        assertThat(stories.answer(parent.getId(),session.id(),first).answered()).isEqualTo(1);
        mvc.perform(post("/api/stories/sessions/"+session.id()+"/answers").header("Authorization",token).contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsString(new Answer(first.requestId(),0,"hare")))).andExpect(status().isConflict());
        session=stories.answer(parent.getId(),session.id(),new Answer(UUID.randomUUID().toString(),1,"nap"));
        session=stories.answer(parent.getId(),session.id(),new Answer(UUID.randomUUID().toString(),2,"steps"));
        assertThat(session.completed()).isTrue();assertThat(session.correct()).isEqualTo(3);assertThat(session.understood()).hasSize(3);
        assertThat(session.lesson()).contains("Kiên trì");assertThat(session.completedAt()).isNotNull();
        assertThat(session.grade()).isEqualTo("LOP_1");assertThat(session.clientReportedEnded()).isTrue();
        assertThat(stories.history(parent.getId(),child.getId(),0).completedActivities()).isEqualTo(1);
        child.setGradeLevel(GradeLevel.LOP_2);students.saveAndFlush(child);
        assertThat(stories.session(parent.getId(),session.id()).grade()).isEqualTo("LOP_1");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM learning_answers WHERE session_id=?",Integer.class,session.id())).isEqualTo(3);
        assertThat(jdbc.queryForObject("SELECT stars+xp FROM learning_sessions WHERE id=?",Integer.class,session.id())).isZero();
    }
    @Test void wrongAnswersAndInvalidChoicesNeverTrustClientScoreOrAdvanceOutOfOrder() throws Exception {
        var session=start("rua-va-tho");
        mvc.perform(post("/api/stories/sessions/"+session.id()+"/answers").header("Authorization",token).contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsString(new Answer(UUID.randomUUID().toString(),0,"not-an-option")))).andExpect(status().isBadRequest());
        mvc.perform(post("/api/stories/sessions/"+session.id()+"/answers").header("Authorization",token).contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsString(new Answer(UUID.randomUUID().toString(),1,"continue")))).andExpect(status().isConflict());
        var result=stories.answer(parent.getId(),session.id(),new Answer(UUID.randomUUID().toString(),0,"happy"));
        assertThat(result.correct()).isZero();assertThat(result.answered()).isEqualTo(1);assertThat(result.answers().getFirst().correct()).isFalse();
        child.setBirthYear((short)(Year.now().getValue()-3));students.saveAndFlush(child);
        assertThatThrownBy(()->stories.answer(parent.getId(),session.id(),new Answer(UUID.randomUUID().toString(),1,"continue"))).hasMessageContaining("Hồ sơ vừa thay đổi");
    }
    @Test void anotherParentAndUnrelatedTeacherCannotReadOrWriteThisChild() throws Exception {
        var session=start("rua-va-tho");User other=user(UserRole.PARENT),teacher=user(UserRole.TEACHER);
        for(User denied:List.of(other,teacher)) {
            mvc.perform(get("/api/stories/students/"+child.getId()+"/history").header("Authorization",bearer(denied))).andExpect(status().isNotFound());
            mvc.perform(get("/api/stories/sessions/"+session.id()).header("Authorization",bearer(denied))).andExpect(status().isNotFound());
        }
        mvc.perform(post("/api/stories/sessions").header("Authorization",bearer(other)).contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsString(new Start(child.getId(),"rua-va-tho",UUID.randomUUID().toString(),true,false)))).andExpect(status().isNotFound());
        mvc.perform(post("/api/stories/sessions/"+session.id()+"/answers").header("Authorization",bearer(teacher)).contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsString(new Answer(UUID.randomUUID().toString(),0,"sad")))).andExpect(status().isForbidden());
        mvc.perform(get("/api/stories").param("studentId",child.getId().toString())).andExpect(status().isUnauthorized());
    }
    @Test void teacherCanReadOnlyCurrentlyLinkedStudentAndCannotSubmit() throws Exception {
        User teacher=user(UserRole.TEACHER);String name="Story-"+UUID.randomUUID(),code=UUID.randomUUID().toString().substring(0,10);
        jdbc.update("INSERT INTO classrooms (teacher_id,name,school_year,grade_level,join_code) VALUES (?,?,?,'MAU_GIAO',?)",teacher.getId(),name,"2026-2027",code);
        long classroom=jdbc.queryForObject("SELECT id FROM classrooms WHERE name=?",Long.class,name);
        jdbc.update("INSERT INTO classroom_enrollments (classroom_id,student_id,display_name) VALUES (?,?,?)",classroom,child.getId(),"Fixture");
        Session session=start("ga-mai-do");
        mvc.perform(get("/api/stories/students/"+child.getId()+"/history").header("Authorization",bearer(teacher))).andExpect(status().isOk());
        mvc.perform(get("/api/stories/sessions/"+session.id()).header("Authorization",bearer(teacher))).andExpect(status().isOk());
        jdbc.update("DELETE FROM classroom_enrollments WHERE classroom_id=?",classroom);
        mvc.perform(get("/api/stories/sessions/"+session.id()).header("Authorization",bearer(teacher))).andExpect(status().isNotFound());
    }
    @Test void storyLedgerIsExcludedFromOldLearningHistoryAndNewIndexExists() throws Exception {
        var session=start("rua-va-tho");
        assertThat(existingLearning.history(parent.getId(),child.getId(),0).content()).isEmpty();
        mvc.perform(get("/api/learning/sessions/"+session.id()).header("Authorization",token)).andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT COUNT(DISTINCT index_name) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='learning_sessions' AND index_name='ix_learning_story_history'",Integer.class)).isEqualTo(1);
    }
}
