-- A comment edited by its writer within five minutes (Plan DE B, 29/11/2026): when, so the conversation says "đã sửa".
-- Vietnam time, as every stored instant (0021); no default: a comment not edited has none.
ALTER TABLE task_activity ADD COLUMN edited_at TEXT;
