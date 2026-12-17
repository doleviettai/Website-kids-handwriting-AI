package com.example.backend.service;

import com.example.backend.dto.ReadingDtos.*;
import com.example.backend.dto.SpeechDtos.Transcription;
import com.example.backend.exception.ApiException;
import com.example.backend.repository.StudentRepository;
import java.sql.*;
import java.time.*;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@Service @RequiredArgsConstructor
public class ReadingPersistence {
    private final StudentRepository students;
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final ReadingCatalog catalog;

    @Transactional(readOnly=true)
    public void requireOwned(long parentId,long studentId) {
        students.findByIdAndParent_Id(studentId,parentId).orElseThrow(()->missing());
    }
    @Transactional(readOnly=true)
    public Attempt duplicate(long parentId,long studentId,String requestId,String hash) {
        requireOwned(parentId,studentId);return duplicate(studentId,requestId,hash);
    }
    private Attempt duplicate(long studentId,String requestId,String hash) {
        var rows=jdbc.queryForList("SELECT * FROM reading_attempts WHERE student_id=? AND request_id=?",studentId,requestId);
        if(rows.isEmpty()) return null;
        if(!hash.equals(rows.getFirst().get("payload_sha256"))) throw new ApiException(HttpStatus.CONFLICT,"Mã gửi bài đã được dùng cho bản ghi khác. Bé bắt đầu lượt mới nhé.");
        return attempt(rows.getFirst());
    }
    @Transactional
    public Attempt save(long parentId,long studentId,String requestId,String hash,Item item,Transcription result,Comparison comparison) {
        students.lockOwned(studentId,parentId).orElseThrow(()->missing());
        Attempt previous=duplicate(studentId,requestId,hash);if(previous!=null)return previous;
        LocalDateTime now=LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh"));
        var key=new GeneratedKeyHolder();
        jdbc.update(connection->{
            var ps=connection.prepareStatement("INSERT INTO reading_attempts (student_id,request_id,payload_sha256,item_id,lesson_id,expected_text,transcript,comparison_json,is_matched,duration_seconds,processing_time_ms,model_name,model_sha256,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",Statement.RETURN_GENERATED_KEYS);
            ps.setLong(1,studentId);ps.setString(2,requestId);ps.setString(3,hash);ps.setString(4,item.id());ps.setString(5,item.lessonId());
            ps.setString(6,item.text());ps.setString(7,result.transcript());ps.setString(8,json.writeValueAsString(comparison));ps.setBoolean(9,comparison.matched());
            ps.setDouble(10,result.durationSeconds());ps.setDouble(11,result.processingTimeMs());ps.setString(12,result.model());ps.setString(13,result.modelSha256());ps.setTimestamp(14,Timestamp.valueOf(now));return ps;
        },key);
        jdbc.update("INSERT INTO reading_progress (student_id,item_id,attempts,matched_attempts,last_attempt_at) VALUES (?,?,1,?,?) ON DUPLICATE KEY UPDATE attempts=attempts+1,matched_attempts=matched_attempts+?,last_attempt_at=?",
                studentId,item.id(),comparison.matched()?1:0,Timestamp.valueOf(now),comparison.matched()?1:0,Timestamp.valueOf(now));
        return new Attempt(Objects.requireNonNull(key.getKey()).longValue(),studentId,item.id(),item.text(),result.transcript(),comparison,result.durationSeconds(),result.processingTimeMs(),result.model(),now,feedback(comparison));
    }
    @Transactional(readOnly=true)
    public AttemptPage history(long parentId,long studentId,int page,boolean onlyUnmatched) {
        requireOwned(parentId,studentId);if(page<0||page>100000)throw new ApiException(HttpStatus.BAD_REQUEST,"Trang lịch sử chưa hợp lệ.");
        String filter=onlyUnmatched?" AND is_matched=false":"";
        long total=jdbc.queryForObject("SELECT COUNT(*) FROM reading_attempts WHERE student_id=?"+filter,Long.class,studentId);
        var rows=jdbc.queryForList("SELECT * FROM reading_attempts WHERE student_id=?"+filter+" ORDER BY created_at DESC,id DESC LIMIT 20 OFFSET ?",studentId,(long)page*20);
        return new AttemptPage(rows.stream().map(this::attempt).toList(),page,(int)((total+19)/20),total);
    }
    @Transactional(readOnly=true)
    public Attempt byRequest(long parentId,long studentId,String requestId) {
        requireOwned(parentId,studentId);
        var rows=jdbc.queryForList("SELECT * FROM reading_attempts WHERE student_id=? AND request_id=?",studentId,requestId);
        return rows.isEmpty()?null:attempt(rows.getFirst());
    }
    @Transactional(readOnly=true)
    public Attempt detail(long parentId,long id) {
        var rows=jdbc.queryForList("SELECT a.* FROM reading_attempts a JOIN students s ON s.id=a.student_id WHERE a.id=? AND s.parent_id=?",id,parentId);
        if(rows.isEmpty())throw new ApiException(HttpStatus.NOT_FOUND,"Không tìm thấy bài đọc trong tài khoản.");return attempt(rows.getFirst());
    }
    @Transactional(readOnly=true)
    public Summary summary(long parentId,long studentId) {
        requireOwned(parentId,studentId);
        List<Progress> progress=jdbc.query("SELECT item_id,attempts,matched_attempts,last_attempt_at FROM reading_progress WHERE student_id=? ORDER BY item_id",(rs,n)->new Progress(rs.getString(1),rs.getInt(2),rs.getInt(3),rs.getTimestamp(4).toLocalDateTime()),studentId);
        long attempts=progress.stream().mapToLong(Progress::attempts).sum(),matched=progress.stream().mapToLong(Progress::matchedAttempts).sum();
        Set<String> practiced=new HashSet<>(progress.stream().map(Progress::itemId).toList());
        long completedLessons=catalog.lessons().stream().filter(l->!l.items().isEmpty()&&l.items().stream().allMatch(i->practiced.contains(i.id()))).count();
        Map<String,Object> games=jdbc.queryForMap("SELECT COALESCE(SUM(answered),0) rounds,COALESCE(SUM(correct),0) correct_count,COUNT(completed_at) completed,COALESCE(SUM(stars),0) stars,COALESCE(SUM(xp),0) xp FROM reading_game_sessions WHERE student_id=?",studentId);
        long participation=jdbc.queryForObject("SELECT COUNT(*) FROM (SELECT item_id,DATE(created_at) day FROM reading_attempts WHERE student_id=? GROUP BY item_id,DATE(created_at)) p",Long.class,studentId);
        long xp=number(games,"xp")+participation*2;
        LocalDate today=LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"));List<Day> days=new ArrayList<>();
        for(int i=6;i>=0;i--) {
            LocalDate date=today.minusDays(i);Timestamp start=Timestamp.valueOf(date.atStartOfDay()),end=Timestamp.valueOf(date.plusDays(1).atStartOfDay());
            long reads=jdbc.queryForObject("SELECT COUNT(*) FROM reading_attempts WHERE student_id=? AND created_at>=? AND created_at<?",Long.class,studentId,start,end);
            long rounds=jdbc.queryForObject("SELECT COUNT(*) FROM reading_game_answers a JOIN reading_game_sessions s ON s.id=a.session_id WHERE s.student_id=? AND a.created_at>=? AND a.created_at<?",Long.class,studentId,start,end);
            days.add(new Day(date.toString(),reads,rounds));
        }
        List<Badge> badges=List.of(new Badge("first-reading","Lời đọc đầu tiên","Hoàn thành một lượt ghi âm và nhận diện.",attempts>=1),
                new Badge("ten-readings","Chăm chỉ luyện đọc","Hoàn thành 10 lượt luyện đọc.",attempts>=10),
                new Badge("first-game","Bạn nhỏ ham học","Hoàn thành một trò chơi.",number(games,"completed")>=1),
                new Badge("explorer","Nhà thám hiểm","Luyện đọc ít nhất 10 nội dung khác nhau.",practiced.size()>=10));
        List<String> collection=catalog.items().stream().filter(i->practiced.contains(i.id())&&!Set.of("alphabet","words","sentences").contains(i.lessonId())).map(Item::id).toList();
        double seconds=jdbc.queryForObject("SELECT COALESCE(SUM(duration_seconds),0) FROM reading_attempts WHERE student_id=?",Double.class,studentId);
        double studySeconds=jdbc.queryForObject("SELECT COALESCE(SUM(total_seconds),0) FROM reading_activity_sessions WHERE student_id=?",Double.class,studentId);
        long letters=catalog.items().stream().filter(i->practiced.contains(i.id())&&i.kind().equals("LETTER")).count();
        long vocabulary=catalog.items().stream().filter(i->practiced.contains(i.id())&&i.kind().equals("WORD")).count();
        Set<LocalDate> active=new HashSet<>(jdbc.query("SELECT DATE(created_at) day FROM reading_attempts WHERE student_id=? UNION SELECT DATE(a.created_at) day FROM reading_game_answers a JOIN reading_game_sessions s ON s.id=a.session_id WHERE s.student_id=?",(rs,n)->rs.getDate(1).toLocalDate(),studentId,studentId));
        LocalDate cursor=active.contains(today)?today:today.minusDays(1);long streak=0;
        while(active.contains(cursor)){streak++;cursor=cursor.minusDays(1);}
        return new Summary(studentId,attempts,matched,attempts-matched,practiced.size(),completedLessons,number(games,"rounds"),number(games,"correct_count"),number(games,"completed"),number(games,"stars"),xp,1+xp/100,seconds,studySeconds,letters,vocabulary,streak,progress,days,badges,collection);
    }
    private long number(Map<String,Object> values,String name){return ((Number)values.get(name)).longValue();}
    private Attempt attempt(Map<String,Object> row) {
        Comparison comparison=json.readValue(row.get("comparison_json").toString(),Comparison.class);
        Object timestamp=row.get("created_at");LocalDateTime created=timestamp instanceof Timestamp t?t.toLocalDateTime():(LocalDateTime)timestamp;
        return new Attempt(((Number)row.get("id")).longValue(),((Number)row.get("student_id")).longValue(),row.get("item_id").toString(),row.get("expected_text").toString(),row.get("transcript").toString(),comparison,
                ((Number)row.get("duration_seconds")).doubleValue(),((Number)row.get("processing_time_ms")).doubleValue(),row.get("model_name").toString(),created,feedback(comparison));
    }
    private String feedback(Comparison comparison){if(comparison.readingMatch()!=null)return comparison.readingMatch().encouragement();return comparison.matched()?"Lời đọc được nhận diện khớp nội dung rồi! Bé tiếp tục khám phá nhé.":"Có từ chưa khớp trong bản nhận diện. Bé nghe mẫu và thử lại nhé; ba mẹ có thể cùng kiểm tra.";}
    private ApiException missing(){return new ApiException(HttpStatus.NOT_FOUND,"Không tìm thấy hồ sơ của bé trong tài khoản.");}
}
