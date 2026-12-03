package com.example.backend.service;

import com.example.backend.dto.LearningDtos.*;
import com.example.backend.entity.Student;
import com.example.backend.exception.ApiException;
import com.example.backend.repository.*;
import com.example.backend.util.VietnameseText;
import jakarta.persistence.EntityManager;
import java.time.Year;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service @RequiredArgsConstructor
public class StudentService {
    private final StudentRepository students;
    private final UserRepository users;
    private final JdbcTemplate jdbc;
    private final EntityManager entityManager;

    @Transactional(readOnly = true)
    public List<StudentResponse> list(long parentId) {
        return students.findByParent_IdOrderByCreatedAtAsc(parentId).stream().map(this::response).toList();
    }

    @Transactional
    public StudentResponse create(long parentId, StudentRequest request) {
        Student student = new Student();
        student.setParent(users.findById(parentId).orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Tài khoản không còn tồn tại.")));
        apply(student, request);
        return response(students.saveAndFlush(student));
    }

    @Transactional
    public StudentResponse update(long parentId, long id, StudentRequest request) {
        Student student = requireOwned(parentId, id);
        if (request.gradeLevel() != null && student.getGradeLevel() != null
                && request.gradeLevel() != student.getGradeLevel()) {
            List<String> enrolledMismatch = jdbc.queryForList("""
                    SELECT c.name FROM classroom_enrollments ce
                    JOIN classrooms c ON c.id = ce.classroom_id
                    WHERE ce.student_id = ? AND c.grade_level <> ?
                    """, String.class, id, request.gradeLevel().name());
            if (!enrolledMismatch.isEmpty()) {
                throw new ApiException(HttpStatus.CONFLICT,
                        "Bé đang tham gia lớp " + String.join(", ", enrolledMismatch)
                                + ", không thể đổi khối lớp lúc này.");
            }
            List<String> pendingMismatch = jdbc.queryForList("""
                    SELECT c.name FROM classroom_join_requests jr
                    JOIN classrooms c ON c.id = jr.classroom_id
                    WHERE jr.student_id = ? AND jr.status = 'PENDING' AND c.grade_level <> ?
                    """, String.class, id, request.gradeLevel().name());
            if (!pendingMismatch.isEmpty()) {
                throw new ApiException(HttpStatus.CONFLICT,
                        "Bé đang có yêu cầu xin vào lớp " + String.join(", ", pendingMismatch)
                                + " chờ duyệt, không thể đổi khối lớp lúc này.");
            }
        }
        apply(student, request);
        return response(students.saveAndFlush(student));
    }

    @Transactional
    public void delete(long parentId, long id) {
        Student student = requireOwned(parentId, id);
        Long history = jdbc.queryForObject("SELECT COUNT(*) FROM submissions WHERE student_id=?", Long.class, id);
        Long progress = jdbc.queryForObject("SELECT COUNT(*) FROM student_progress WHERE student_id=?", Long.class, id);
        Long reading = jdbc.queryForObject("SELECT COUNT(*) FROM reading_attempts WHERE student_id=?", Long.class, id);
        Long games = jdbc.queryForObject("SELECT COUNT(*) FROM reading_game_sessions WHERE student_id=?", Long.class, id);
        Long learning = jdbc.queryForObject("SELECT COUNT(*) FROM learning_sessions WHERE student_id=?", Long.class, id);
        Long evaluations = jdbc.queryForObject("""
                SELECT COUNT(*) FROM student_evaluations ev
                JOIN classroom_enrollments ce ON ce.id = ev.enrollment_id
                WHERE ce.student_id = ?
                """, Long.class, id);
        if (history > 0 || progress > 0 || reading > 0 || games > 0 || learning > 0 || evaluations > 0)
            throw new ApiException(HttpStatus.CONFLICT, "Hồ sơ đã có lịch sử học hoặc bài chấm lớp học. Ba mẹ có thể chỉnh sửa để giữ lại quá trình của bé.");
        entityManager.flush();
        jdbc.update("DELETE pi FROM practice_plan_items pi JOIN practice_plans p ON p.id=pi.plan_id WHERE p.student_id=?", id);
        jdbc.update("DELETE FROM practice_plans WHERE student_id=?", id);
        jdbc.update("DELETE FROM student_goals WHERE student_id=?", id);
        jdbc.update("DELETE FROM notifications WHERE student_id=?", id);
        jdbc.update("DELETE FROM classroom_join_requests WHERE student_id=?", id);
        jdbc.update("UPDATE classroom_enrollments SET student_id=NULL WHERE student_id=?", id);
        jdbc.update("DELETE FROM students WHERE id=?", id);
        entityManager.clear();
    }

    @Transactional(readOnly = true)
    public Student requireOwned(long parentId, long id) {
        return students.findByIdAndParent_Id(id, parentId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy hồ sơ bé trong tài khoản của ba mẹ."));
    }

    private void apply(Student student, StudentRequest request) {
        if (request.birthYear() > Year.now().getValue()) throw new ApiException(HttpStatus.BAD_REQUEST, "Năm sinh không thể lớn hơn năm hiện tại.");
        student.setNickname(VietnameseText.nfc(request.nickname()).trim());
        student.setBirthYear(request.birthYear());
        student.setGradeLevel(request.gradeLevel());
    }

    private StudentResponse response(Student student) {
        return new StudentResponse(student.getId(), student.getNickname(), student.getBirthYear(), student.getGradeLevel(), student.getCreatedAt());
    }
}
