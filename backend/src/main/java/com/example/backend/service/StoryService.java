package com.example.backend.service;

import com.example.backend.dto.StoryDtos.*;
import com.example.backend.entity.Student;
import com.example.backend.entity.enums.UserRole;
import com.example.backend.exception.ApiException;
import com.example.backend.repository.*;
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

/** Story uses the existing learning ledger; grades/answers/lesson are server snapshots. */
@Service @RequiredArgsConstructor
public class StoryService {
    private static final ZoneId ZONE=ZoneId.of("Asia/Ho_Chi_Minh");
    private final StoryCatalog catalog;
    private final StudentRepository students;
    private final UserRepository users;
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    @Transactional(readOnly=true)
    public Catalog catalog(long actor,long studentId) {
        Student child=readable(actor,studentId);String band=band(child);
        return new Catalog(studentId,child.getGradeLevel().name(),band,catalog.audienceLabel(band),
            catalog.published().stream().map(s->view(s,band,studentId)).toList());
    }
    @Transactional(readOnly=true)
    public Detail detail(long actor,long studentId,String storyId) {
        Student child=readable(actor,studentId);String band=band(child);
        return new Detail(studentId,child.getGradeLevel().name(),band,catalog.audienceLabel(band),view(catalog.published(storyId),band,studentId));
    }
    @Transactional
    public Session start(long actor,Start input) {
        ReadingService.uuid(input.requestId());
        if(!Boolean.TRUE.equals(input.confirmed()))throw invalid("Con xác nhận đã xem và sẵn sàng trước nhé.");
        requireParent(actor);
        Student child=students.lockOwned(input.studentId(),actor).orElseThrow(this::missing);
        String hash=hash("STORY\n"+input.storyId()+"\n"+input.confirmed()+"\n"+input.clientReportedEnded());
        var existing=jdbc.queryForList("SELECT * FROM learning_sessions WHERE student_id=? AND request_id=?",input.studentId(),input.requestId());
        if(!existing.isEmpty()) {
            var row=existing.getFirst();
            if(!"STORY".equals(row.get("domain"))||!hash.equals(row.get("payload_sha256")))throw conflict("Mã lượt đã dùng cho nội dung khác.");
            return response(row);
        }
        var story=catalog.published(input.storyId());String band=band(child),id=UUID.randomUUID().toString();
        var snapshot=new Snapshot(story.id(),story.title(),story.summary(),story.lesson(),story.sourceUrl(),
            child.getGradeLevel().name(),band,catalog.audienceLabel(band),catalog.activityStatus(story,band),
            "SELF_REPORTED",input.clientReportedEnded(),LocalDateTime.now(ZONE));
        var plan=new Plan(catalog.activities(story,band));
        jdbc.update("""
            INSERT INTO learning_sessions
            (id,student_id,request_id,payload_sha256,domain,activity_type,age_band,difficulty,plan_json,state_json)
            VALUES (?,?,?,?,'STORY',?,'N/A',1,?,?)
            """,id,input.studentId(),input.requestId(),hash,story.id(),json.writeValueAsString(plan),json.writeValueAsString(snapshot));
        return response(load(id,false));
    }
    @Transactional(readOnly=true)
    public Session session(long actor,String id) {
        ReadingService.uuid(id);var row=load(id,false);readable(actor,number(row,"student_id"));return response(row);
    }
    @Transactional
    public Session answer(long actor,String id,Answer input) {
        ReadingService.uuid(id);ReadingService.uuid(input.requestId());requireParent(actor);
        var initial=load(id,false);
        Student child=students.lockOwned(number(initial,"student_id"),actor).orElseThrow(this::missing);
        var row=load(id,true);String hash=hash(json.writeValueAsString(input));
        var duplicates=jdbc.queryForList("SELECT payload_sha256 FROM learning_answers WHERE session_id=? AND request_id=?",id,input.requestId());
        if(!duplicates.isEmpty()) {
            if(!hash.equals(duplicates.getFirst().get("payload_sha256")))throw conflict("Mã câu trả lời đã dùng cho lựa chọn khác.");
            return response(row);
        }
        Snapshot snapshot=snapshot(row);Plan plan=plan(row);int answered=integer(row,"answered");
        if(plan.questions().isEmpty())throw conflict("Câu chuyện này chưa có hoạt động phù hợp đã được xác minh.");
        if(row.get("completed_at")!=null||input.questionIndex()!=answered||answered>=plan.questions().size())
            throw conflict("Câu hỏi đã thay đổi. Con mở lại lượt học nhé.");
        if(!child.getGradeLevel().name().equals(snapshot.grade())||!band(child).equals(snapshot.audience()))
            throw conflict("Hồ sơ vừa thay đổi cấp học hoặc năm sinh. Ba mẹ bắt đầu lượt mới cho con nhé.");
        QuestionPlan question=plan.questions().get(answered);
        if(question.options().stream().noneMatch(o->o.id().equals(input.optionId())))throw invalid("Lựa chọn chưa thuộc câu hỏi này.");
        boolean correct=question.correctOptionId().equals(input.optionId());
        var result=new AnswerResult(question.id(),input.optionId(),correct,question.explanation(),correct?question.understanding():"");
        jdbc.update("""
            INSERT INTO learning_answers
            (session_id,question_index,request_id,payload_sha256,item_key,answer_json,is_correct)
            VALUES (?,?,?,?,?,?,?)
            """,id,answered,input.requestId(),hash,snapshot.storyId()+":"+question.id(),json.writeValueAsString(result),correct);
        int next=answered+1;LocalDateTime completed=next==plan.questions().size()?LocalDateTime.now(ZONE):null;
        jdbc.update("UPDATE learning_sessions SET answered=?,correct=correct+?,completed_at=? WHERE id=?",
            next,correct?1:0,completed==null?null:Timestamp.valueOf(completed),id);
        return response(load(id,false));
    }
    @Transactional(readOnly=true)
    public History history(long actor,long studentId,int page) {
        readable(actor,studentId);
        if(page<0||page>100000)throw invalid("Trang lịch sử chưa hợp lệ.");
        long count=jdbc.queryForObject("SELECT COUNT(*) FROM learning_sessions WHERE student_id=? AND domain='STORY'",Long.class,studentId);
        long completed=jdbc.queryForObject("SELECT COUNT(*) FROM learning_sessions WHERE student_id=? AND domain='STORY' AND completed_at IS NOT NULL",Long.class,studentId);
        var rows=jdbc.queryForList("SELECT * FROM learning_sessions WHERE student_id=? AND domain='STORY' ORDER BY started_at DESC,id DESC LIMIT 10 OFFSET ?",studentId,(long)page*10);
        return new History(rows.stream().map(row->{
            var s=snapshot(row);return new HistoryRow(row.get("id").toString(),s.storyId(),s.title(),s.grade(),s.audienceLabel(),
                integer(row,"answered"),plan(row).questions().size(),integer(row,"correct"),s.confirmedAt(),
                time(row.get("completed_at")),s.lesson(),s.viewingEvidence());
        }).toList(),page,(int)((count+9)/10),count,completed);
    }
    private Story view(Definition story,String band,long studentId) {
        var rows=jdbc.queryForList("SELECT * FROM learning_sessions WHERE student_id=? AND domain='STORY' AND activity_type=? ORDER BY started_at DESC,id DESC",studentId,story.id());
        long completed=rows.stream().filter(r->r.get("completed_at")!=null).count();
        Map<String,Object> last=rows.isEmpty()?null:rows.getFirst();
        LocalDateTime lastCompleted=rows.stream().map(r->time(r.get("completed_at"))).filter(Objects::nonNull).findFirst().orElse(null);
        var progress=new Progress(rows.size(),completed,last==null?null:integer(last,"answered"),last==null?null:plan(last).questions().size(),lastCompleted);
        return new Story(story.id(),story.title(),story.description(),story.youtubeId(),story.thumbnail(),story.category(),
            story.summary(),story.lesson(),story.verificationStatus(),story.publicationStatus(),story.sourceUrl(),
            catalog.activities(story,band).size(),catalog.activityStatus(story,band),progress);
    }
    private Session response(Map<String,Object> row) {
        Snapshot snapshot=snapshot(row);Plan plan=plan(row);
        var answers=jdbc.queryForList("SELECT answer_json FROM learning_answers WHERE session_id=? ORDER BY question_index",row.get("id"))
            .stream().map(r->json.readValue(r.get("answer_json").toString(),AnswerResult.class)).toList();
        boolean completed=row.get("completed_at")!=null;int correct=integer(row,"correct");
        String encouragement=!completed?"Mình cùng khám phá từng câu nhé!":correct==plan.questions().size()
            ?"Con đã tìm được các ý chính rồi! Hãy thử làm điều tốt hôm nay nhé."
            :"Con đã cố gắng rồi! Cùng Pip xem lại các ý nhỏ và thử thêm nhé.";
        return new Session(row.get("id").toString(),number(row,"student_id"),snapshot.storyId(),snapshot.title(),snapshot.summary(),
            snapshot.lesson(),snapshot.sourceUrl(),snapshot.grade(),snapshot.audience(),snapshot.audienceLabel(),snapshot.viewingEvidence(),
            snapshot.clientReportedEnded(),snapshot.confirmedAt(),snapshot.activityStatus(),plan.questions().size(),
            integer(row,"answered"),correct,completed,time(row.get("completed_at")),
            plan.questions().stream().map(q->new Question(q.id(),q.kind(),q.prompt(),q.options())).toList(),answers,
            answers.stream().filter(AnswerResult::correct).map(AnswerResult::understanding).filter(s->!s.isBlank()).toList(),encouragement);
    }
    private Student readable(long actor,long studentId) {
        var user=users.findById(actor).orElseThrow(this::missing);var child=students.findById(studentId).orElseThrow(this::missing);
        if(user.getRole()==UserRole.ADMIN)return child;
        if(user.getRole()==UserRole.PARENT&&child.getParent().getId().equals(actor))return child;
        if(user.getRole()==UserRole.TEACHER&&jdbc.queryForObject("""
            SELECT COUNT(*) FROM classroom_enrollments e JOIN classrooms c ON c.id=e.classroom_id
            WHERE e.student_id=? AND c.teacher_id=?
            """,Long.class,studentId,actor)>0)return child;
        throw missing();
    }
    private void requireParent(long actor) {
        if(users.findById(actor).orElseThrow(this::missing).getRole()!=UserRole.PARENT)
            throw new ApiException(HttpStatus.FORBIDDEN,"Chỉ phụ huynh của bé mới gửi hoạt động.");
    }
    private Map<String,Object> load(String id,boolean lock) {
        var rows=jdbc.queryForList("SELECT * FROM learning_sessions WHERE id=? AND domain='STORY'"+(lock?" FOR UPDATE":""),id);
        if(rows.isEmpty())throw missing();return rows.getFirst();
    }
    private Snapshot snapshot(Map<String,Object> row){return json.readValue(row.get("state_json").toString(),Snapshot.class);}
    private Plan plan(Map<String,Object> row){return json.readValue(row.get("plan_json").toString(),Plan.class);}
    private String band(Student child){return catalog.audience(child,LocalDate.now(ZONE));}
    private LocalDateTime time(Object value){return value==null?null:value instanceof Timestamp t?t.toLocalDateTime():(LocalDateTime)value;}
    private int integer(Map<String,Object> row,String key){return ((Number)row.get(key)).intValue();}
    private long number(Map<String,Object> row,String key){return ((Number)row.get(key)).longValue();}
    private String hash(String text) {
        try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8)));}
        catch(Exception error){throw new IllegalStateException(error);}
    }
    private ApiException missing(){return new ApiException(HttpStatus.NOT_FOUND,"Không tìm thấy hoạt động hoặc hồ sơ trong phạm vi được xem.");}
    private ApiException invalid(String message){return new ApiException(HttpStatus.BAD_REQUEST,message);}
    private ApiException conflict(String message){return new ApiException(HttpStatus.CONFLICT,message);}
}
