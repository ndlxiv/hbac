import { archiveStatement, batchKeepingCopy } from './archive';
import { TASK_BOARD_DONE_DAYS, type ProjectInput, type ProjectKind, type ProjectRole, type TaskActivityKind, type TaskInput, type TaskPriority, type TaskStatus } from '@hbac/contract';

/** Projects, their members, tasks, assignees and timelines: the only place their SQL lives. */

export interface ProjectRow {
  id: number;
  public_id: string;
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
  team_id: number | null;
  /** "3,5" (GROUP_CONCAT), or null. */
  partner_team_ids: string | null;
  /** The event it is linked to (Plan DI D). */
  event_id: number | null;
  event_public_id: string | null;
  event_title: string | null;
}

export interface ProjectMemberRow {
  project_id: number;
  member_id: number;
  full_name: string;
  role: ProjectRole;
}

export interface TaskRow {
  id: number;
  public_id: string;
  project_id: number;
  title: string;
  /** Not read for the board (a card shows neither): only for one task. */
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  due_date: string | null;
  due_time: string | null;
  links: string;
  created_by: number;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  done_at: string | null;
  comment_count: number;
  /** The board's rows count links in SQL instead of carrying them. */
  link_count?: number;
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
  edited_at: string | null;
}

const SELECT_TASK = `
  SELECT t.id, t.public_id, t.project_id, t.title, t.description, t.status, t.priority, t.due_date, t.due_time, t.links, t.created_by,
         m.full_name AS created_by_name, t.created_at, t.updated_at, t.done_at,
         t.comment_count
  FROM tasks t JOIN members m ON m.id = t.created_by`;

/**
 * A card's row (Plan AE 3.3): no description and no link list, which the board
 * never shows; up to a thousand of them are read whenever the board changes.
 */
const SELECT_CARD = `
  SELECT t.id, t.public_id, t.project_id, t.title, '' AS description, t.status, t.priority, t.due_date, t.due_time, '[]' AS links,
         json_array_length(t.links) AS link_count, t.created_by,
         m.full_name AS created_by_name, t.created_at, t.updated_at, t.done_at,
         t.comment_count
  FROM tasks t JOIN members m ON m.id = t.created_by`;

const SELECT_PROJECT = `
  SELECT p.id, p.public_id, p.name, p.description, p.kind, g.name AS gen_name,
         CASE WHEN p.gen_id IS NULL OR g.status = 'current' THEN 1 ELSE 0 END AS gen_current,
         p.starts_on, p.ends_on, p.archived_at, p.created_by, m.full_name AS created_by_name, p.team_id,
         (SELECT group_concat(pt.team_id) FROM project_partner_teams pt WHERE pt.project_id = p.id) AS partner_team_ids,
         p.event_id, ev.public_id AS event_public_id, ev.title AS event_title
  FROM projects p JOIN members m ON m.id = p.created_by LEFT JOIN generations g ON g.id = p.gen_id LEFT JOIN events ev ON ev.id = p.event_id`;

/** The Ban taking part in a project (Plan U). */
const projectPartners = (db: D1Database, projectId: number | string, ids: number[]) =>
  ids.length === 0 ? [] : [db.prepare(`INSERT INTO project_partner_teams (project_id, team_id) VALUES ${ids.map(() => `(${projectId}, ?)`).join(', ')}`).bind(...ids)];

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

/**
 * What a write answers with (Plan AJ 1.2): the task as it now is, the timeline
 * line the write added and the board's new number, read at the end of the
 * write's own batch, so nothing else can land in between and no second round
 * trip is needed.
 */
export interface WrittenTask {
  rev: number;
  task: TaskRow | null;
  assignees: AssigneeRow[];
  activity: ActivityRow | null;
}

const SELECT_ACTIVITY = `
  SELECT a.id, a.kind, a.member_id, m.full_name, a.body, a.from_status, a.to_status, a.created_at, a.edited_at
  FROM task_activity a JOIN members m ON m.id = a.member_id`;

/** `idSql` is `?` (bound to `id`) or an expression the batch computes, like the id just inserted. */
function readBack(db: D1Database, idSql: string, id: number | null, withLine: boolean): D1PreparedStatement[] {
  const b = (st: D1PreparedStatement) => (id === null ? st : st.bind(id));
  return [
    b(db.prepare(`${SELECT_TASK} WHERE t.id = ${idSql}`)),
    b(db.prepare(`${SELECT_ASSIGNEES} WHERE ta.task_id = ${idSql} ORDER BY m.full_name`)),
    // The newest line of this task: the one this very batch wrote.
    withLine ? b(db.prepare(`${SELECT_ACTIVITY} WHERE a.task_id = ${idSql} ORDER BY a.id DESC LIMIT 1`)) : db.prepare('SELECT NULL WHERE 0'),
    db.prepare('SELECT rev FROM task_board WHERE id = 1'),
  ];
}

function written(res: D1Result[], withLine: boolean): WrittenTask {
  const [task, assignees, line, rev] = res.slice(-4);
  return {
    rev: ((rev?.results ?? [])[0] as { rev: number } | undefined)?.rev ?? 0,
    task: ((task?.results ?? [])[0] as TaskRow | undefined) ?? null,
    assignees: (assignees?.results ?? []) as AssigneeRow[],
    activity: withLine ? (((line?.results ?? [])[0] as ActivityRow | undefined) ?? null) : null,
  };
}

/** The board's number and the live channel's switch (Plan AJ): one row, the usual poll's only read. */
const REV_AND_SWITCH = `SELECT rev, (SELECT value FROM system_config WHERE key = 'TASKS_LIVE_ENABLED') AS live FROM task_board WHERE id = 1`;

export async function boardRev(db: D1Database): Promise<{ rev: number; live: string | null }> {
  const row = await db.prepare(REV_AND_SWITCH).first<{ rev: number; live: string | null }>();
  return { rev: row?.rev ?? 0, live: row?.live ?? null };
}

/**
 * On the board (Plan AV): not done, or done within TASK_BOARD_DONE_DAYS. Written
 * so idx_tasks_board answers it (two index searches), not a scan of every task
 * the club ever had. Archived projects' cards are left out after the read.
 */
const ON_BOARD = `(t.status IN ('todo', 'doing', 'review') OR (t.status = 'done' AND t.done_at >= datetime('now', '+7 hours', '-${TASK_BOARD_DONE_DAYS} days')))`;

/** Most cards the board carries; past it the board is cut and says so in the Worker's log. */
export const BOARD_LIMIT = 2000;

/**
 * Every project and its members, the board's tasks and their assignees, and
 * the board's number: one round trip.
 *
 * Names are joined here from one read of the members (Plan AV): joining them
 * row by row in SQL, and sorting there, made D1 read every row several times.
 * Measured on staging (502 tasks, 367 on the board): 4,865 rows read before,
 * 2,518 now, and it grows with the work in progress, not with the history.
 */
export async function listTaskRows(
  db: D1Database,
  limit = BOARD_LIMIT,
): Promise<{ rev: number; live: string | null; projects: ProjectRow[]; members: ProjectMemberRow[]; tasks: TaskRow[]; assignees: AssigneeRow[] }> {
  const [rev, projects, people, projectMembers, tasks, assignees] = await db.batch([
    db.prepare(REV_AND_SWITCH),
    db.prepare(`${SELECT_PROJECT} ORDER BY p.name COLLATE NOCASE`),
    db.prepare('SELECT id, full_name FROM members'),
    db.prepare('SELECT project_id, member_id, role FROM project_members'),
    db.prepare(
      `SELECT t.id, t.public_id, t.project_id, t.title, '' AS description, t.status, t.priority, t.due_date, t.due_time, '[]' AS links,
              json_array_length(t.links) AS link_count, t.created_by, t.created_at, t.updated_at, t.done_at, t.comment_count
       FROM tasks t WHERE ${ON_BOARD} ORDER BY t.updated_at DESC, t.id DESC LIMIT ?`,
    ).bind(limit),
    db.prepare(`SELECT ta.task_id, ta.member_id FROM tasks t JOIN task_assignees ta ON ta.task_id = t.id WHERE ${ON_BOARD}`),
  ]);
  const name = new Map(((people?.results ?? []) as Array<{ id: number; full_name: string }>).map((m) => [m.id, m.full_name]));
  const projectRows = (projects?.results ?? []) as ProjectRow[];
  const archived = new Set(projectRows.filter((p) => p.archived_at).map((p) => p.id));
  const byName = (a: { full_name: string }, b: { full_name: string }) => (a.full_name < b.full_name ? -1 : a.full_name > b.full_name ? 1 : 0);
  const cards = ((tasks?.results ?? []) as Array<Omit<TaskRow, 'created_by_name'>>)
    .filter((t) => !archived.has(t.project_id))
    .map((t) => ({ ...t, created_by_name: name.get(t.created_by) ?? '' }) as TaskRow);
  return {
    rev: ((rev?.results ?? [])[0] as { rev: number } | undefined)?.rev ?? 0,
    live: ((rev?.results ?? [])[0] as { live: string | null } | undefined)?.live ?? null,
    projects: projectRows,
    // As SQL ordered them before: managers first, then by name.
    members: ((projectMembers?.results ?? []) as Array<Omit<ProjectMemberRow, 'full_name'>>)
      .map((m) => ({ ...m, full_name: name.get(m.member_id) ?? '' }) as ProjectMemberRow)
      .sort((a, b) => (a.role === b.role ? byName(a, b) : a.role < b.role ? -1 : 1)),
    tasks: cards,
    assignees: ((assignees?.results ?? []) as Array<Omit<AssigneeRow, 'full_name'>>)
      .map((a) => ({ ...a, full_name: name.get(a.member_id) ?? '' }) as AssigneeRow)
      .sort(byName),
  };
}

/**
 * A project's tasks that are not on the board (Plan AV), newest first, a page at
 * a time by id: every task of an archived project, the older finished ones of
 * any other. One round trip.
 */
export async function historyRows(db: D1Database, projectId: number, before: number | null, limit: number): Promise<{ tasks: TaskRow[]; assignees: AssigneeRow[] }> {
  const page = `SELECT t.id FROM tasks t JOIN projects p ON p.id = t.project_id
    WHERE t.project_id = ${Number(projectId)} ${before ? `AND t.id < ${Number(before)}` : ''}
      AND (p.archived_at IS NOT NULL OR (t.status = 'done' AND (t.done_at IS NULL OR t.done_at < datetime('now', '+7 hours', '-${TASK_BOARD_DONE_DAYS} days'))))
    ORDER BY t.id DESC LIMIT ${Number(limit)}`;
  const [tasks, assignees] = await db.batch([
    db.prepare(`${SELECT_CARD} WHERE t.id IN (${page}) ORDER BY t.id DESC`),
    db.prepare(`${SELECT_ASSIGNEES} WHERE ta.task_id IN (${page}) ORDER BY m.full_name`),
  ]);
  return { tasks: (tasks?.results ?? []) as TaskRow[], assignees: (assignees?.results ?? []) as AssigneeRow[] };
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

/**
 * Everything a task write decides with, in one round trip (Plan AJ 1.1): the
 * task and its assignees, the caller's role in its project and whether that is
 * archived, and on request the project's members and which of `check` are
 * current members (the only people a task can go to).
 */
export interface TaskContext {
  task: TaskRow | null;
  assignees: AssigneeRow[];
  role: ProjectRole | null;
  archived: boolean;
  members: ProjectMemberRow[];
  current: number[];
}

export async function taskContext(
  db: D1Database,
  id: number,
  callerId: number,
  opts: { members?: boolean; check?: number[] } = {},
): Promise<TaskContext> {
  const check = opts.check ?? [];
  const stmts = [
    db.prepare(`${SELECT_TASK} WHERE t.id = ?`).bind(id),
    db.prepare(`${SELECT_ASSIGNEES} WHERE ta.task_id = ? ORDER BY m.full_name`).bind(id),
    db
      .prepare(
        `SELECT (SELECT role FROM project_members WHERE project_id = t.project_id AND member_id = ?) AS role, p.archived_at
         FROM tasks t JOIN projects p ON p.id = t.project_id WHERE t.id = ?`,
      )
      .bind(callerId, id),
  ];
  if (opts.members) {
    stmts.push(
      db.prepare(`${SELECT_PROJECT_MEMBERS} WHERE pm.project_id = (SELECT project_id FROM tasks WHERE id = ?) ORDER BY pm.role, m.full_name`).bind(id),
    );
  }
  if (check.length) stmts.push(currentStatement(db, check));
  const res = await db.batch(stmts);
  const at = (i: number) => (res[i]?.results ?? []) as unknown[];
  const where = at(2)[0] as { role: ProjectRole | null; archived_at: string | null } | undefined;
  return {
    task: (at(0)[0] as TaskRow | undefined) ?? null,
    assignees: at(1) as AssigneeRow[],
    role: where?.role ?? null,
    archived: Boolean(where?.archived_at),
    members: opts.members ? (at(3) as ProjectMemberRow[]) : [],
    current: check.length ? (at(opts.members ? 4 : 3) as Array<{ id: number }>).map((r) => r.id) : [],
  };
}

/** A project, its members and which of `check` are current members: what creating a task in it decides with, one round trip. */
export async function projectContext(
  db: D1Database,
  id: number,
  check: number[],
): Promise<{ project: ProjectRow | null; members: ProjectMemberRow[]; current: number[] }> {
  const [project, members, current] = await db.batch([
    db.prepare(`${SELECT_PROJECT} WHERE p.id = ?`).bind(id),
    db.prepare(`${SELECT_PROJECT_MEMBERS} WHERE pm.project_id = ? ORDER BY pm.role, m.full_name`).bind(id),
    ...(check.length ? [currentStatement(db, check)] : []),
  ]);
  return {
    project: ((project?.results ?? [])[0] as ProjectRow | undefined) ?? null,
    members: (members?.results ?? []) as ProjectMemberRow[],
    current: ((current?.results ?? []) as Array<{ id: number }>).map((r) => r.id),
  };
}

/**
 * A list of member ids as ONE bound parameter, read back with json_each: a
 * project has up to 200 members, and one placeholder each broke D1's
 * 100-parameter limit past 99 people ("too many SQL variables", 01/10/2026).
 */
const IN_IDS = 'IN (SELECT value FROM json_each(?))';
const idsParam = (ids: number[]) => JSON.stringify(ids.map(Number));

const currentStatement = (db: D1Database, ids: number[]) =>
  db.prepare(`SELECT id FROM members WHERE active = 1 AND status = 'active' AND id ${IN_IDS}`).bind(idsParam(ids));

/** 2 parameters per member row: 40 rows keeps a statement well under D1's 100-parameter limit. */
const MEMBERS_PER_INSERT = 40;

function memberUpserts(db: D1Database, projectId: number | string, members: ProjectInput['members']): D1PreparedStatement[] {
  const out: D1PreparedStatement[] = [];
  for (let i = 0; i < members.length; i += MEMBERS_PER_INSERT) {
    const chunk = members.slice(i, i + MEMBERS_PER_INSERT);
    out.push(
      db
        .prepare(
          `INSERT INTO project_members (project_id, member_id, role, joined_at) VALUES ${chunk.map(() => `(${projectId}, ?, ?, datetime('now', '+7 hours'))`).join(', ')}
           ON CONFLICT (project_id, member_id) DO UPDATE SET role = excluded.role`,
        )
        .bind(...chunk.flatMap((m) => [Number(m.memberId), m.role])),
    );
  }
  return out;
}

/** The id the event inserted just before it in the same batch got. */
export const NEW_EVENT_ID = "(SELECT seq FROM sqlite_sequence WHERE name = 'events')";

/**
 * The statements that make a project with its members, Ban and the board's bump; the new id is read from
 * sqlite_sequence inside the batch. `event` is an event's id, or NEW_EVENT_ID for one made in the same batch.
 */
export function projectInserts(db: D1Database, p: ProjectInput, createdBy: number, event: number | typeof NEW_EVENT_ID | null = null): D1PreparedStatement[] {
  const NEW_ID = "(SELECT seq FROM sqlite_sequence WHERE name = 'projects')";
  const eventSql = event === null || p.kind !== 'event' ? 'NULL' : typeof event === 'number' ? '?' : event;
  const bound = event !== null && p.kind === 'event' && typeof event === 'number' ? [event] : [];
  return [
    db
      .prepare(`INSERT INTO projects (name, description, kind, gen_id, starts_on, ends_on, created_by, team_id, event_id) VALUES (?, ?, ?, ${GEN_OF(p.kind)}, ?, ?, ?, ?, ${eventSql})`)
      .bind(p.name, p.description, p.kind, p.startsOn, p.endsOn, createdBy, p.teamId ?? null, ...bound),
    ...memberUpserts(db, NEW_ID, p.members),
    ...projectPartners(db, NEW_ID, p.partnerTeamIds ?? []),
    bump(db),
  ];
}

/** The project and its members in one batch. */
export async function insertProject(db: D1Database, p: ProjectInput, createdBy: number): Promise<number> {
  const res = await db.batch(projectInserts(db, p, createdBy, p.eventId ?? null));
  return Number(res[0]?.meta.last_row_id);
}

/** Frees the event's project (never deleting it), then ties `projectId` to it when given; the board's number moves. */
export function eventProjectStatements(db: D1Database, eventId: number | typeof NEW_EVENT_ID, link: { projectId: number | null; free: boolean }): D1PreparedStatement[] {
  const ev = typeof eventId === 'number' ? '?' : eventId;
  const bind = typeof eventId === 'number' ? [eventId] : [];
  return [
    ...(link.free ? [db.prepare(`UPDATE projects SET event_id = NULL WHERE event_id = ${ev}`).bind(...bind)] : []),
    ...(link.projectId !== null ? [db.prepare(`UPDATE projects SET event_id = ${ev} WHERE id = ? AND event_id IS NULL AND archived_at IS NULL`).bind(...bind, link.projectId)] : []),
    bump(db),
  ];
}

export async function updateProjectRow(db: D1Database, id: number, p: ProjectInput): Promise<void> {
  const keep = p.members.map((m) => Number(m.memberId));
  await db.batch([
    // A project turned into a team's joins the current gen; one that stays a team's keeps its gen.
    db
      .prepare(
        `UPDATE projects SET name = ?, description = ?, kind = ?, starts_on = ?, ends_on = ?, team_id = ?,
                event_id = CASE WHEN ? = 'event' THEN (CASE WHEN ? THEN ? ELSE event_id END) ELSE NULL END,
                gen_id = CASE WHEN kind = ? AND gen_id IS NOT NULL THEN gen_id ELSE ${GEN_OF(p.kind)} END
         WHERE id = ?`,
      )
      .bind(p.name, p.description, p.kind, p.startsOn, p.endsOn, p.teamId ?? null, p.kind, p.eventId !== undefined ? 1 : 0, p.eventId ?? null, p.kind, id),
    db.prepare('DELETE FROM project_partner_teams WHERE project_id = ?').bind(id),
    ...projectPartners(db, id, p.partnerTeamIds ?? []),
    db.prepare(`INSERT INTO project_member_history (project_id, member_id, role, joined_at) SELECT project_id, member_id, role, joined_at FROM project_members WHERE project_id = ? AND member_id NOT ${IN_IDS}`).bind(id, idsParam(keep)),
    db.prepare(`DELETE FROM project_members WHERE project_id = ? AND member_id NOT ${IN_IDS}`).bind(id, idsParam(keep)),
    ...memberUpserts(db, id, p.members),
    bump(db),
  ]);
}

/** Deletes a project that has no tasks; returns how many tasks stopped it (0 = deleted). */
export async function deleteProjectRow(db: D1Database, id: number): Promise<number> {
  const n = (await db.prepare('SELECT COUNT(*) AS n FROM tasks WHERE project_id = ?').bind(id).first<{ n: number }>())?.n ?? 0;
  if (n === 0) {
    const copy = await archiveStatement(db, 'project', id, {
      project: { sql: 'SELECT * FROM projects WHERE id = ?', bind: [id] },
      members: { sql: 'SELECT member_id, role, joined_at FROM project_members WHERE project_id = ?', bind: [id] },
    }, null);
    await batchKeepingCopy(db, copy, [db.prepare('DELETE FROM projects WHERE id = ?').bind(id), bump(db)]);
  }
  return n;
}

/** Archives a project (read-only from now on) or reopens it. */
export async function setProjectArchived(db: D1Database, id: number, archived: boolean): Promise<void> {
  await db.batch([
    db.prepare(`UPDATE projects SET archived_at = ${archived ? "datetime('now', '+7 hours')" : 'NULL'} WHERE id = ?`).bind(id),
    bump(db),
  ]);
}

/** Unfinished tasks in a project still assigned to any of these members: they must be reassigned first. */
export async function openAssignments(db: D1Database, projectId: number, memberIds: number[]): Promise<string[]> {
  if (memberIds.length === 0) return [];
  const { results } = await db
    .prepare(
      `SELECT DISTINCT t.title FROM tasks t JOIN task_assignees ta ON ta.task_id = t.id
       WHERE t.project_id = ? AND t.status != 'done' AND ta.member_id ${IN_IDS}
       ORDER BY t.title LIMIT 5`,
    )
    .bind(projectId, idsParam(memberIds))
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
  const { results } = await db.prepare(`${SELECT_ACTIVITY} WHERE a.task_id = ? ORDER BY a.id`).bind(taskId).all<ActivityRow>();
  return results;
}

/** Of these ids, the ones that are current members able to sign in: the only people a task can go to. */
export async function currentMemberIds(db: D1Database, ids: number[]): Promise<number[]> {
  if (ids.length === 0) return [];
  const { results } = await db
    .prepare(`SELECT id FROM members WHERE active = 1 AND status = 'active' AND id ${IN_IDS}`)
    .bind(idsParam(ids))
    .all<{ id: number }>();
  return results.map((r) => r.id);
}

/**
 * The task, its assignees and its 'created' line, in one atomic batch. The new
 * id only exists inside the batch, so the later statements read it from
 * sqlite_sequence (tasks uses AUTOINCREMENT; the batch is one transaction).
 */
export async function insertTask(db: D1Database, projectId: number, t: TaskInput, createdBy: number): Promise<WrittenTask> {
  const NEW_ID = "(SELECT seq FROM sqlite_sequence WHERE name = 'tasks')";
  const ids = t.assigneeIds.map(Number);
  const res = await db.batch([
    db
      .prepare('INSERT INTO tasks (project_id, title, description, priority, due_date, due_time, links, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(projectId, t.title, t.description, t.priority, t.dueDate, t.dueTime ?? null, JSON.stringify(t.links), createdBy),
    // Nobody yet is allowed (Plan DE A): an INSERT with no row is no SQL at all.
    ...(ids.length ? [db.prepare(`INSERT INTO task_assignees (task_id, member_id, assigned_at) VALUES ${ids.map(() => `(${NEW_ID}, ?, datetime('now', '+7 hours'))`).join(', ')}`).bind(...ids)] : []),
    db.prepare(`INSERT INTO task_activity (task_id, member_id, kind) VALUES (${NEW_ID}, ?, 'created')`).bind(createdBy),
    bump(db),
    ...readBack(db, NEW_ID, null, true),
  ]);
  return written(res, true);
}

/** Fields, assignees and the 'edit' line together. */
export async function updateTaskRow(db: D1Database, id: number, t: TaskInput, by: number, summary: string): Promise<WrittenTask> {
  const ids = t.assigneeIds.map(Number);
  const stmts: D1PreparedStatement[] = [
    db
      .prepare(
        `UPDATE tasks SET title = ?, description = ?, priority = ?, due_date = ?, due_time = ?, links = ?, updated_at = datetime('now', '+7 hours')
         WHERE id = ?`,
      )
      .bind(t.title, t.description, t.priority, t.dueDate, t.dueTime ?? null, JSON.stringify(t.links), id),
    // Nobody left is allowed (Plan DE A): then every row goes, and there is nothing to insert.
    ids.length
      ? db.prepare(`DELETE FROM task_assignees WHERE task_id = ? AND member_id NOT IN (${ids.map(() => '?').join(', ')})`).bind(id, ...ids)
      : db.prepare('DELETE FROM task_assignees WHERE task_id = ?').bind(id),
    ...(ids.length
      ? [db.prepare(`INSERT OR IGNORE INTO task_assignees (task_id, member_id, assigned_at) VALUES ${ids.map(() => "(?, ?, datetime('now', '+7 hours'))").join(', ')}`).bind(...ids.flatMap((m) => [id, m]))]
      : []),
    bump(db),
  ];
  if (summary) {
    stmts.push(db.prepare("INSERT INTO task_activity (task_id, member_id, kind, body) VALUES (?, ?, 'edit', ?)").bind(id, by, summary));
  }
  return written(await db.batch([...stmts, ...readBack(db, '?', id, Boolean(summary))]), Boolean(summary));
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
): Promise<{ moved: boolean; written: WrittenTask }> {
  const res = await db.batch([
    db
      .prepare(
        `UPDATE tasks SET status = ?, updated_at = datetime('now', '+7 hours'),
                done_at = CASE WHEN ? = 'done' THEN datetime('now', '+7 hours') ELSE NULL END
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
    ...readBack(db, '?', id, true),
  ]);
  return { moved: (res[0]?.meta.changes ?? 0) > 0, written: written(res, true) };
}

/** Everyone who has commented on a task: they follow the discussion. */
export async function commenterIds(db: D1Database, taskId: number): Promise<number[]> {
  const { results } = await db
    .prepare("SELECT DISTINCT member_id FROM task_activity WHERE task_id = ? AND kind = 'comment'")
    .bind(taskId)
    .all<{ member_id: number }>();
  return results.map((r) => r.member_id);
}

export async function insertComment(db: D1Database, taskId: number, by: number, body: string): Promise<WrittenTask> {
  const res = await db.batch([
    // The count lives on the task (migration 0028), moved in the same batch as the comment.
    db.prepare("UPDATE tasks SET updated_at = datetime('now', '+7 hours'), comment_count = comment_count + 1 WHERE id = ?").bind(taskId),
    db.prepare("INSERT INTO task_activity (task_id, member_id, kind, body) VALUES (?, ?, 'comment', ?)").bind(taskId, by, body),
    bump(db),
    ...readBack(db, '?', taskId, true),
  ]);
  return written(res, true);
}

/** One line of a task's conversation, for deciding whether its writer may edit or delete it (Plan DE B). */
export async function commentLine(db: D1Database, taskId: number, activityId: number): Promise<{ kind: TaskActivityKind; member_id: number; created_at: string } | null> {
  return db.prepare('SELECT kind, member_id, created_at FROM task_activity WHERE id = ? AND task_id = ?').bind(activityId, taskId).first();
}

/** A comment's new words, in one batch with the board's number and the line read back (Plan DE B). */
export async function updateCommentRow(db: D1Database, taskId: number, activityId: number, body: string): Promise<WrittenTask> {
  const res = await db.batch([
    db.prepare("UPDATE task_activity SET body = ?, edited_at = datetime('now', '+7 hours') WHERE id = ? AND task_id = ? AND kind = 'comment'").bind(body, activityId, taskId),
    db.prepare("UPDATE tasks SET updated_at = datetime('now', '+7 hours') WHERE id = ?").bind(taskId),
    bump(db),
    db.prepare(`${SELECT_ACTIVITY} WHERE a.id = ?`).bind(activityId),
    ...readBack(db, '?', taskId, false),
  ]);
  const line = ((res[res.length - 5]?.results ?? [])[0] as ActivityRow | undefined) ?? null;
  return { ...written(res, false), activity: line };
}

/** A comment taken away by its writer, the task's count with it (Plan DE B). Comments are kept nowhere else: an archived task's copy leaves them out too. */
export async function deleteCommentRow(db: D1Database, taskId: number, activityId: number): Promise<WrittenTask> {
  const res = await db.batch([
    db.prepare("DELETE FROM task_activity WHERE id = ? AND task_id = ? AND kind = 'comment'").bind(activityId, taskId),
    db.prepare("UPDATE tasks SET updated_at = datetime('now', '+7 hours'), comment_count = MAX(comment_count - 1, 0) WHERE id = ?").bind(taskId),
    bump(db),
    ...readBack(db, '?', taskId, false),
  ]);
  return written(res, false);
}

/** Removes the task and, by cascade, its assignees and timeline; answers the board's new number. */
export async function deleteTaskRow(db: D1Database, id: number, actorId: number | null = null): Promise<number> {
  const copy = await archiveStatement(db, 'task', id, {
    task: { sql: 'SELECT * FROM tasks WHERE id = ?', bind: [id] },
    assignees: { sql: 'SELECT member_id, assigned_at FROM task_assignees WHERE task_id = ?', bind: [id] },
    activity: { sql: "SELECT member_id, kind, from_status, to_status, created_at FROM task_activity WHERE task_id = ? AND kind != 'comment'", bind: [id] },
  }, actorId);
  const res = await batchKeepingCopy(db, copy, [db.prepare('DELETE FROM tasks WHERE id = ?').bind(id), bump(db), db.prepare('SELECT rev FROM task_board WHERE id = 1')]);
  return ((res[copy ? 3 : 2]?.results ?? [])[0] as { rev: number } | undefined)?.rev ?? 0;
}

/** Tasks due on `date` that nobody has submitted yet, with who is on them. Archived projects are left alone. */
export async function tasksDueOn(db: D1Database, date: string): Promise<Array<{ id: number; public_id: string; title: string; member_id: number }>> {
  const { results } = await db
    .prepare(
      // Who hears it: the task's people, or its creator while nobody has it (Plan DE A).
      `WITH who AS (
         SELECT ta.task_id, ta.member_id FROM task_assignees ta JOIN tasks t ON t.id = ta.task_id WHERE t.due_date = ?
         UNION ALL
         SELECT t.id, t.created_by FROM tasks t
         WHERE t.due_date = ? AND NOT EXISTS (SELECT 1 FROM task_assignees x WHERE x.task_id = t.id)
       )
       SELECT t.id, t.public_id, t.title, w.member_id
       FROM tasks t JOIN projects p ON p.id = t.project_id AND p.archived_at IS NULL
            JOIN who w ON w.task_id = t.id JOIN members m ON m.id = w.member_id
       WHERE t.due_date = ? AND t.due_time IS NULL AND t.status IN ('todo', 'doing') AND m.active = 1 AND m.status = 'active'
         -- A cron run is not exactly-once (retries, a manual run): whoever was
         -- reminded of this task in the last 20 hours is not reminded again.
         AND NOT EXISTS (
           SELECT 1 FROM notifications n
           WHERE n.member_id = w.member_id AND n.kind = 'TASK_DUE'
             AND n.link IN ('/tasks?task=' || t.id, '/tasks?task=' || t.public_id)
             AND n.created_at > datetime('now', '+7 hours', '-20 hours'))`,
    )
    .bind(date, date, date)
    .all<{ id: number; public_id: string; title: string; member_id: number }>();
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
      db.prepare(`INSERT INTO project_member_history (project_id, member_id, role, joined_at) SELECT project_id, member_id, role, joined_at FROM project_members WHERE member_id IN (${list})`).bind(...ids),
      db.prepare(`DELETE FROM project_members WHERE member_id IN (${list})`).bind(...ids),
    );
  }
  if (out.length) out.push(bump(db));
  return out;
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

/**
 * A member's own unfinished tasks with a deadline, nearest first (Cá nhân's "Sắp tới", Plan BF):
 * only projects still open, only tasks they are on.
 */
export async function listMyDueTasks(db: D1Database, memberId: number, limit = 3): Promise<Array<{ id: number; public_id: string; title: string; due_date: string; project_name: string }>> {
  const { results } = await db
    .prepare(
      `SELECT t.id, t.public_id, t.title, t.due_date, p.name AS project_name
         FROM task_assignees a
         JOIN tasks t ON t.id = a.task_id AND t.status != 'done' AND t.due_date IS NOT NULL
         JOIN projects p ON p.id = t.project_id AND p.archived_at IS NULL
        WHERE a.member_id = ?
        ORDER BY t.due_date, t.id
        LIMIT ?`,
    )
    .bind(memberId, limit)
    .all<{ id: number; public_id: string; title: string; due_date: string; project_name: string }>();
  return results;
}

/** The caller's unfinished tasks due between two days, inclusive (Plan DI E: the month calendar). */
export async function listMyTasksDueBetween(db: D1Database, memberId: number, from: string, to: string): Promise<Array<{ id: number; public_id: string; title: string; due_date: string }>> {
  const { results } = await db
    .prepare(
      `SELECT t.id, t.public_id, t.title, t.due_date
         FROM task_assignees a
         JOIN tasks t ON t.id = a.task_id AND t.status != 'done' AND t.due_date >= ? AND t.due_date <= ?
         JOIN projects p ON p.id = t.project_id AND p.archived_at IS NULL
        WHERE a.member_id = ?
        ORDER BY t.due_date, t.id
        LIMIT 200`,
    )
    .bind(from, to, memberId)
    .all<{ id: number; public_id: string; title: string; due_date: string }>();
  return results;
}
