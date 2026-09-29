-- Plan AJ 1.4: a task carries its number of comments, kept by the batch that
-- writes a comment, instead of the board counting them again for each of up to
-- a thousand cards on every load. Comments are never deleted on their own (only
-- with their task), so the count only goes up. Adding a column rebuilds nothing.
ALTER TABLE tasks ADD COLUMN comment_count INTEGER NOT NULL DEFAULT 0;
UPDATE tasks SET comment_count = (SELECT COUNT(*) FROM task_activity a WHERE a.task_id = tasks.id AND a.kind = 'comment');
