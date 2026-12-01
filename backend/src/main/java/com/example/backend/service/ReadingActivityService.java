package com.example.backend.service;

import com.example.backend.dto.ReadingDtos.*;
import com.example.backend.exception.ApiException;
import com.example.backend.repository.StudentRepository;
import java.sql.Timestamp;
import java.time.*;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Active-time estimate from server clock and bounded heartbeats; never a reward input. */
@Service @RequiredArgsConstructor
public class ReadingActivityService {
    private final StudentRepository students;
    private final JdbcTemplate jdbc;

    @Transactional
    public ActivityResult record(long parentId,long studentId,ActivityEvent input) {
        ReadingService.uuid(input.sessionId());
        if(!java.util.Set.of("START","PULSE","END").contains(input.event()))throw new ApiException(HttpStatus.BAD_REQUEST,"Sự kiện học tập chưa hợp lệ.");
        students.lockOwned(studentId,parentId).orElseThrow(()->new ApiException(HttpStatus.NOT_FOUND,"Không tìm thấy hồ sơ của bé trong tài khoản."));
        LocalDateTime now=LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh"));
        var rows=jdbc.queryForList("SELECT * FROM reading_activity_sessions WHERE id=? FOR UPDATE",input.sessionId());
        if(rows.isEmpty()) {
            if(!input.event().equals("START"))throw new ApiException(HttpStatus.CONFLICT,"Phiên học chưa bắt đầu. Ba mẹ tải lại trang nhé.");
            jdbc.update("INSERT INTO reading_activity_sessions (id,student_id,started_at,last_seen_at) VALUES (?,?,?,?)",input.sessionId(),studentId,Timestamp.valueOf(now),Timestamp.valueOf(now));
            return result(input.sessionId(),studentId,0,true);
        }
        Map<String,Object> row=rows.getFirst();
        if(((Number)row.get("student_id")).longValue()!=studentId)throw new ApiException(HttpStatus.NOT_FOUND,"Không tìm thấy phiên học của bé.");
        double total=((Number)row.get("total_seconds")).doubleValue();
        if(row.get("ended_at")!=null)return result(input.sessionId(),studentId,total,false);
        // START retries do not reset the timer or credit any time.
        if(input.event().equals("START"))return result(input.sessionId(),studentId,total,true);
        LocalDateTime last=time(row.get("last_seen_at"));
        LocalDateTime from=last.isAfter(now.minusSeconds(30))?last:now.minusSeconds(30);
        // Multiple active browser tabs must not credit overlapping wall-clock intervals twice.
        Timestamp credited=jdbc.queryForObject("SELECT MAX(credited_until_at) FROM reading_activity_sessions WHERE student_id=?",Timestamp.class,studentId);
        if(credited!=null&&credited.toLocalDateTime().isAfter(from))from=credited.toLocalDateTime();
        total+=Math.max(0,Math.min(30,Duration.between(from,now).toMillis()/1000.0));
        boolean active=!input.event().equals("END");
        jdbc.update("UPDATE reading_activity_sessions SET last_seen_at=?,credited_until_at=?,ended_at=?,total_seconds=? WHERE id=?",Timestamp.valueOf(now),Timestamp.valueOf(now),active?null:Timestamp.valueOf(now),total,input.sessionId());
        return result(input.sessionId(),studentId,total,active);
    }
    private ActivityResult result(String id,long studentId,double seconds,boolean active) {
        double all=jdbc.queryForObject("SELECT COALESCE(SUM(total_seconds),0) FROM reading_activity_sessions WHERE student_id=?",Double.class,studentId);
        return new ActivityResult(id,Math.round(seconds*1000)/1000.0,Math.round(all*1000)/1000.0,active);
    }
    private LocalDateTime time(Object value){return value instanceof Timestamp t?t.toLocalDateTime():(LocalDateTime)value;}
}
