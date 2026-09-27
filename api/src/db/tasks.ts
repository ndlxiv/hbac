import type { ProjectInput, ProjectKind, ProjectRole, TaskActivityKind, TaskInput, TaskPriority, TaskStatus } from '@hbac/contract';

/** Projects, their members, tasks, assignees and timelines: the only place their SQL lives. */

export interface ProjectRow {
  id: number;
  name: string;
  description: string;
  kind: ProjectKind;
  gen_name: string | null;
  /** 1 while its gen is the current one (always 1 for events). */
  gen_current: number;
  starts_on: string | null;
  ends_on: string | null;
  archived_at: string | null;
  created_by: number;
  created_by_name: string;
}

export interface ProjectMemberRow {
  project_id: number;
  member_id: number;
  full_name: string;
  role: ProjectRole;
}

export interface TaskRow {
  id: number;
  project_id: number;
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
  SELECT t.id, t.project_id, t.title, t.description, t.status, t.priority, t.due_date, t.links, t.created_by,
         m.full_name AS created_by_name, t.created_at, t.updated_at, t.done_at,
         (SELECT COUNT(*) FROM task_activity a WHERE a.task_id = t.id AND a.kind = 'comment') AS comment_count
  FROM tasks t JOIN members m ON m.id = t.created_by`;

const SELECT_PROJECT = `
  SELECT p.id, p.name, p.description, p.kind, g.name AS gen_name,
         CASE WHEN p.gen_id IS NULL OR g.status = 'current' THEN 1 ELSE 0 END AS gen_current,
         p.starts_on, p.ends_on, p.archived_at, p.created_by, m.full_name AS created_by_name
  FROM projects p JOIN members m ON m.id = p.created_by LEFT JOIN generations g ON g.id = p.gen_id`;

/** A team project belongs to the gen it was made in; an event to none. */
const GEN_OF = (kind: ProjectKind) => (kind === 'team' ? "(SELECT id FROM generations WHERE status = 'current')" : 'NULL');

const SELECT_PROJECT_MEMBERS = `
  SELECT pm.project_id, pm.member_id, m.full_name, pm.role
  FROM project_members pm JOIN members m ON m.id = pm.member_id`;

const SELECT_ASSIGNEES = `
  SELECT ta.task_id, ta.member_id, m.full_name
  FROM task_assignees ta JOIN members m ON m.id = ta.member_id`;

/** Every write below appends this to its batch, so the board's number moves whenever anything on it does. */
const bump = (db: D1Database) => db.prepare('UPDATE task_board SET rev = rev + 1 WHERE id = 1');

/** The board's current number: one row. */
export async function boardRev(db: D1Database): Promise<number> {
  return (await db.prepare('SELECT rev FROM task_board WHERE id = 1').first<{ rev: number }>())?.rev ?? 0;
}

/** Every project, its members, every task and its assignees, and the board's number: one round trip. */
export async function listTaskRows(
  db: D1Database,
  limit = 1000,
): Promise<{ rev: number; projects: ProjectRow[]; members: ProjectMemberRow[]; tasks: TaskRow[]; assignees: AssigneeRow[] }> {
  const [rev, projects, members, tasks, assignees] = await db.batch([
    db.prepare('SELECT rev FROM task_board WHERE id = 1'),
    db.prepare(`${SELECT_PROJECT} ORDER BY p.name COLLATE NOCASE`),
    db.prepare(`${SELECT_PROJECT_MEMBERS} ORDER BY pm.role, m.full_name`),
    db.prepare(`${SELECT_TASK} ORDER BY t.updated_at DESC, t.id DESC LIMIT ?`).bind(limit),
    db.prepare(`${SELECT_ASSIGNEES} ORDER BY m.full_name`),
  ]);
  return {
    rev: ((rev?.results ?? [])[0] as { rev: number } | undefined)?.rev ?? 0,
    projects: (projects?.results ?? []) as ProjectRow[],
    members: (members?.results ?? []) as ProjectMemberRow[],
    tasks: (tasks?.results ?? []) as TaskRow[],
    assignees: (assignees?.results ?? []) as AssigneeRow[],
  };
}

export async function getProjectRow(db: D1Database, id: number): Promise<{ project: ProjectRow | null; members: ProjectMemberRow[] }> {
  const [project, members] = await db.batch([
    db.prepare(`${SELECT_PROJECT} WHERE p.id = ?`).bind(id),
    db.prepare(`${SELECT_PROJECT_MEMBERS} WHERE pm.project_id = ? ORDER BY pm.role, m.full_name`).bind(id),
  ]);
  return {
    project: ((project?.results ?? [])[0] as ProjectRow | undefined) ?? null,
    members: (members?.results ?? []) as ProjectMemberRow[],
  };
}

/** The caller's role in a project (null when not a member) and whether it is archived. */
export async function projectRoleOf(db: D1Database, projectId: number, memberId: number): Promise<{ role: ProjectRole | null; archived: boolean }> {
  const row = await db
    .prepare(
      `SELECT (SELECT role FROM project_members WHERE project_id = p.id AND member_id = ?) AS role, p.archived_at
       FROM projects p WHERE p.id = ?`,
    )
    .bind(memberId, projectId)
    .first<{ role: ProjectRole | null; archived_at: string | null }>();
  return { role: row?.role ?? null, archived: Boolean(row?.archived_at) };
}

/** 2 parameters per member row: 40 rows keeps a statement well under D1's 100-parameter limit. */
const MEMBERS_PER_INSERT = 40;

function memberUpserts(db: D1Database, projectId: number | string, members: ProjectInput['members']): D1PreparedStatement[] {
  const out: D1PreparedStatement[] = [];
  for (let i = 0; i < members.length; i += MEMBERS_PER_INSERT) {
    const chunk = members.slice(i, i + MEMBERS_PER_INSERT);
    out.push(
      db
        .prepare(
          `INSERT INTO project_members (project_id, member_id, role) VALUES ${chunk.map(() => `(${projectId}, ?, ?)`).join(', ')}
           ON CONFLICT (project_id, member_id) DO UPDATE SET role = excluded.role`,
        )
        .bind(...chunk.flatMap((m) => [Number(m.memberId), m.role])),
    );
  }
  return out;
}

/** The project and its members in one batch; the new id is read from sqlite_sequence inside it. */
export async function insertProject(db: D1Database, p: ProjectInput, createdBy: number): Promise<number> {
  const NEW_ID = "(SELECT seq FROM sqlite_sequence WHERE name = 'projects')";
  const res = await db.batch([
    db
      .prepare(`INSERT INTO projects (name, description, kind, gen_id, starts_on, ends_on, created_by) VALUES (?, ?, ?, ${GEN_OF(p.kind)}, ?, ?, ?)`)
      .bind(p.name, p.description, p.kind, p.startsOn, p.endsOn, createdBy),
    ...memberUpserts(db, NEW_ID, p.members),
    bump(db),
  ]);
  return Number(res[0]?.meta.last_row_id);
}

export async function updateProjectRow(db: D1Database, id: number, p: ProjectInput): Promise<void> {
  const keep = p.members.map((m) => Number(m.memberId));
  await db.batch([
    // A project turned into a team's joins the current gen; one that stays a team's keeps its gen.
    db
      .prepare(
        `UPDATE projects SET name = ?, description = ?, kind = ?, starts_on = ?, ends_on = ?,
                gen_id = CASE WHEN kind = ? AND gen_id IS NOT NULL THEN gen_id ELSE ${GEN_OF(p.kind)} END
         WHERE id = ?`,
      )
      .bind(p.name, p.description, p.kind, p.startsOn, p.endsOn, p.kind, id),
    db.prepare(`DELETE FROM project_members WHERE project_id = ? AND member_id NOT IN (${keep.map(() => '?').join(', ')})`).bind(id, ...keep),
    ...memberUpserts(db, id, p.members),
    bump(db),
  ]);
}

/** Deletes a project that has no tasks; returns how many tasks stopped it (0 = deleted). */
export async function deleteProjectRow(db: D1Database, id: number): Promise<number> {
  const n = (await db.prepare('SELECT COUNT(*) AS n FROM tasks WHERE project_id = ?').bind(id).first<{ n: number }>())?.n ?? 0;
  if (n === 0) await db.batch([db.prepare('DELETE FROM projects WHERE id = ?').bind(id), bump(db)]);
  return n;
}

/** Archives a project (read-only from now on) or reopens it. */
export async function setProjectArchived(db: D1Database, id: number, archived: boolean): Promise<void> {
  await db.batch([
    db.prepare(`UPDATE projects SET archived_at = ${archived ? "datetime('now')" : 'NULL'} WHERE id = ?`).bind(id),
    bump(db),
  ]);
}

/** Unfinished tasks in a project still assigned to any of these members: they must be reassigned first. */
export async function openAssignments(db: D1Database, projectId: number, memberIds: number[]): Promise<string[]> {
  if (memberIds.length === 0) return [];
  const { results } = await db
    .prepare(
      `SELECT DISTINCT t.title FROM tasks t JOIN task_assignees ta ON ta.task_id = t.id
       WHERE t.project_id = ? AND t.status != 'done' AND ta.member_id IN (${memberIds.map(() => '?').join(', ')})
       ORDER BY t.title LIMIT 5`,
    )
    .bind(projectId, ...memberIds)
    .all<{ title: string }>();
  return results.map((r) => r.title);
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
export async function insertTask(db: D1Database, projectId: number, t: TaskInput, createdBy: number): Promise<number> {
  const NEW_ID = "(SELECT seq FROM sqlite_sequence WHERE name = 'tasks')";
  const ids = t.assigneeIds.map(Number);
  const res = await db.batch([
    db
      .prepare('INSERT INTO tasks (project_id, title, description, priority, due_date, links, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(projectId, t.title, t.description, t.priority, t.dueDate, JSON.stringify(t.links), createdBy),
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

/** Tasks due on `date` that nobody has submitted yet, with who is on them. Archived projects are left alone. */
export async function tasksDueOn(db: D1Database, date: string): Promise<Array<{ id: number; title: string; member_id: number }>> {
  const { results } = await db
    .prepare(
      `SELECT t.id, t.title, ta.member_id
       FROM tasks t JOIN projects p ON p.id = t.project_id AND p.archived_at IS NULL
            JOIN task_assignees ta ON ta.task_id = t.id JOIN members m ON m.id = ta.member_id
       WHERE t.due_date = ? AND t.status IN ('todo', 'doing') AND m.active = 1 AND m.status = 'active'`,
    )
    .bind(date)
    .all<{ id: number; title: string; member_id: number }>();
  return results;
}

/** Managers of a project who are still current members: they review its submitted tasks. */
export async function projectManagerIds(db: D1Database, projectId: number): Promise<number[]> {
  const { results } = await db
    .prepare(
      `SELECT pm.member_id FROM project_members pm JOIN members m ON m.id = pm.member_id
       WHERE pm.project_id = ? AND pm.role = 'manager' AND m.active = 1 AND m.status = 'active'`,
    )
    .bind(projectId)
    .all<{ member_id: number }>();
  return results.map((r) => r.member_id);
}

/**
 * Someone leaving the club, as statements for the caller's batch: out of every
 * project, and off the unfinished tasks they were on. Finished tasks keep them,
 * as the record of who did the work.
 */
export function releaseMemberStatements(db: D1Database, memberIds: number[]): D1PreparedStatement[] {
  const out: D1PreparedStatement[] = [];
  // 90 ids per statement: under D1's 100-parameter limit.
  for (let i = 0; i < memberIds.length; i += 90) {
    const ids = memberIds.slice(i, i + 90);
    const list = ids.map(() => '?').join(', ');
    out.push(
      db.prepare(`DELETE FROM task_assignees WHERE member_id IN (${list}) AND task_id IN (SELECT id FROM tasks WHERE status != 'done')`).bind(...ids),
      db.prepare(`DELETE FROM project_members WHERE member_id IN (${list})`).bind(...ids),
    );
  }
  if (out.length) out.push(bump(db));
  return out;
}

/** Unfinished tasks, in open projects, that nobody is on any more: their managers must reassign them. */
export async function unassignedOpenTasks(db: D1Database, taskIds: number[]): Promise<Array<{ id: number; title: string; project_id: number }>> {
  if (taskIds.length === 0) return [];
  const { results } = await db
    .prepare(
      `SELECT t.id, t.title, t.project_id FROM tasks t JOIN projects p ON p.id = t.project_id AND p.archived_at IS NULL
       WHERE t.status != 'done' AND t.id IN (${taskIds.map(() => '?').join(', ')})
         AND NOT EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = t.id)`,
    )
    .bind(...taskIds)
    .all<{ id: number; title: string; project_id: number }>();
  return results;
}

/** The unfinished tasks these members are on, before they leave. */
export async function openTaskIdsOf(db: D1Database, memberIds: number[]): Promise<number[]> {
  if (memberIds.length === 0) return [];
  const { results } = await db
    .prepare(
      `SELECT DISTINCT ta.task_id FROM task_assignees ta JOIN tasks t ON t.id = ta.task_id
       WHERE t.status != 'done' AND ta.member_id IN (${memberIds.map(() => '?').join(', ')})`,
    )
    .bind(...memberIds)
    .all<{ task_id: number }>();
  return results.map((r) => r.task_id);
}

/** The nav count: assigned and not yet submitted, plus submitted tasks in projects the caller manages. Archived projects do not count. */
export function tasksForMeStatement(db: D1Database, memberId: number): D1PreparedStatement {
  return db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM task_assignees ta JOIN tasks t ON t.id = ta.task_id
            JOIN projects p ON p.id = t.project_id AND p.archived_at IS NULL
          WHERE ta.member_id = ? AND t.status IN ('todo', 'doing'))
       + (SELECT COUNT(*) FROM project_members pm JOIN tasks t ON t.project_id = pm.project_id AND t.status = 'review'
            JOIN projects p ON p.id = pm.project_id AND p.archived_at IS NULL
          WHERE pm.member_id = ? AND pm.role = 'manager') AS n`,
    )
    .bind(memberId, memberId);
}
