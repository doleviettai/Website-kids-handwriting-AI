package com.example.backend.service;

import com.example.backend.dto.ExtendedLearningDtos.*;
import com.example.backend.exception.ApiException;
import com.example.backend.repository.StudentRepository;
import com.example.backend.service.NumberQuestionFactory.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.sql.Timestamp;
import java.time.*;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@Service @RequiredArgsConstructor
public class ExtendedLearningService {
    private static final ZoneId ZONE=ZoneId.of("Asia/Ho_Chi_Minh");
    private final StudentRepository students;
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final ReadingPersistence reading;
    private final NumberLearningCatalog numbers;
    private final NumberQuestionFactory numberQuestions;
    private final VietnameseQuestionFactory vietnameseQuestions;
    public record MemoryState(int questionIndex,List<String> revealed,List<String> matched,int misses) {}

    @Transactional(readOnly=true)
    public Preferences preferences(long parentId,long studentId) {
        reading.requireOwned(parentId,studentId);
        var rows=jdbc.queryForList("SELECT age_band,difficulty,daily_minutes FROM learning_preferences WHERE student_id=?",studentId);
        if(rows.isEmpty())return new Preferences("3-4",1,10);
        var row=rows.getFirst();return new Preferences(row.get("age_band").toString(),integer(row,"difficulty"),integer(row,"daily_minutes"));
    }
    @Transactional
    public Preferences preferences(long parentId,long studentId,Preferences input) {
        lock(parentId,studentId);numbers.maximum(input.ageBand());
        if(input.difficulty()<1||input.difficulty()>3||input.dailyMinutes()<5||input.dailyMinutes()>30)throw invalid("Ba mẹ chọn độ khó 1–3 và thời lượng 5–30 phút nhé.");
        jdbc.update("INSERT INTO learning_preferences (student_id,age_band,difficulty,daily_minutes) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE age_band=?,difficulty=?,daily_minutes=?,updated_at=CURRENT_TIMESTAMP(6)",studentId,input.ageBand(),input.difficulty(),input.dailyMinutes(),input.ageBand(),input.difficulty(),input.dailyMinutes());return input;
    }
    @Transactional
    public Session create(long parentId,CreateSession input) {
        ReadingService.uuid(input.requestId());lock(parentId,input.studentId());
        numbers.activityMaximum(input.ageBand(),input.difficulty());
        if(!Set.of("NUMBERS","VIETNAMESE").contains(input.domain()))throw invalid("Khu vực học tập chưa được hỗ trợ.");
        if(input.domain().equals("NUMBERS")?!NumberLearningCatalog.ACTIVITIES.contains(input.activityType())&&!input.activityType().equals("DAILY_CHALLENGE"):!VietnameseQuestionFactory.ACTIVITIES.contains(input.activityType()))throw invalid("Hoạt động học tập chưa hợp lệ.");
        String hash=hash(json.writeValueAsString(input));
        var previous=jdbc.queryForList("SELECT * FROM learning_sessions WHERE student_id=? AND request_id=?",input.studentId(),input.requestId());
        if(!previous.isEmpty()) {
            if(!hash.equals(previous.getFirst().get("payload_sha256")))throw conflict("Mã lượt học đã được dùng cho hoạt động khác.");
            return session(previous.getFirst(),null,null);
        }
        if(input.domain().equals("NUMBERS"))numbers.requireActivity(input.ageBand(),input.activityType());
        LocalDate daily=input.activityType().equals("DAILY_CHALLENGE")?LocalDate.now(ZONE):null;
        if(daily!=null) {
            previous=jdbc.queryForList("SELECT * FROM learning_sessions WHERE student_id=? AND domain=? AND daily_date=?",input.studentId(),input.domain(),java.sql.Date.valueOf(daily));
            if(!previous.isEmpty())return session(previous.getFirst(),null,null);
        }
        String id=UUID.randomUUID().toString();
        Random random=daily==null?new Random():new Random(Objects.hash(input.studentId(),daily,input.domain()));
        Plan plan=input.domain().equals("NUMBERS")?numberQuestions.create(input.activityType(),input.ageBand(),input.difficulty(),random):vietnameseQuestions.create(input.activityType(),input.ageBand(),input.difficulty(),random);
        jdbc.update("INSERT INTO learning_sessions (id,student_id,request_id,payload_sha256,domain,activity_type,age_band,difficulty,plan_json,daily_date) VALUES (?,?,?,?,?,?,?,?,?,?)",
                id,input.studentId(),input.requestId(),hash,input.domain(),input.activityType(),input.ageBand(),input.difficulty(),json.writeValueAsString(plan),daily==null?null:java.sql.Date.valueOf(daily));
        return session(load(parentId,id,false),null,null);
    }
    @Transactional(readOnly=true)
    public Session detail(long parentId,String id){ReadingService.uuid(id);return session(load(parentId,id,false),null,null);}
    @Transactional
    public Session answer(long parentId,String id,Answer input) {
        ReadingService.uuid(id);ReadingService.uuid(input.requestId());
        var row=load(parentId,id,false);long studentId=number(row,"student_id");lock(parentId,studentId);row=load(parentId,id,true);
        String hash=hash(json.writeValueAsString(input));
        var previous=jdbc.queryForList("SELECT payload_sha256,is_correct FROM learning_answers WHERE session_id=? AND request_id=?",id,input.requestId());
        if(!previous.isEmpty()) {
            if(!hash.equals(previous.getFirst().get("payload_sha256")))throw conflict("Mã trả lời đã được dùng cho nội dung khác.");
            boolean correct=bool(previous.getFirst().get("is_correct"));return session(row,correct,feedback(correct));
        }
        int answered=integer(row,"answered");if(answered>=5||input.questionIndex()!=answered)throw conflict("Câu hỏi đã thay đổi. Bé tải lại lượt học nhé.");
        Round round=json.readValue(row.get("plan_json").toString(),Plan.class).rounds().get(answered);
        if(round.question().type().equals("AUDIO_MEMORY"))throw invalid("Bé lật các thẻ để tìm cặp nhé. Máy chủ tự ghi kết quả khi ghép đủ.");
        boolean correct=judge(round,input);
        recordAnswer(row,round,input.requestId(),hash,json.writeValueAsString(input),correct);
        return session(load(parentId,id,false),correct,feedback(correct));
    }
    private void recordAnswer(Map<String,Object> row,Round round,String requestId,String hash,String answerJson,boolean correct) {
        String id=row.get("id").toString();long studentId=number(row,"student_id");int answered=integer(row,"answered");
        jdbc.update("INSERT INTO learning_answers (session_id,question_index,request_id,payload_sha256,item_key,answer_json,is_correct) VALUES (?,?,?,?,?,?,?)",id,answered,requestId,hash,round.itemKey(),answerJson,correct);
        var now=Timestamp.valueOf(LocalDateTime.now(ZONE));
        jdbc.update("INSERT INTO learning_progress (student_id,domain,item_key,attempts,correct_attempts,last_attempt_at) VALUES (?,?,?,1,?,?) ON DUPLICATE KEY UPDATE attempts=attempts+1,correct_attempts=correct_attempts+?,last_attempt_at=?",studentId,row.get("domain"),round.itemKey(),correct?1:0,now,correct?1:0,now);
        int next=answered+1,right=integer(row,"correct")+(correct?1:0),stars=next==5?(right==5?3:right>=3?2:right>0?1:0):0,xp=next==5?5+right*5:0;
        jdbc.update("UPDATE learning_sessions SET answered=?,correct=?,stars=?,xp=?,completed_at=? WHERE id=?",next,right,stars,xp,next==5?now:null,id);
    }
    private boolean judge(Round round,Answer input) {
        if(input.readingAttemptId()!=null)throw invalid("Hoạt động này cần đáp án số, không dùng kết quả nhận diện thay thế.");
        Question q=round.question();String type=q.type();
        if(type.equals("MATCH")) {
            if(input.pairs()==null||input.pairs().size()!=round.expectedPairs().size())throw invalid("Bé nối đủ các cặp hình và số nhé.");
            Set<String> left=new HashSet<>(),right=new HashSet<>();
            for(Pair pair:input.pairs())if(pair==null||!q.leftItems().stream().anyMatch(c->c.id().equals(pair.leftId()))||!q.rightItems().stream().anyMatch(c->c.id().equals(pair.rightId()))||!left.add(pair.leftId())||!right.add(pair.rightId()))throw invalid("Mỗi hình và số chỉ nối một lần nhé.");
            return new HashSet<>(input.pairs()).equals(new HashSet<>(round.expectedPairs()));
        }
        if(type.startsWith("ORDER_")) {
            if(input.orderedIds()==null||input.orderedIds().size()!=round.expectedOrder().size()||new HashSet<>(input.orderedIds()).size()!=input.orderedIds().size()
                    ||!new HashSet<>(input.orderedIds()).equals(new HashSet<>(round.expectedOrder())))throw invalid("Bé xếp đủ các số đã cho, mỗi số một lần nhé.");
            return input.orderedIds().equals(round.expectedOrder());
        }
        if(input.selectedId()!=null) {
            if(q.choices().stream().noneMatch(c->c.id().equals(input.selectedId())))throw invalid("Bé chọn một đáp án trong câu hỏi nhé.");
            boolean numeric=NumberLearningCatalog.ACTIVITIES.contains(type)&&!type.equals("COMPARE");
            return input.selectedId().equals(numeric?"number-"+round.expectedAnswer():round.expectedAnswer());
        }
        if(input.answer()==null||input.answer().isBlank())throw invalid("Bé chọn hoặc nhập đáp án nhé.");
        String answer=input.answer().strip();
        if(type.equals("COMPARE")){if(!Set.of("<",">","=").contains(answer))throw invalid("Bé chọn dấu lớn hơn, nhỏ hơn hoặc bằng nhé.");}
        else if(NumberLearningCatalog.ACTIVITIES.contains(type)&&!answer.matches("(?:0|[1-9][0-9]?|100)"))throw invalid("Đáp án số cần từ 0 đến 100.");
        return round.expectedAnswer().equals(com.example.backend.util.VietnameseText.nfc(answer).toLowerCase(Locale.ROOT));
    }
    @Transactional
    public Session reveal(long parentId,String id,Reveal input) {
        ReadingService.uuid(id);ReadingService.uuid(input.requestId());
        var row=load(parentId,id,false);long studentId=number(row,"student_id");lock(parentId,studentId);row=load(parentId,id,true);
        String hash=hash(json.writeValueAsString(input));
        var previous=jdbc.queryForList("SELECT payload_sha256 FROM learning_memory_moves WHERE session_id=? AND request_id=?",id,input.requestId());
        if(!previous.isEmpty()){
            if(!hash.equals(previous.getFirst().get("payload_sha256")))throw conflict("Mã lượt lật thẻ đã được dùng cho thẻ khác.");
            return session(row,null,"Lượt lật thẻ đã được lưu.");
        }
        int index=integer(row,"answered");if(index>=5||input.questionIndex()!=index)throw conflict("Câu hỏi đã thay đổi. Bé mở lại lượt học nhé.");
        Round round=json.readValue(row.get("plan_json").toString(),Plan.class).rounds().get(index);
        if(!round.question().type().equals("AUDIO_MEMORY"))throw invalid("Hoạt động này không dùng thẻ trí nhớ.");
        if(round.question().memoryCards().stream().noneMatch(c->c.id().equals(input.cardId())))throw invalid("Không tìm thấy thẻ trong câu hỏi.");
        MemoryState before=memoryState(row,index);List<String> revealed=new ArrayList<>(before.revealed()),matched=new ArrayList<>(before.matched());int misses=before.misses();
        if(matched.contains(input.cardId()))throw invalid("Cặp này đã ghép đúng. Bé tìm thẻ khác nhé.");
        if(revealed.size()==2)revealed.clear();
        if(revealed.contains(input.cardId()))throw invalid("Bé chọn thêm một thẻ khác nhé.");
        revealed.add(input.cardId());Boolean pairCorrect=null;String message="Bé nghe tên rồi chọn thêm một thẻ nhé.";
        if(revealed.size()==2){
            Set<String> pair=new HashSet<>(revealed);
            pairCorrect=round.expectedPairs().stream().anyMatch(p->pair.equals(Set.of(p.leftId(),p.rightId())));
            if(pairCorrect){matched.addAll(revealed);revealed.clear();message="Bé đã tìm được một đôi bạn!";}
            else{misses++;message="Hai thẻ chưa cùng tên. Bé nghe và thử thêm nhé.";}
        }
        jdbc.update("INSERT INTO learning_memory_moves (session_id,question_index,request_id,payload_sha256,card_id) VALUES (?,?,?,?,?)",id,index,input.requestId(),hash,input.cardId());
        MemoryState after=new MemoryState(index,revealed,matched,misses);
        jdbc.update("UPDATE learning_sessions SET state_json=? WHERE id=?",json.writeValueAsString(after),id);
        if(matched.size()==round.question().memoryCards().size()){
            boolean correct=misses==0;recordAnswer(row,round,input.requestId(),hash,json.writeValueAsString(after),correct);
            return session(load(parentId,id,false),correct,correct?"Bé đã tìm đủ các đôi bạn mà không nhầm!":"Bé đã ghép đủ các đôi bạn. Mình tiếp tục luyện trí nhớ nhé.");
        }
        return session(load(parentId,id,false),pairCorrect,message);
    }
    @Transactional(readOnly=true)
    public Summary summary(long parentId,long studentId) {
        reading.requireOwned(parentId,studentId);var prefs=preferences(parentId,studentId);
        List<LearningProgress> progress=jdbc.query("SELECT domain,item_key,attempts,correct_attempts,last_attempt_at FROM learning_progress WHERE student_id=? ORDER BY domain,item_key",(rs,n)->new LearningProgress(rs.getString(1),rs.getString(2),rs.getInt(3),rs.getInt(4),rs.getTimestamp(5).toLocalDateTime()),studentId);
        DomainSummary ns=domain(studentId,"NUMBERS",progress),vs=domain(studentId,"VIETNAMESE",progress);
        var existing=reading.summary(parentId,studentId);
        var earned=jdbc.queryForMap("SELECT COALESCE(SUM(stars),0) stars,COALESCE(SUM(xp),0) xp FROM learning_sessions WHERE student_id=?",studentId);
        long stars=existing.stars()+number(earned,"stars"),xp=existing.xp()+number(earned,"xp");
        LocalDate today=LocalDate.now(ZONE);List<LearningDay> days=new ArrayList<>();
        for(int i=6;i>=0;i--){LocalDate date=today.minusDays(i);var row=jdbc.queryForMap("SELECT COALESCE(SUM(s.domain='NUMBERS'),0) numbers_count,COALESCE(SUM(s.domain='VIETNAMESE'),0) vietnamese_count FROM learning_answers a JOIN learning_sessions s ON s.id=a.session_id WHERE s.student_id=? AND a.created_at>=? AND a.created_at<?",studentId,Timestamp.valueOf(date.atStartOfDay()),Timestamp.valueOf(date.plusDays(1).atStartOfDay()));days.add(new LearningDay(date.toString(),number(row,"numbers_count"),number(row,"vietnamese_count")));}
        double todaySeconds=jdbc.queryForObject("SELECT COALESCE(SUM(total_seconds),0) FROM reading_activity_sessions WHERE student_id=? AND started_at>=? AND started_at<?",Double.class,studentId,Timestamp.valueOf(today.atStartOfDay()),Timestamp.valueOf(today.plusDays(1).atStartOfDay()));
        int activeMinutes=(int)(todaySeconds/60);
        return new Summary(studentId,ns,vs,new Rewards(stars,xp,1+xp/100),prefs,existing.studySeconds(),existing.recordedSeconds(),activeMinutes,Math.max(0,prefs.dailyMinutes()-activeMinutes),days,progress);
    }
    private DomainSummary domain(long studentId,String domain,List<LearningProgress> progress) {
        var rows=progress.stream().filter(p->p.domain().equals(domain)).toList();long completed=jdbc.queryForObject("SELECT COUNT(*) FROM learning_sessions WHERE student_id=? AND domain=? AND completed_at IS NOT NULL",Long.class,studentId,domain);
        return new DomainSummary(rows.stream().mapToLong(LearningProgress::attempts).sum(),rows.stream().mapToLong(LearningProgress::correctAttempts).sum(),rows.size(),completed);
    }
    @Transactional(readOnly=true)
    public History history(long parentId,long studentId,int page) {
        reading.requireOwned(parentId,studentId);if(page<0||page>100000)throw invalid("Trang lịch sử chưa hợp lệ.");
        long count=jdbc.queryForObject("SELECT COUNT(*) FROM learning_sessions WHERE student_id=? AND domain IN ('NUMBERS','VIETNAMESE')",Long.class,studentId);
        List<HistoryItem> content=jdbc.query("SELECT * FROM learning_sessions WHERE student_id=? AND domain IN ('NUMBERS','VIETNAMESE') ORDER BY started_at DESC,id DESC LIMIT 20 OFFSET ?",(rs,n)->new HistoryItem(rs.getString("id"),rs.getString("domain"),rs.getString("activity_type"),rs.getInt("answered"),rs.getInt("correct"),rs.getInt("stars"),rs.getInt("xp"),rs.getTimestamp("started_at").toLocalDateTime(),rs.getTimestamp("completed_at")==null?null:rs.getTimestamp("completed_at").toLocalDateTime()),studentId,(long)page*20);
        return new History(content,page,(int)((count+19)/20),count);
    }
    private Session session(Map<String,Object> row,Boolean last,String feedback) {
        int answered=integer(row,"answered");Question question=answered<5?json.readValue(row.get("plan_json").toString(),Plan.class).rounds().get(answered).question():null;
        if(question!=null&&question.type().equals("AUDIO_MEMORY")) {
            MemoryState state=memoryState(row,answered);
            List<MemoryCard> cards=question.memoryCards().stream().map(card->{boolean matched=state.matched().contains(card.id()),up=matched||state.revealed().contains(card.id());return new MemoryCard(card.id(),up,matched,up?card.label():null,up?card.audioText():null,up?card.illustration():null);}).toList();
            question=new Question(question.index(),question.type(),question.promptText(),null,null,null,List.of(),null,null,List.of(),null,List.of(),null,List.of(),List.of(),cards);
        }
        return new Session(row.get("id").toString(),number(row,"student_id"),row.get("domain").toString(),row.get("activity_type").toString(),row.get("age_band").toString(),integer(row,"difficulty"),5,answered,integer(row,"correct"),answered==5,integer(row,"stars"),integer(row,"xp"),question,last,feedback);
    }
    private MemoryState memoryState(Map<String,Object> row,int index) {
        if(row.get("state_json")!=null){MemoryState state=json.readValue(row.get("state_json").toString(),MemoryState.class);if(state.questionIndex()==index)return state;}
        return new MemoryState(index,List.of(),List.of(),0);
    }
    private Map<String,Object> load(long parentId,String id,boolean lock) {
        var rows=jdbc.queryForList("SELECT g.* FROM learning_sessions g JOIN students s ON s.id=g.student_id WHERE g.id=? AND s.parent_id=? AND g.domain IN ('NUMBERS','VIETNAMESE')"+(lock?" FOR UPDATE":""),id,parentId);
        if(rows.isEmpty())throw new ApiException(HttpStatus.NOT_FOUND,"Không tìm thấy lượt học trong tài khoản.");return rows.getFirst();
    }
    private void lock(long parentId,long studentId){students.lockOwned(studentId,parentId).orElseThrow(()->new ApiException(HttpStatus.NOT_FOUND,"Không tìm thấy hồ sơ của bé trong tài khoản."));}
    private int integer(Map<String,Object> row,String key){return ((Number)row.get(key)).intValue();}
    private long number(Map<String,Object> row,String key){return ((Number)row.get(key)).longValue();}
    private boolean bool(Object value){return value instanceof Boolean b?b:((Number)value).intValue()!=0;}
    private String hash(String value){try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));}catch(Exception ex){throw new IllegalStateException(ex);}}
    private String feedback(boolean correct){return correct?"Bé đã tìm đúng rồi! Mình tiếp tục khám phá nhé.":"Bé đã thử sức rồi! Mình cùng xem và luyện thêm nhé.";}
    private ApiException invalid(String text){return new ApiException(HttpStatus.BAD_REQUEST,text);}
    private ApiException conflict(String text){return new ApiException(HttpStatus.CONFLICT,text);}
}
