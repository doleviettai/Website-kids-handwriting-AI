-- Server-timed activity heartbeats. Duration is never accepted from the browser.
CREATE TABLE reading_activity_sessions (
    id CHAR(36) NOT NULL PRIMARY KEY,
    student_id BIGINT NOT NULL,
    started_at DATETIME(6) NOT NULL,
    last_seen_at DATETIME(6) NOT NULL,
    credited_until_at DATETIME(6),
    ended_at DATETIME(6),
    total_seconds DOUBLE NOT NULL DEFAULT 0,
    INDEX ix_reading_activity_student (student_id,started_at),
    CONSTRAINT fk_reading_activity_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
