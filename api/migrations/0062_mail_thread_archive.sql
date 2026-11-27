ALTER TABLE mail_threads ADD COLUMN archived_at TEXT;
CREATE INDEX idx_mail_threads_archive ON mail_threads ((archived_at IS NOT NULL), last_at DESC, id DESC);
