-- Plan AV (01/10/2026): the board reads the work in progress only, tasks not
-- done or done within TASK_BOARD_DONE_DAYS. This index lets D1 find them
-- without reading every task the club ever had.
CREATE INDEX IF NOT EXISTS idx_tasks_board ON tasks (status, done_at);
