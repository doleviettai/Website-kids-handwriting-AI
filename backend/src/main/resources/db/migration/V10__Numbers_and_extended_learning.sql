-- Shared family identities, independent activity results, no changes to handwriting models.
CREATE TABLE learning_preferences (
    student_id BIGINT NOT NULL PRIMARY KEY,
    age_band VARCHAR(3) NOT NULL DEFAULT '3-4',
    difficulty TINYINT NOT NULL DEFAULT 1,
    daily_minutes TINYINT NOT NULL DEFAULT 10,
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    CONSTRAINT fk_learning_prefs_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;

CREATE TABLE learning_sessions (
    id CHAR(36) NOT NULL PRIMARY KEY,
    student_id BIGINT NOT NULL,
    request_id CHAR(36) NOT NULL,
    payload_sha256 CHAR(64) NOT NULL,
    domain VARCHAR(20) NOT NULL,
    activity_type VARCHAR(40) NOT NULL,
    age_band VARCHAR(3) NOT NULL,
    difficulty TINYINT NOT NULL,
    plan_json JSON NOT NULL,
    state_json JSON,
    daily_date DATE,
    answered TINYINT NOT NULL DEFAULT 0,
    correct TINYINT NOT NULL DEFAULT 0,
    stars TINYINT NOT NULL DEFAULT 0,
    xp INT NOT NULL DEFAULT 0,
    started_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    completed_at DATETIME(6),
    UNIQUE KEY uk_learning_session_request (student_id,request_id),
    UNIQUE KEY uk_learning_daily (student_id,domain,daily_date),
    INDEX ix_learning_history (student_id,started_at,id),
    CONSTRAINT fk_learning_session_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;

CREATE TABLE learning_answers (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    session_id CHAR(36) NOT NULL,
    question_index TINYINT NOT NULL,
    request_id CHAR(36) NOT NULL,
    payload_sha256 CHAR(64) NOT NULL,
    item_key VARCHAR(100) NOT NULL,
    answer_json JSON NOT NULL,
    is_correct BOOLEAN NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    UNIQUE KEY uk_learning_answer_request (session_id,request_id),
    UNIQUE KEY uk_learning_answer_question (session_id,question_index),
    CONSTRAINT fk_learning_answer_session FOREIGN KEY (session_id) REFERENCES learning_sessions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;

CREATE TABLE learning_progress (
    student_id BIGINT NOT NULL,
    domain VARCHAR(20) NOT NULL,
    item_key VARCHAR(100) NOT NULL,
    attempts INT NOT NULL DEFAULT 0,
    correct_attempts INT NOT NULL DEFAULT 0,
    last_attempt_at DATETIME(6) NOT NULL,
    PRIMARY KEY (student_id,domain,item_key),
    CONSTRAINT fk_learning_progress_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
