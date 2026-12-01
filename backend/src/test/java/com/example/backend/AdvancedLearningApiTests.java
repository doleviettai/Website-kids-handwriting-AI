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

@SpringBootTest(properties="debug=false") @Transactional
class AdvancedLearningApiTests {
    @Autowired WebApplicationContext context;
    @Autowired UserRepository users;
    @Autowired StudentRepository students;
    @Autowired JwtService jwt;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;
    @Autowired VietnameseQuestionFactory catalog;
    @Autowired ReadingCatalog reading;
    @Autowired ExtendedLearningService learning;
    MockMvc mvc;User parent;Student child;String token;
    @BeforeEach void setup(){
        mvc=MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        parent=new User();parent.setEmail("advanced-"+UUID.randomUUID()+"@example.test");parent.setPasswordHash("test-only");users.saveAndFlush(parent);
        child=new Student();child.setNickname("Bé khám phá");child.setParent(parent);child.setGradeLevel(GradeLevel.MAU_GIAO);students.saveAndFlush(child);token="Bearer "+jwt.issue(parent);
    }
    @Test void curatedPhonicsHasRealReadingReferencesAndDoesNotClaimAsrScores() throws Exception {
        assertThat(catalog.catalog().activities()).hasSize(8);assertThat(catalog.catalog().examples()).hasSize(18);
        for(var example:catalog.catalog().examples())assertThat(reading.item(example.itemId())).isNotNull();
        var cat=catalog.catalog().examples().stream().filter(e->e.itemId().equals("animal-cat")).findFirst().orElseThrow();assertThat(cat.onset()).isEqualTo("m");assertThat(cat.rhyme()).isEqualTo("eo");assertThat(cat.parts()).contains("huyền","mèo");
        mvc.perform(get("/api/learning/vietnamese").header("Authorization",token)).andExpect(status().isOk()).andExpect(jsonPath("$.activities.length()").value(8));
    }
    @Test void allNonMemoryAdvancedModesAreServerJudgedAndPreserveReadingWritingCounts() {
        long oldReading=jdbc.queryForObject("SELECT COUNT(*) FROM reading_attempts",Long.class),oldWriting=jdbc.queryForObject("SELECT COUNT(*) FROM submissions",Long.class);
        for(String type:List.of("INITIAL_SOUND","RHYME","BLEND","IMAGE_WORD","MISSING_LETTER","MISSING_NUMBER")) {
            Session session=create(type);Plan plan=plan(session.id());
            for(var round:plan.rounds())session=learning.answer(parent.getId(),session.id(),new Answer(UUID.randomUUID().toString(),session.answered(),null,round.expectedAnswer(),null,null,null));
            assertThat(session.correct()).isEqualTo(5);assertThat(session.completed()).isTrue();assertThat(session.stars()).isEqualTo(3);
        }
        var summary=learning.summary(parent.getId(),child.getId());assertThat(summary.vietnamese().attempts()).isEqualTo(30);assertThat(summary.vietnamese().correctAttempts()).isEqualTo(30);assertThat(summary.numbers().attempts()).isZero();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM reading_attempts",Long.class)).isEqualTo(oldReading);assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM submissions",Long.class)).isEqualTo(oldWriting);
    }
    @Test void trueMemoryHidesFacesPersistsMovesAndRewardsOnlyServerSolvedRounds() {
        Session session=create("AUDIO_MEMORY");Plan plan=plan(session.id());
        assertThat(session.question().memoryCards()).allSatisfy(card->{assertThat(card.faceUp()).isFalse();assertThat(card.label()).isNull();assertThat(card.audioText()).isNull();assertThat(card.illustration()).isNull();});
        for(int question=0;question<5;question++) {
            var round=plan.rounds().get(question);
            for(Pair pair:round.expectedPairs()) {
                String request=UUID.randomUUID().toString();Reveal first=new Reveal(request,question,pair.leftId());
                Session opened=learning.reveal(parent.getId(),session.id(),first);
                assertThat(opened.question().memoryCards().stream().filter(MemoryCard::faceUp).count()).isGreaterThanOrEqualTo(1);
                assertThat(learning.reveal(parent.getId(),session.id(),first).answered()).isEqualTo(question);
                session=learning.reveal(parent.getId(),session.id(),new Reveal(UUID.randomUUID().toString(),question,pair.rightId()));
            }
            assertThat(session.answered()).isEqualTo(question+1);
        }
        assertThat(session.completed()).isTrue();assertThat(session.correct()).isEqualTo(5);assertThat(session.stars()).isEqualTo(3);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM learning_answers WHERE session_id=?",Long.class,session.id())).isEqualTo(5);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM learning_memory_moves WHERE session_id=?",Long.class,session.id())).isEqualTo(40);
    }
    @Test void memoryMismatchConcealsPreviousCardsAndCannotBeFakedOrReusedAcrossOwner() throws Exception {
        Session session=create("AUDIO_MEMORY");var round=plan(session.id()).rounds().getFirst();String id=session.id();
        Pair a=round.expectedPairs().get(0),b=round.expectedPairs().get(1);String request=UUID.randomUUID().toString();
        learning.reveal(parent.getId(),id,new Reveal(request,0,a.leftId()));
        assertThatThrownBy(()->learning.reveal(parent.getId(),id,new Reveal(request,0,b.leftId()))).isInstanceOf(com.example.backend.exception.ApiException.class).hasMessageContaining("đã được dùng");
        Session mismatch=learning.reveal(parent.getId(),id,new Reveal(UUID.randomUUID().toString(),0,b.leftId()));assertThat(mismatch.lastAnswerCorrect()).isFalse();assertThat(mismatch.question().memoryCards().stream().filter(MemoryCard::faceUp).count()).isEqualTo(2);
        Session next=learning.reveal(parent.getId(),id,new Reveal(UUID.randomUUID().toString(),0,a.rightId()));assertThat(next.question().memoryCards().stream().filter(MemoryCard::faceUp).count()).isEqualTo(1);
        String other=otherToken();
        mvc.perform(post("/api/learning/sessions/"+id+"/reveal").header("Authorization",other).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(new Reveal(UUID.randomUUID().toString(),0,a.leftId())))).andExpect(status().isNotFound());
        mvc.perform(post("/api/learning/sessions/"+id+"/answers").header("Authorization",token).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(new Answer(UUID.randomUUID().toString(),0,null,"true",null,null,null)))).andExpect(status().isBadRequest());
        mvc.perform(post("/api/learning/sessions/"+id+"/reveal").header("Authorization",token).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(new Reveal(UUID.randomUUID().toString(),0,"made-up-card")))).andExpect(status().isBadRequest());
        assertThat(learning.detail(parent.getId(),id).answered()).isZero();
    }
    @Test void dailyAdvancedChallengeUsesOneServerDayPlanAndValidatesMode() throws Exception {
        Session first=create("DAILY_CHALLENGE"),again=create("DAILY_CHALLENGE");assertThat(again.id()).isEqualTo(first.id());
        assertThat(plan(first.id()).rounds().stream().map(r->r.question().type()).toList()).containsExactly("INITIAL_SOUND","RHYME","BLEND","IMAGE_WORD","MISSING_LETTER");
        mvc.perform(post("/api/learning/sessions").header("Authorization",token).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(new CreateSession(child.getId(),"VIETNAMESE","PRONUNCIATION_SCORE",1,"3-4",UUID.randomUUID().toString())))).andExpect(status().isBadRequest());
    }
    @Test void sharedLearningActivityUsesSameServerTimeWithoutInventingSeconds() throws Exception {
        String session=UUID.randomUUID().toString();String payload=json.writeValueAsString(Map.of("sessionId",session,"event","START","seconds",999999));
        mvc.perform(post("/api/learning/students/"+child.getId()+"/activity").header("Authorization",token).contentType(MediaType.APPLICATION_JSON).content(payload)).andExpect(status().isOk()).andExpect(jsonPath("$.studySeconds").value(0));
        mvc.perform(get("/api/learning/students/"+child.getId()+"/summary").header("Authorization",token)).andExpect(status().isOk()).andExpect(jsonPath("$.studySeconds").value(0)).andExpect(jsonPath("$.rewards.xp").value(0));
    }
    private Session create(String type){return learning.create(parent.getId(),new CreateSession(child.getId(),"VIETNAMESE",type,3,"6-7",UUID.randomUUID().toString()));}
    private Plan plan(String id){return json.readValue(jdbc.queryForObject("SELECT plan_json FROM learning_sessions WHERE id=?",String.class,id),Plan.class);}
    private String otherToken(){User other=new User();other.setEmail("advanced-other-"+UUID.randomUUID()+"@example.test");other.setPasswordHash("test-only");users.saveAndFlush(other);return "Bearer "+jwt.issue(other);}
}
