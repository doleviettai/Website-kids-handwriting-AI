package com.example.backend;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.example.backend.dto.ReadingDtos.*;
import com.example.backend.dto.SpeechDtos.Transcription;
import com.example.backend.entity.*;
import com.example.backend.entity.enums.*;
import com.example.backend.repository.*;
import com.example.backend.service.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.ObjectMapper;

/** Explicit boundary double only: production speech uses real HTTP/PhoWhisper. DB tests roll back. */
@SpringBootTest(properties="debug=false") @Transactional
class ReadingApiTests {
    @Autowired WebApplicationContext context;
    @Autowired UserRepository users;
    @Autowired StudentRepository students;
    @Autowired JwtService jwt;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;
    @Autowired ReadingCatalog catalog;
    @Autowired ReadingComparisonService comparison;
    @Autowired ReadingActivityService activity;
    @MockitoBean SpeechService speech;
    MockMvc mvc;User parent;Student child;String token;
    @BeforeEach void setup() {
        mvc=MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        parent=new User();parent.setEmail("reading-"+UUID.randomUUID()+"@example.test");parent.setPasswordHash("test-only");users.saveAndFlush(parent);
        child=new Student();child.setNickname("Bé đọc thử");child.setParent(parent);child.setGradeLevel(GradeLevel.MAU_GIAO);students.saveAndFlush(child);
        token="Bearer "+jwt.issue(parent);doCallRealMethod().when(speech).validate(any());
    }
    @Test void catalogHasAll29LettersAndVocabWithoutChangingWriting() throws Exception {
        assertThat(catalog.lesson("alphabet").items()).hasSize(29);
        assertThat(catalog.lessons()).hasSize(9);
        assertThat(catalog.items()).hasSize(109);
        assertThat(catalog.lesson("alphabet").items()).allSatisfy(item->assertThat(item.exampleText()).isNotBlank());
        assertThat(catalog.item("letter-a").exampleText()).isEqualTo("áo");
        assertThat(comparison.compare(catalog.item("letter-a"),"áo").matched()).isFalse();
        for(String id:List.of("animal-pig","animal-horse","animal-rabbit","animal-giraffe","animal-bird-generic","fruit-strawberry","fruit-peach","fruit-dragonfruit","object-bowl","object-chopsticks","object-shoes","object-hat","object-bicycle","object-ball","nature-grass","nature-pinecone","nature-rainbow","nature-tree"))assertThat(catalog.item(id)).isNotNull();
        assertThat(catalog.item("letter-aw").acceptedTexts()).containsExactly("ă");
        mvc.perform(get("/api/reading/lessons").header("Authorization",token)).andExpect(status().isOk()).andExpect(jsonPath("$[0].items.length()").value(29));
        mvc.perform(get("/api/reading/lessons")).andExpect(status().isUnauthorized());
    }
    @Test void persistsServerOwnedComparisonAndIdempotencyWithoutWritingAttempt() throws Exception {
        long writing=jdbc.queryForObject("SELECT COUNT(*) FROM submissions",Long.class);
        when(speech.transcribe(any())).thenReturn(recognized("  MÈO! "));
        String request=UUID.randomUUID().toString();Attempt first=submit("animal-cat",request,"boundary-only");
        assertThat(first.comparison().matched()).isTrue();assertThat(first.expectedText()).isEqualTo("mèo");
        Attempt retry=submit("animal-cat",request,"boundary-only");assertThat(retry.id()).isEqualTo(first.id());verify(speech,times(1)).transcribe(any());
        mvc.perform(multipart("/api/reading/attempts").file(audio("changed")).param("studentId",child.getId().toString()).param("itemId","animal-cat").param("requestId",request).header("Authorization",token)).andExpect(status().isConflict());
        mvc.perform(get("/api/reading/students/"+child.getId()+"/summary").header("Authorization",token)).andExpect(status().isOk()).andExpect(jsonPath("$.attempts").value(1)).andExpect(jsonPath("$.recordedSeconds").value(1.2)).andExpect(jsonPath("$.practicedWords").value(1)).andExpect(jsonPath("$.stars").value(0));
        mvc.perform(get("/api/reading/students/"+child.getId()+"/history").header("Authorization",token)).andExpect(status().isOk()).andExpect(jsonPath("$.content[0].id").value(first.id()));
        mvc.perform(delete("/api/students/"+child.getId()).header("Authorization",token)).andExpect(status().isConflict());
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM submissions",Long.class)).isEqualTo(writing);
    }
    @Test void protectsOwnershipRejectsMalformedAndNeverWritesOnAiFailure() throws Exception {
        User other=new User();other.setEmail("other-reading-"+UUID.randomUUID()+"@example.test");other.setPasswordHash("test-only");users.saveAndFlush(other);
        mvc.perform(multipart("/api/reading/attempts").file(audio("fixture")).param("studentId",child.getId().toString()).param("itemId","animal-cat").param("requestId",UUID.randomUUID().toString()).header("Authorization","Bearer "+jwt.issue(other))).andExpect(status().isNotFound());
        verifyNoInteractions(speech);
        when(speech.transcribe(any())).thenThrow(new com.example.backend.exception.ApiException(org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,"AI unavailable"));
        mvc.perform(multipart("/api/reading/attempts").file(audio("fixture")).param("studentId",child.getId().toString()).param("itemId","animal-cat").param("requestId",UUID.randomUUID().toString()).header("Authorization",token)).andExpect(status().isServiceUnavailable());
        doReturn(new Transcription("success","mèo","vi",1,1,1,"bad/internal/path","not-hash")).when(speech).transcribe(any());
        mvc.perform(multipart("/api/reading/attempts").file(audio("fixture")).param("studentId",child.getId().toString()).param("itemId","animal-cat").param("requestId",UUID.randomUUID().toString()).header("Authorization",token)).andExpect(status().isBadGateway());
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM reading_attempts WHERE student_id=?",Long.class,child.getId())).isZero();
        mvc.perform(get("/api/reading/students/"+child.getId()+"/summary").header("Authorization","Bearer "+jwt.issue(other))).andExpect(status().isNotFound());
    }
    @Test void alignsMissingExtraSubstitutedTokensAndPreservesVietnameseTones() {
        Item sentence=catalog.item("sentence-family");
        assertThat(comparison.compare(sentence,"BE\u0301 yêu ba mẹ!").matched()).isTrue();
        assertThat(comparison.compare(sentence,"bé yêu mẹ").words()).anyMatch(w->w.status().equals("MISSING"));
        assertThat(comparison.compare(sentence,"bé rất yêu ba mẹ").words()).anyMatch(w->w.status().equals("EXTRA"));
        assertThat(comparison.compare(catalog.item("animal-cat"),"meo").matched()).isFalse();
        assertThat(comparison.compare(catalog.item("letter-aw"),"á").matched()).isFalse();
        assertThatThrownBy(()->comparison.compare(sentence," ... ")).isInstanceOf(com.example.backend.exception.ApiException.class);
    }
    @Test void verifiesGameAnswersAndAwardsOnlyOnceOnCompletion() throws Exception {
        GameSession game=createGame("LISTEN_CHOOSE");
        for(int i=0;i<5;i++) {
            String requestId=UUID.randomUUID().toString();String content=json.writeValueAsString(Map.of("requestId",requestId,"questionIndex",i,"selectedItemId",game.question().item().id()));
            String result=mvc.perform(post("/api/reading/games/"+game.id()+"/answers").header("Authorization",token).contentType(MediaType.APPLICATION_JSON).content(content)).andExpect(status().isOk()).andExpect(jsonPath("$.lastAnswerCorrect").value(true)).andReturn().getResponse().getContentAsString();
            game=json.readValue(result,GameSession.class);
            mvc.perform(post("/api/reading/games/"+game.id()+"/answers").header("Authorization",token).contentType(MediaType.APPLICATION_JSON).content(content)).andExpect(status().isOk()).andExpect(jsonPath("$.answered").value(i+1));
        }
        assertThat(game.completed()).isTrue();assertThat(game.correct()).isEqualTo(5);assertThat(game.stars()).isEqualTo(3);assertThat(game.xp()).isEqualTo(30);
        mvc.perform(get("/api/reading/students/"+child.getId()+"/summary").header("Authorization",token)).andExpect(status().isOk()).andExpect(jsonPath("$.gameRounds").value(5)).andExpect(jsonPath("$.completedGames").value(1)).andExpect(jsonPath("$.stars").value(3));
    }
    @Test void voiceGameRequiresNewOwnedMatchingAttemptAndRefusesFabricatedEvidence() throws Exception {
        GameSession game=createGame("PICTURE_READ");
        mvc.perform(post("/api/reading/games/"+game.id()+"/answers").header("Authorization",token).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("requestId",UUID.randomUUID().toString(),"questionIndex",0,"readingAttemptId",999999999)))).andExpect(status().isBadRequest());
        when(speech.transcribe(any())).thenReturn(recognized(game.question().item().sampleText()));
        Attempt attempt=submit(game.question().item().id(),UUID.randomUUID().toString(),"voice-boundary-only");
        mvc.perform(post("/api/reading/games/"+game.id()+"/answers").header("Authorization",token).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("requestId",UUID.randomUUID().toString(),"questionIndex",0,"readingAttemptId",attempt.id())))).andExpect(status().isOk()).andExpect(jsonPath("$.lastAnswerCorrect").value(true));
    }
    @Test void everyNonVoiceGameChecksItsAnswerOnServer() throws Exception {
        for(String type:List.of("LISTEN_CHOOSE","FIND_LETTER","SPELL_WORD","SECRET","MATCH_PAIRS")) {
            GameSession game=createGame(type);Map<String,Object> payload=new HashMap<>();payload.put("requestId",UUID.randomUUID().toString());payload.put("questionIndex",0);
            if(type.equals("FIND_LETTER"))payload.put("answer",game.question().item().text().substring(0,1));
            else if(type.equals("SPELL_WORD"))payload.put("answer",game.question().item().text());
            else if(type.equals("MATCH_PAIRS"))payload.put("pairs",game.question().leftItems().stream().map(i->Map.of("leftId",i.id(),"rightId",i.id())).toList());
            else payload.put("selectedItemId",game.question().item().id());
            mvc.perform(post("/api/reading/games/"+game.id()+"/answers").header("Authorization",token).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(payload))).andExpect(status().isOk()).andExpect(jsonPath("$.lastAnswerCorrect").value(true));
        }
    }
    @Test void serverMeasuresActivityCapsLongGapsAndKeepsStartAndEndIdempotent() throws Exception {
        String id=UUID.randomUUID().toString();
        mvc.perform(post("/api/reading/students/"+child.getId()+"/activity").header("Authorization",token).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("sessionId",id,"event","START","seconds",999999)))).andExpect(status().isOk()).andExpect(jsonPath("$.sessionSeconds").value(0));
        ActivityResult start=activity.record(parent.getId(),child.getId(),new ActivityEvent(id,"START"));
        assertThat(start.sessionSeconds()).isZero();assertThat(start.active()).isTrue();
        var now=java.time.LocalDateTime.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh"));
        jdbc.update("UPDATE reading_activity_sessions SET last_seen_at=? WHERE id=?",java.sql.Timestamp.valueOf(now.minusSeconds(2)),id);
        ActivityResult pulse=activity.record(parent.getId(),child.getId(),new ActivityEvent(id,"PULSE"));
        assertThat(pulse.sessionSeconds()).isBetween(1.9,3.5);
        assertThat(activity.record(parent.getId(),child.getId(),new ActivityEvent(id,"START")).sessionSeconds()).isEqualTo(pulse.sessionSeconds());
        jdbc.update("UPDATE reading_activity_sessions SET last_seen_at=?,credited_until_at=NULL WHERE id=?",java.sql.Timestamp.valueOf(now.minusMinutes(5)),id);
        ActivityResult end=activity.record(parent.getId(),child.getId(),new ActivityEvent(id,"END"));
        assertThat(end.sessionSeconds()-pulse.sessionSeconds()).isCloseTo(30,within(0.002));assertThat(end.active()).isFalse();
        assertThat(activity.record(parent.getId(),child.getId(),new ActivityEvent(id,"END"))).isEqualTo(end);
        assertThat(activity.record(parent.getId(),child.getId(),new ActivityEvent(id,"PULSE"))).isEqualTo(end);
        mvc.perform(get("/api/reading/students/"+child.getId()+"/summary").header("Authorization",token)).andExpect(status().isOk()).andExpect(jsonPath("$.studySeconds").value(end.studySeconds())).andExpect(jsonPath("$.recordedSeconds").value(0)).andExpect(jsonPath("$.xp").value(0)).andExpect(jsonPath("$.attempts").value(0));
    }
    @Test void activityProtectsOwnershipAndAvoidsOverlappingTabsInflatingTime() throws Exception {
        String first=UUID.randomUUID().toString(),second=UUID.randomUUID().toString();
        activity.record(parent.getId(),child.getId(),new ActivityEvent(first,"START"));activity.record(parent.getId(),child.getId(),new ActivityEvent(second,"START"));
        var from=java.time.LocalDateTime.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).minusSeconds(5);
        jdbc.update("UPDATE reading_activity_sessions SET last_seen_at=? WHERE student_id=?",java.sql.Timestamp.valueOf(from),child.getId());
        ActivityResult one=activity.record(parent.getId(),child.getId(),new ActivityEvent(first,"PULSE"));
        ActivityResult two=activity.record(parent.getId(),child.getId(),new ActivityEvent(second,"PULSE"));
        assertThat(one.studySeconds()).isBetween(4.9,6.5);assertThat(two.studySeconds()).isBetween(one.studySeconds(),one.studySeconds()+1.0);
        User other=new User();other.setEmail("activity-other-"+UUID.randomUUID()+"@example.test");other.setPasswordHash("test-only");users.saveAndFlush(other);
        mvc.perform(post("/api/reading/students/"+child.getId()+"/activity").header("Authorization","Bearer "+jwt.issue(other)).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("sessionId",first,"event","PULSE")))).andExpect(status().isNotFound());
        mvc.perform(post("/api/reading/students/"+child.getId()+"/activity").header("Authorization",token).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("sessionId",first,"event","INFLATE","seconds",999999)))).andExpect(status().isBadRequest());
    }
    private Attempt submit(String item,String request,String bytes) throws Exception {
        String body=mvc.perform(multipart("/api/reading/attempts").file(audio(bytes)).param("studentId",child.getId().toString()).param("itemId",item).param("requestId",request).param("expectedText","injected client answer ignored").header("Authorization",token)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();return json.readValue(body,Attempt.class);
    }
    private GameSession createGame(String type) throws Exception {
        String body=mvc.perform(post("/api/reading/games").header("Authorization",token).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("studentId",child.getId(),"type",type,"difficulty",1)))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();return json.readValue(body,GameSession.class);
    }
    private Transcription recognized(String text){return new Transcription("success",text,"vi",1.2,20,15,"test-boundary-model","a".repeat(64));}
    private MockMultipartFile audio(String value){return new MockMultipartFile("file","recording.wav","audio/wav",value.getBytes(StandardCharsets.UTF_8));}
}
