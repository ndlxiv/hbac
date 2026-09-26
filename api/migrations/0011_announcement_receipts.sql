-- Read receipts for announcements (Plan I, 27/09/2026).
--
-- An announcement can ask for confirmation: its inbox copies are then left
-- alone by "mark all as read", so a copy counts as read only when its member
-- opened it or pressed "Xác nhận đã đọc" on it. The flag is copied onto each
-- inbox row so the member-scoped inbox queries never join announcements.
--
-- Nothing deletes notifications any more: members cannot delete their own,
-- and the 90-day retention sweep is gone, so the list of who read what stays.
ALTER TABLE announcements ADD COLUMN require_ack INTEGER NOT NULL DEFAULT 0 CHECK (require_ack IN (0, 1));
ALTER TABLE notifications ADD COLUMN requires_ack INTEGER NOT NULL DEFAULT 0 CHECK (requires_ack IN (0, 1));
