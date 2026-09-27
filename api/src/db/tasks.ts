import type { TaskActivityKind, TaskInput, TaskPriority, TaskStatus } from '@hbac/contract';

/** Tasks, their assignees and their timeline: the only place their SQL lives. */

export interface TaskRow {
  id: number;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  due_date: string | null;
  links: string;
  created_by: number;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  done_at: string | null;
  comment_count: number;
}

export interface AssigneeRow {
  task_id: number;
  member_id: number;
  full_name: string;
}

export interface ActivityRow {
  id: number;
  kind: TaskActivityKind;
  member_id: number;
  full_name: string;
  body: string;
  from_status: TaskStatus | null;
  to_status: TaskStatus | null;
  created_at: string;
}

const SELECT_TASK = `
  SELECT t.id, t.title, t.description, t.status, t.priority, t.due_date, t.links, t.created_by,
         m.full_name AS created_by_name, t.created_at, t.updated_at, t.done_at,
         (SELECT COUNT(*) FROM task_activity a WHERE a.task_id = t.id AND a.kind = 'comment') AS comment_count
  FROM tasks t JOIN members m ON m.id = t.created_by`;

const SELECT_ASSIGNEES = `
  SELECT ta.task_id, ta.member_id, m.full_name
  FROM task_assignees ta JOIN members m ON m.id = ta.member_id`;

/** Every write below appends this to its batch, so the board's number moves whenever anything on it does. */
const bump = (db: D1Database) => db.prepare('UPDATE task_board SET rev = rev + 1 WHERE id = 1');

/** The board's current number: one row. */
export async function boardRev(db: D1Database): Promise<number> {
  return (await db.prepare('SELECT rev FROM task_board WHERE id = 1').first<{ rev: number }>())?.rev ?? 0;
}

/** The whole board with its assignees and its number, in one round trip. */
export async function listTaskRows(
  db: D1Database,
  limit = 1000,
): Promise<{ rev: number; tasks: TaskRow[]; assignees: AssigneeRow[] }> {
  const [rev, tasks, assignees] = await db.batch([
    db.prepare('SELECT rev FROM task_board WHERE id = 1'),
    db.prepare(`${SELECT_TASK} ORDER BY t.updated_at DESC, t.id DESC LIMIT ?`).bind(limit),
    db.prepare(`${SELECT_ASSIGNEES} ORDER BY m.full_name`),
  ]);
  return {
    rev: ((rev?.results ?? [])[0] as { rev: number } | undefined)?.rev ?? 0,
    tasks: (tasks?.results ?? []) as TaskRow[],
    assignees: (assignees?.results ?? []) as AssigneeRow[],
  };
}

export async function getTaskRow(db: D1Database, id: number): Promise<{ task: TaskRow | null; assignees: AssigneeRow[] }> {
  const [task, assignees] = await db.batch([
    db.prepare(`${SELECT_TASK} WHERE t.id = ?`).bind(id),
    db.prepare(`${SELECT_ASSIGNEES} WHERE ta.task_id = ? ORDER BY m.full_name`).bind(id),
  ]);
  return { task: ((task?.results ?? [])[0] as TaskRow | undefined) ?? null, assignees: (assignees?.results ?? []) as AssigneeRow[] };
}

export async function listActivity(db: D1Database, taskId: number): Promise<ActivityRow[]> {
  const { results } = await db
    .prepare(
      `SELECT a.id, a.kind, a.member_id, m.full_name, a.body, a.from_status, a.to_status, a.created_at
       FROM task_activity a JOIN members m ON m.id = a.member_id
       WHERE a.task_id = ? ORDER BY a.id`,
    )
    .bind(taskId)
    .all<ActivityRow>();
  return results;
}

/** Of these ids, the ones that are current members able to sign in: the only people a task can go to. */
export async function currentMemberIds(db: D1Database, ids: number[]): Promise<number[]> {
  if (ids.length === 0) return [];
  const { results } = await db
    .prepare(`SELECT id FROM members WHERE active = 1 AND status = 'active' AND id IN (${ids.map(() => '?').join(', ')})`)
    .bind(...ids)
    .all<{ id: number }>();
  return results.map((r) => r.id);
}

/** Names of these members, for the timeline. */
export async function memberNames(db: D1Database, ids: number[]): Promise<Map<number, string>> {
  if (ids.length === 0) return new Map();
  const { results } = await db
    .prepare(`SELECT id, full_name FROM members WHERE id IN (${ids.map(() => '?').join(', ')})`)
    .bind(...ids)
    .all<{ id: number; full_name: string }>();
  return new Map(results.map((r) => [r.id, r.full_name]));
}

/**
 * The task, its assignees and its 'created' line, in one atomic batch. The new
 * id only exists inside the batch, so the later statements read it from
 * sqlite_sequence (tasks uses AUTOINCREMENT; the batch is one transaction).
 */
export async function insertTask(db: D1Database, t: TaskInput, createdBy: number): Promise<number> {
  const NEW_ID = "(SELECT seq FROM sqlite_sequence WHERE name = 'tasks')";
  const ids = t.assigneeIds.map(Number);
  const res = await db.batch([
    db
      .prepare('INSERT INTO tasks (title, description, priority, due_date, links, created_by) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(t.title, t.description, t.priority, t.dueDate, JSON.stringify(t.links), createdBy),
    db.prepare(`INSERT INTO task_assignees (task_id, member_id) VALUES ${ids.map(() => `(${NEW_ID}, ?)`).join(', ')}`).bind(...ids),
    db.prepare(`INSERT INTO task_activity (task_id, member_id, kind) VALUES (${NEW_ID}, ?, 'created')`).bind(createdBy),
    bump(db),
  ]);
  return Number(res[0]?.meta.last_row_id);
}

/** Fields, assignees and the 'edit' line together. */
export async function updateTaskRow(db: D1Database, id: number, t: TaskInput, by: number, summary: string): Promise<void> {
  const ids = t.assigneeIds.map(Number);
  const stmts: D1PreparedStatement[] = [
    db
      .prepare(
        `UPDATE tasks SET title = ?, description = ?, priority = ?, due_date = ?, links = ?, updated_at = datetime('now')
         WHERE id = ?`,
      )
      .bind(t.title, t.description, t.priority, t.dueDate, JSON.stringify(t.links), id),
    db
      .prepare(`DELETE FROM task_assignees WHERE task_id = ? AND member_id NOT IN (${ids.map(() => '?').join(', ')})`)
      .bind(id, ...ids),
    db
      .prepare(`INSERT OR IGNORE INTO task_assignees (task_id, member_id) VALUES ${ids.map(() => '(?, ?)').join(', ')}`)
      .bind(...ids.flatMap((m) => [id, m])),
    bump(db),
  ];
  if (summary) {
    stmts.push(db.prepare("INSERT INTO task_activity (task_id, member_id, kind, body) VALUES (?, ?, 'edit', ?)").bind(id, by, summary));
  }
  await db.batch(stmts);
}

/**
 * Moves a task, only if it is still where the caller saw it. Returns false
 * when someone else moved it first (nothing written).
 */
export async function moveTaskRow(
  db: D1Database,
  id: number,
  from: TaskStatus,
  to: TaskStatus,
  by: number,
  note: string,
): Promise<boolean> {
  const [update] = await db.batch([
    db
      .prepare(
        `UPDATE tasks SET status = ?, updated_at = datetime('now'),
                done_at = CASE WHEN ? = 'done' THEN datetime('now') ELSE NULL END
         WHERE id = ? AND status = ?`,
      )
      .bind(to, to, id, from),
    // Written only when the update above matched: the task now has the new status and this is its latest line.
    db
      .prepare(
        `INSERT INTO task_activity (task_id, member_id, kind, body, from_status, to_status)
         SELECT ?, ?, 'status', ?, ?, ? WHERE changes() > 0`,
      )
      .bind(id, by, note, from, to),
    // Only when the task actually moved (the line above was written).
    db.prepare('UPDATE task_board SET rev = rev + 1 WHERE id = 1 AND changes() > 0'),
  ]);
  return (update?.meta.changes ?? 0) > 0;
}

/** Everyone who has commented on a task: they follow the discussion. */
export async function commenterIds(db: D1Database, taskId: number): Promise<number[]> {
  const { results } = await db
    .prepare("SELECT DISTINCT member_id FROM task_activity WHERE task_id = ? AND kind = 'comment'")
    .bind(taskId)
    .all<{ member_id: number }>();
  return results.map((r) => r.member_id);
}

export async function insertComment(db: D1Database, taskId: number, by: number, body: string): Promise<void> {
  await db.batch([
    db.prepare("INSERT INTO task_activity (task_id, member_id, kind, body) VALUES (?, ?, 'comment', ?)").bind(taskId, by, body),
    db.prepare("UPDATE tasks SET updated_at = datetime('now') WHERE id = ?").bind(taskId),
    bump(db),
  ]);
}

/** Removes the task and, by cascade, its assignees and timeline. */
export async function deleteTaskRow(db: D1Database, id: number): Promise<void> {
  await db.batch([db.prepare('DELETE FROM tasks WHERE id = ?').bind(id), bump(db)]);
}

/** Tasks due on `date` that nobody has submitted yet, with who is on them. */
export async function tasksDueOn(db: D1Database, date: string): Promise<Array<{ id: number; title: string; member_id: number }>> {
  const { results } = await db
    .prepare(
      `SELECT t.id, t.title, ta.member_id
       FROM tasks t JOIN task_assignees ta ON ta.task_id = t.id JOIN members m ON m.id = ta.member_id
       WHERE t.due_date = ? AND t.status IN ('todo', 'doing') AND m.active = 1 AND m.status = 'active'`,
    )
    .bind(date)
    .all<{ id: number; title: string; member_id: number }>();
  return results;
}

/** The nav count: assigned and not yet submitted, plus the caller's own tasks awaiting review. */
export function tasksForMeStatement(db: D1Database, memberId: number): D1PreparedStatement {
  return db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM task_assignees ta JOIN tasks t ON t.id = ta.task_id
          WHERE ta.member_id = ? AND t.status IN ('todo', 'doing'))
       + (SELECT COUNT(*) FROM tasks WHERE created_by = ? AND status = 'review') AS n`,
    )
    .bind(memberId, memberId);
}
