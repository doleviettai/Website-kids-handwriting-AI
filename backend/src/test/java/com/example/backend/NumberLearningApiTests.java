package com.example.backend;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.example.backend.dto.ExtendedLearningDtos.*;
import com.example.backend.entity.*;
import com.example.backend.entity.enums.*;
import com.example.backend.repository.*;
import com.example.backend.service.*;
import com.example.backend.service.NumberQuestionFactory.Plan;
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

/** Real database / server judgement, no AI or invented activity completion. All fixtures roll back. */
@SpringBootTest(properties="debug=false") @Transactional
class NumberLearningApiTests {
    @Autowired WebApplicationContext context;
    @Autowired UserRepository users;
    @Autowired StudentRepository students;
    @Autowired WritingItemRepository writingItems;
    @Autowired JwtService jwt;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;
    @Autowired NumberLearningCatalog catalog;
    @Autowired NumberQuestionFactory questions;
    @Autowired ExtendedLearningService learning;
    MockMvc mvc;User parent;Student child;String token;
    @BeforeEach void setup(){
        mvc=MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        parent=new User();parent.setEmail("numbers-"+UUID.randomUUID()+"@example.test");parent.setPasswordHash("test-only");users.saveAndFlush(parent);
        child=new Student();child.setNickname("Bé học số");child.setParent(parent);child.setGradeLevel(GradeLevel.MAU_GIAO);students.saveAndFlush(child);token="Bearer "+jwt.issue(parent);
    }
    @Test void catalogCoversExactRangeSpokenVietnameseAndOnlyRealSingleDigitWriting() throws Exception {
        assertThat(catalog.catalog("3-4").items()).hasSize(11);assertThat(catalog.catalog("5-6").items()).hasSize(21);assertThat(catalog.catalog("6-7").items()).hasSize(101);
        assertThat(catalog.spoken(0)).isEqualTo("không");assertThat(catalog.spoken(10)).isEqualTo("mười");assertThat(catalog.spoken(15)).isEqualTo("mười lăm");assertThat(catalog.spoken(21)).isEqualTo("hai mươi mốt");assertThat(catalog.spoken(24)).isEqualTo("hai mươi tư");assertThat(catalog.spoken(25)).isEqualTo("hai mươi lăm");assertThat(catalog.spoken(100)).isEqualTo("một trăm");
        for(var item:catalog.catalog("6-7").items()) {
            if(item.value()>9)assertThat(item.writingItemId()).isNull();
            if(item.writingItemId()!=null){var writing=writingItems.findById(item.writingItemId()).orElseThrow();assertThat(writing.getItemType()).isEqualTo(ItemType.DIGIT);assertThat(writing.getTextValue()).isEqualTo(item.text());}
        }
        mvc.perform(get("/api/learning/numbers?ageBand=6-7").header("Authorization",token)).andExpect(status().isOk()).andExpect(jsonPath("$.maxNumber").value(100)).andExpect(jsonPath("$.items.length()").value(101));
        mvc.perform(get("/api/learning/numbers?ageBand=8-9").header("Authorization",token)).andExpect(status().isBadRequest());
    }
    @Test void generatedQuestionsRespectAgeCapsAndArithmeticWithinTen() {
        for(String age:List.of("3-4","5-6","6-7"))for(int difficulty=1;difficulty<=3;difficulty++)for(String type:catalog.activities(age))for(int seed=0;seed<12;seed++) {
            Plan plan=questions.create(type,age,difficulty,new Random(seed));assertThat(plan.rounds()).hasSize(5);
            int cap=catalog.maximum(age);
            for(var round:plan.rounds()) {
                Question q=round.question();assertThat(q.numbers().stream().filter(Objects::nonNull)).allMatch(n->n>=0&&n<=cap);
                if(q.quantity()!=null)assertThat(q.quantity()).isBetween(0,cap);
                if(type.equals("ADD")||type.equals("SUB")){assertThat(Integer.parseInt(round.expectedAnswer())).isBetween(0,10);assertThat(q.numbers()).allMatch(n->n>=0&&n<=10);}
            }
        }
    }
    @Test void parentPreferencesPersistAndCannotBeReadOrChangedAcrossFamilies() throws Exception {
        Preferences settings=new Preferences("6-7",3,15);String body=json.writeValueAsString(settings);
        mvc.perform(put("/api/learning/students/"+child.getId()+"/preferences").header("Authorization",token).contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isOk()).andExpect(jsonPath("$.dailyMinutes").value(15));
        mvc.perform(get("/api/learning/students/"+child.getId()+"/preferences").header("Authorization",token)).andExpect(status().isOk()).andExpect(jsonPath("$.ageBand").value("6-7"));
        String other=otherToken();
        mvc.perform(get("/api/learning/students/"+child.getId()+"/preferences").header("Authorization",other)).andExpect(status().isNotFound());
        mvc.perform(put("/api/learning/students/"+child.getId()+"/preferences").header("Authorization",other).contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isNotFound());
        mvc.perform(put("/api/learning/students/"+child.getId()+"/preferences").header("Authorization",token).contentType(MediaType.APPLICATION_JSON).content("{\"ageBand\":\"3-4\",\"difficulty\":4,\"dailyMinutes\":999}")).andExpect(status().isBadRequest());
    }
    @Test void allNumberActivitiesUseRealServerAnswerAndIdempotencyWithoutTouchingWriting() throws Exception {
        long writing=jdbc.queryForObject("SELECT COUNT(*) FROM submissions",Long.class);
        for(String type:NumberLearningCatalog.ACTIVITIES) {
            String requestId=UUID.randomUUID().toString();CreateSession create=new CreateSession(child.getId(),"NUMBERS",type,3,"6-7",requestId);
            Session session=learning.create(parent.getId(),create);assertThat(learning.create(parent.getId(),create).id()).isEqualTo(session.id());
            var plan=json.readValue(jdbc.queryForObject("SELECT plan_json FROM learning_sessions WHERE id=?",String.class,session.id()),Plan.class);
            for(var round:plan.rounds()) {
                String request=UUID.randomUUID().toString();
                Answer answer=new Answer(request,session.answered(),null,round.expectedAnswer(),round.expectedOrder(),round.expectedPairs(),null);
                session=learning.answer(parent.getId(),session.id(),answer);assertThat(session.lastAnswerCorrect()).isTrue();
                assertThat(learning.answer(parent.getId(),session.id(),answer).answered()).isEqualTo(session.answered());
            }
            assertThat(session.completed()).isTrue();assertThat(session.stars()).isEqualTo(3);assertThat(session.xp()).isEqualTo(30);
        }
        var summary=learning.summary(parent.getId(),child.getId());assertThat(summary.numbers().attempts()).isEqualTo(45);assertThat(summary.numbers().correctAttempts()).isEqualTo(45);assertThat(summary.numbers().completedSessions()).isEqualTo(9);assertThat(summary.rewards().stars()).isEqualTo(27);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM submissions",Long.class)).isEqualTo(writing);
        mvc.perform(delete("/api/students/"+child.getId()).header("Authorization",token)).andExpect(status().isConflict());
    }
    @Test void badPayloadWrongAnswersAndCrossOwnerNeverBecomeFakeSuccess() throws Exception {
        Session session=learning.create(parent.getId(),new CreateSession(child.getId(),"NUMBERS","COUNT",1,"3-4",UUID.randomUUID().toString()));
        mvc.perform(get("/api/learning/sessions/"+session.id()).header("Authorization",otherToken())).andExpect(status().isNotFound());
        String request=UUID.randomUUID().toString();
        String payload=json.writeValueAsString(Map.of("requestId",request,"questionIndex",0,"selectedId","number-999","isCorrect",true,"stars",999));
        mvc.perform(post("/api/learning/sessions/"+session.id()+"/answers").header("Authorization",token).contentType(MediaType.APPLICATION_JSON).content(payload)).andExpect(status().isBadRequest());
        assertThat(learning.detail(parent.getId(),session.id()).answered()).isZero();
        Answer wrong=new Answer(request,0,null,"100",null,null,null);Session result=learning.answer(parent.getId(),session.id(),wrong);
        assertThat(result.lastAnswerCorrect()).isFalse();assertThat(result.correct()).isZero();assertThat(result.stars()).isZero();assertThat(result.xp()).isZero();
        String sessionId=session.id();assertThatThrownBy(()->learning.answer(parent.getId(),sessionId,new Answer(request,0,null,"0",null,null,null))).isInstanceOf(com.example.backend.exception.ApiException.class).hasMessageContaining("đã được dùng");
        mvc.perform(post("/api/learning/sessions").header("Authorization",token).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("studentId",child.getId(),"domain","NUMBERS","activityType","TRACE","difficulty",1,"ageBand","3-4","requestId",UUID.randomUUID().toString())))).andExpect(status().isBadRequest());
    }
    @Test void dailyChallengeIsOneRealPlanPerServerDateAndSummaryUsesMeasuredTime() throws Exception {
        var settings=new Preferences("5-6",2,15);learning.preferences(parent.getId(),child.getId(),settings);
        Session first=learning.create(parent.getId(),new CreateSession(child.getId(),"NUMBERS","DAILY_CHALLENGE",2,"5-6",UUID.randomUUID().toString()));
        Session retry=learning.create(parent.getId(),new CreateSession(child.getId(),"NUMBERS","DAILY_CHALLENGE",2,"5-6",UUID.randomUUID().toString()));assertThat(retry.id()).isEqualTo(first.id());
        assertThat(first.question().type()).isEqualTo("COUNT");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM learning_sessions WHERE student_id=? AND daily_date=CURRENT_DATE",Long.class,child.getId())).isEqualTo(1);
        var summary=learning.summary(parent.getId(),child.getId());assertThat(summary.recommendedRemainingMinutes()).isEqualTo(15);assertThat(summary.dailyActiveMinutes()).isZero();assertThat(summary.numbers().attempts()).isZero();
        mvc.perform(get("/api/learning/students/"+child.getId()+"/history").header("Authorization",token)).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1));
    }
    @Test void ageGroupsExposeAndEnforceActivitiesAndDailyPlansWithoutChangingSavedSessions() throws Exception {
        assertThat(catalog.catalog("3-4").activities()).containsExactly("COUNT","LISTEN","DAILY_CHALLENGE");
        assertThat(catalog.catalog("5-6").activities()).containsExactly("COUNT","LISTEN","MATCH","COMPARE","MISSING_NUMBER","DAILY_CHALLENGE");
        assertThat(catalog.catalog("6-7").activities()).containsAll(NumberLearningCatalog.ACTIVITIES);
        for(String type:List.of("ADD","SUB","ORDER_ASC","ORDER_DESC","MATCH","COMPARE","MISSING_NUMBER")) {
            mvc.perform(post("/api/learning/sessions").header("Authorization",token).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(new CreateSession(child.getId(),"NUMBERS",type,1,"3-4",UUID.randomUUID().toString())))).andExpect(status().isBadRequest());
        }
        for(String type:List.of("ADD","SUB","ORDER_ASC","ORDER_DESC")) {
            mvc.perform(post("/api/learning/sessions").header("Authorization",token).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(new CreateSession(child.getId(),"NUMBERS",type,2,"5-6",UUID.randomUUID().toString())))).andExpect(status().isBadRequest());
        }
        for(String band:List.of("3-4","5-6","6-7")) {
            var daily=questions.create("DAILY_CHALLENGE",band,3,new Random(123));
            assertThat(daily.rounds().stream().map(r->r.question().type())).allMatch(type->catalog.activities(band).contains(type));
            assertThat(daily.rounds().stream().map(r->r.question().illustration()).distinct().toList()).containsExactly("apple","cat","flower","bag");
            if(band.equals("3-4"))assertThat(daily.rounds().stream().map(r->r.question().type()).toList()).containsExactly("COUNT","LISTEN","COUNT","LISTEN","COUNT");
            if(band.equals("5-6"))assertThat(daily.rounds().stream().map(r->r.question().type()).toList()).containsExactly("COUNT","LISTEN","MATCH","COMPARE","MISSING_NUMBER");
        }
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM learning_sessions WHERE student_id=?",Long.class,child.getId())).isZero();
    }
    private String otherToken(){User other=new User();other.setEmail("number-other-"+UUID.randomUUID()+"@example.test");other.setPasswordHash("test-only");users.saveAndFlush(other);return "Bearer "+jwt.issue(other);}
}
