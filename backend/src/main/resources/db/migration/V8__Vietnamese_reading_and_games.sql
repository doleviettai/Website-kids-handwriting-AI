-- Reading is independent of handwriting submissions, scoring and model tasks.
CREATE TABLE reading_attempts (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    student_id BIGINT NOT NULL,
    request_id CHAR(36) NOT NULL,
    payload_sha256 CHAR(64) NOT NULL,
    item_id VARCHAR(80) NOT NULL,
    lesson_id VARCHAR(80) NOT NULL,
    expected_text VARCHAR(255) NOT NULL,
    transcript TEXT NOT NULL,
    comparison_json JSON NOT NULL,
    is_matched BOOLEAN NOT NULL,
    duration_seconds DOUBLE NOT NULL,
    processing_time_ms DOUBLE NOT NULL,
    model_name VARCHAR(128) NOT NULL,
    model_sha256 CHAR(64) NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    UNIQUE KEY uk_reading_attempt_request (student_id,request_id),
    INDEX ix_reading_attempt_history (student_id,created_at,id),
    CONSTRAINT fk_reading_attempt_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;

CREATE TABLE reading_progress (
    student_id BIGINT NOT NULL,
    item_id VARCHAR(80) NOT NULL,
    attempts INT NOT NULL DEFAULT 0,
    matched_attempts INT NOT NULL DEFAULT 0,
    last_attempt_at DATETIME(6) NOT NULL,
    PRIMARY KEY (student_id,item_id),
    CONSTRAINT fk_reading_progress_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;

CREATE TABLE reading_game_sessions (
    id CHAR(36) NOT NULL PRIMARY KEY,
    student_id BIGINT NOT NULL,
    game_type VARCHAR(30) NOT NULL,
    difficulty TINYINT NOT NULL,
    plan_json JSON NOT NULL,
    answered TINYINT NOT NULL DEFAULT 0,
    correct TINYINT NOT NULL DEFAULT 0,
    stars TINYINT NOT NULL DEFAULT 0,
    xp INT NOT NULL DEFAULT 0,
    started_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    completed_at DATETIME(6),
    INDEX ix_reading_games_student (student_id,started_at),
    CONSTRAINT fk_reading_game_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;

CREATE TABLE reading_game_answers (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    session_id CHAR(36) NOT NULL,
    question_index TINYINT NOT NULL,
    request_id CHAR(36) NOT NULL,
    payload_sha256 CHAR(64) NOT NULL,
    is_correct BOOLEAN NOT NULL,
    reading_attempt_id BIGINT,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    UNIQUE KEY uk_reading_game_question (session_id,question_index),
    UNIQUE KEY uk_reading_game_request (session_id,request_id),
    UNIQUE KEY uk_reading_game_voice_attempt (reading_attempt_id),
    CONSTRAINT fk_reading_answer_session FOREIGN KEY (session_id) REFERENCES reading_game_sessions(id) ON DELETE CASCADE,
    CONSTRAINT fk_reading_answer_attempt FOREIGN KEY (reading_attempt_id) REFERENCES reading_attempts(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
