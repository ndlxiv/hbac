-- Leaving the club now takes a member out of their projects and off their
-- unfinished tasks (27/09/2026). Apply the same to those who left before:
-- finished tasks keep them, as the record of who did the work.
DELETE FROM task_assignees
WHERE member_id IN (SELECT id FROM members WHERE status = 'alumni')
  AND task_id IN (SELECT id FROM tasks WHERE status != 'done');
DELETE FROM project_members WHERE member_id IN (SELECT id FROM members WHERE status = 'alumni');
UPDATE task_board SET rev = rev + 1 WHERE id = 1;
