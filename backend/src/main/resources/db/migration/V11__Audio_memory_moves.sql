-- Each server-verified card reveal has an idempotency ledger independent of scored rounds.
CREATE TABLE learning_memory_moves (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    session_id CHAR(36) NOT NULL,
    question_index TINYINT NOT NULL,
    request_id CHAR(36) NOT NULL,
    payload_sha256 CHAR(64) NOT NULL,
    card_id VARCHAR(80) NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    UNIQUE KEY uk_learning_memory_request (session_id,request_id),
    CONSTRAINT fk_learning_memory_session FOREIGN KEY (session_id) REFERENCES learning_sessions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs;
