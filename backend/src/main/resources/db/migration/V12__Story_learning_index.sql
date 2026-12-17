-- Story reuses learning_sessions and learning_answers. No duplicate history tables.
-- Snapshot grade, lesson, viewing evidence and quiz plan live in existing JSON fields.
CREATE INDEX ix_learning_story_history ON learning_sessions (student_id, domain, activity_type, started_at);
