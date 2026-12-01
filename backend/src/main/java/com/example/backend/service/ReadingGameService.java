package com.example.backend.service;

import com.example.backend.dto.ReadingDtos.*;
import com.example.backend.exception.ApiException;
import com.example.backend.repository.StudentRepository;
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

/** Server-owned questions, verified answers and rewards from completed activities. */
@Service @RequiredArgsConstructor
public class ReadingGameService {
    private static final Set<String> TYPES=Set.of("LISTEN_CHOOSE","PICTURE_READ","FIND_LETTER","SPELL_WORD","LISTEN_REPEAT","SECRET","MATCH_PAIRS");
    private final StudentRepository students;
    private final ReadingPersistence persistence;
    private final ReadingCatalog catalog;
    private final ReadingComparisonService comparison;
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    public record Round(String itemId,List<String> choices,List<String> pairIds,List<String> rightIds,List<String> letters) {}
    public record Plan(List<Round> rounds) {}

    @Transactional
    public GameSession create(long parentId,CreateGame input) {
        persistence.requireOwned(parentId,input.studentId());
        if(!TYPES.contains(input.type()))throw invalid("Trò chơi chưa hợp lệ.");
        var pool=new ArrayList<>(catalog.items().stream().filter(i->!i.kind().equals("LETTER")&&i.difficulty()<=input.difficulty()
                &&(input.type().equals("LISTEN_REPEAT")||!i.kind().equals("SENTENCE"))).toList());
        Collections.shuffle(pool);
        if(input.type().equals("SECRET")) pool=new ArrayList<>(catalog.items().stream().filter(i->Set.of("animal-dog","animal-cat","animal-chicken","animal-duck","animal-cow","animal-bird").contains(i.id())).toList());
        Collections.shuffle(pool);
        List<Round> rounds=new ArrayList<>();
        for(int i=0;i<5;i++) {
            Item target=pool.get(i%pool.size());
            List<String> choices=new ArrayList<>();choices.add(target.id());
            List<Item> alternatives=new ArrayList<>(pool);Collections.shuffle(alternatives);
            for(Item other:alternatives)if(!other.id().equals(target.id())&&choices.size()<input.difficulty()+2) choices.add(other.id());
            Collections.shuffle(choices);
            List<String> pairs=List.copyOf(choices.subList(0,Math.min(input.difficulty()+1,choices.size())));
            List<String> right=new ArrayList<>(pairs);Collections.shuffle(right);
            List<String> letters=new ArrayList<>(target.text().codePoints().mapToObj(c->new String(Character.toChars(c))).toList());Collections.shuffle(letters);
            rounds.add(new Round(target.id(),choices,pairs,right,letters));
        }
        String id=UUID.randomUUID().toString();
        jdbc.update("INSERT INTO reading_game_sessions (id,student_id,game_type,difficulty,plan_json) VALUES (?,?,?,?,?)",id,input.studentId(),input.type(),input.difficulty(),json.writeValueAsString(new Plan(rounds)));
        return session(load(parentId,id,false),null,null);
    }
    @Transactional(readOnly=true)
    public GameSession detail(long parentId,String id){ReadingService.uuid(id);return session(load(parentId,id,false),null,null);}

    @Transactional
    public GameSession answer(long parentId,String id,GameAnswer input) {
        ReadingService.uuid(id);ReadingService.uuid(input.requestId());
        Map<String,Object> owned=load(parentId,id,false);
        students.lockOwned(((Number)owned.get("student_id")).longValue(),parentId).orElseThrow(()->missing());
        Map<String,Object> row=load(parentId,id,true);
        String hash=hash(json.writeValueAsString(input));
        var previous=jdbc.queryForList("SELECT payload_sha256,is_correct FROM reading_game_answers WHERE session_id=? AND request_id=?",id,input.requestId());
        if(!previous.isEmpty()) {
            if(!hash.equals(previous.getFirst().get("payload_sha256")))throw new ApiException(HttpStatus.CONFLICT,"Mã trả lời đã được dùng cho nội dung khác.");
            boolean correct=bool(previous.getFirst().get("is_correct"));return session(row,correct,feedback(correct));
        }
        int answered=((Number)row.get("answered")).intValue();
        if(answered>=5||input.questionIndex()!=answered)throw new ApiException(HttpStatus.CONFLICT,"Câu hỏi đã thay đổi. Bé tải lại trò chơi nhé.");
        Plan plan=json.readValue(row.get("plan_json").toString(),Plan.class);Round round=plan.rounds().get(answered);
        String type=row.get("game_type").toString();Item target=catalog.item(round.itemId());
        boolean correct=validateAnswer(row,type,round,target,input);
        jdbc.update("INSERT INTO reading_game_answers (session_id,question_index,request_id,payload_sha256,is_correct,reading_attempt_id) VALUES (?,?,?,?,?,?)",id,answered,input.requestId(),hash,correct,
                Set.of("PICTURE_READ","LISTEN_REPEAT").contains(type)?input.readingAttemptId():null);
        int next=answered+1,right=((Number)row.get("correct")).intValue()+(correct?1:0);
        int stars=next==5?(right>=5?3:right>=3?2:right>=1?1:0):0,xp=next==5?5+right*5:0;
        Timestamp completed=next==5?Timestamp.valueOf(LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh"))):null;
        jdbc.update("UPDATE reading_game_sessions SET answered=?,correct=?,stars=?,xp=?,completed_at=? WHERE id=?",next,right,stars,xp,completed,id);
        return session(load(parentId,id,false),correct,feedback(correct));
    }
    private boolean validateAnswer(Map<String,Object> session,String type,Round round,Item target,GameAnswer input) {
        return switch(type) {
            case "LISTEN_CHOOSE","SECRET" -> {
                if(input.selectedItemId()==null||!round.choices().contains(input.selectedItemId()))throw invalid("Bé chọn một hình trong câu hỏi nhé.");
                yield target.id().equals(input.selectedItemId());
            }
            case "FIND_LETTER" -> {
                if(input.answer()==null||input.answer().isBlank())throw invalid("Bé chọn chữ cái đầu tiên nhé.");
                yield comparison.normalize(input.answer()).equals(comparison.normalize(target.text()).substring(0,1));
            }
            case "SPELL_WORD" -> {
                if(input.answer()==null||input.answer().isBlank())throw invalid("Bé ghép các chữ rồi kiểm tra nhé.");
                yield comparison.normalize(target.text()).equals(comparison.normalize(input.answer()));
            }
            case "MATCH_PAIRS" -> {
                if(input.pairs()==null||input.pairs().size()!=round.pairIds().size())throw invalid("Bé ghép đủ các cặp trước khi kiểm tra nhé.");
                Set<String> left=new HashSet<>(),right=new HashSet<>();boolean all=true;
                for(Pair pair:input.pairs()) {
                    if(pair==null||!round.pairIds().contains(pair.leftId())||!round.rightIds().contains(pair.rightId())||!left.add(pair.leftId())||!right.add(pair.rightId()))throw invalid("Mỗi hình và từ chỉ ghép một lần nhé.");
                    all&=pair.leftId().equals(pair.rightId());
                }yield all;
            }
            case "PICTURE_READ","LISTEN_REPEAT" -> {
                if(input.readingAttemptId()==null)throw invalid("Bé ghi âm và gửi bài trước khi kiểm tra nhé.");
                long studentId=((Number)session.get("student_id")).longValue();
                var evidence=jdbc.queryForList("SELECT is_matched FROM reading_attempts WHERE id=? AND student_id=? AND item_id=? AND created_at>=?",input.readingAttemptId(),studentId,target.id(),session.get("started_at"));
                if(evidence.isEmpty())throw invalid("Chưa có bản ghi mới cho câu hỏi này. Bé đọc rồi gửi bài nhé.");
                if(jdbc.queryForObject("SELECT COUNT(*) FROM reading_game_answers WHERE reading_attempt_id=?",Long.class,input.readingAttemptId())>0)throw new ApiException(HttpStatus.CONFLICT,"Bản ghi này đã được dùng. Bé thực hiện lượt đọc mới nhé.");
                yield bool(evidence.getFirst().get("is_matched"));
            }
            default -> throw invalid("Trò chơi chưa hợp lệ.");
        };
    }
    private GameSession session(Map<String,Object> row,Boolean last,String feedback) {
        int answered=((Number)row.get("answered")).intValue();String type=row.get("game_type").toString();Question question=null;
        if(answered<5) {
            Round round=json.readValue(row.get("plan_json").toString(),Plan.class).rounds().get(answered);Item item=catalog.item(round.itemId());
            String prompt=switch(type){case "LISTEN_CHOOSE"->"Nghe và chọn hình đúng nhé!";case "PICTURE_READ"->"Nhìn hình và đọc tên nhé!";case "FIND_LETTER"->"Tìm chữ cái đầu tiên của từ nhé!";case "SPELL_WORD"->"Ghép các chữ thành từ nhé!";case "LISTEN_REPEAT"->"Nghe mẫu rồi đọc theo nhé!";case "MATCH_PAIRS"->"Ghép hình với từ tương ứng nhé!";default->"Nghe gợi ý để mở ô bí mật nhé!";};
            List<String> letters=round.letters();
            if(type.equals("FIND_LETTER")){List<String> options=new ArrayList<>();options.add(item.text().substring(0,1));for(Item letter:catalog.lesson("alphabet").items())if(!options.contains(letter.text())&&options.size()<4)options.add(letter.text());Collections.shuffle(options);letters=options;}
            question=new Question(answered,type,prompt,item,round.choices().stream().map(catalog::item).toList(),letters,round.pairIds().stream().map(catalog::item).toList(),round.rightIds().stream().map(catalog::item).toList());
        }
        return new GameSession(row.get("id").toString(),((Number)row.get("student_id")).longValue(),type,((Number)row.get("difficulty")).intValue(),5,answered,((Number)row.get("correct")).intValue(),answered==5,((Number)row.get("stars")).intValue(),((Number)row.get("xp")).intValue(),question,last,feedback);
    }
    private Map<String,Object> load(long parentId,String id,boolean lock) {
        var rows=jdbc.queryForList("SELECT g.* FROM reading_game_sessions g JOIN students s ON s.id=g.student_id WHERE g.id=? AND s.parent_id=?"+(lock?" FOR UPDATE":""),id,parentId);
        if(rows.isEmpty())throw missing();return rows.getFirst();
    }
    private boolean bool(Object value){return value instanceof Boolean b?b:((Number)value).intValue()!=0;}
    private String hash(String value){try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));}catch(Exception ex){throw new IllegalStateException(ex);}}
    private String feedback(boolean correct){return correct?"Bé đã hoàn thành đúng câu này!":"Bé đã thử sức rồi! Mình tiếp tục và luyện lại nhé.";}
    private ApiException invalid(String text){return new ApiException(HttpStatus.BAD_REQUEST,text);}
    private ApiException missing(){return new ApiException(HttpStatus.NOT_FOUND,"Không tìm thấy trò chơi trong tài khoản.");}
}
