-- Seek to the next page of each activity source without sorting its entire history.
CREATE INDEX idx_home_task_activity ON task_activity (created_at DESC, kind DESC, id DESC)
  WHERE kind IN ('comment', 'status');
CREATE INDEX idx_home_announcements ON announcements (created_at DESC, id DESC);
CREATE INDEX idx_home_announcement_recipient ON notifications (announcement_id, member_id);
CREATE INDEX idx_home_events ON events (created_at DESC, id DESC);
CREATE INDEX idx_home_docs ON docs (updated_at DESC, id DESC);
