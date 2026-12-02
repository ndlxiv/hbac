import { checkTeamLead, idList } from './team-lead';
import {
  TASK_HISTORY_PAGE, canCreateTask, claimProblem, commentChangeProblem, canEditTask, canManageProject, taskAccess, taskMoveProblem,
  type Me, type Ok, type Project, type ProjectInput, type ProjectRole, type Task, type TaskActivity,
  type TaskBoard, type TaskCard, type TaskDeleted, type TaskDetailPoll, type TaskHistoryPage, type TaskInput, type TaskLink, type TaskPerson, type TaskSaved, vnIso } from '@hbac/contract';
import { getConfigValue } from '../db/config';
import { logEvent } from '../db/log';
import { nameTaken } from '../db/names';
import {
  boardRev, commenterIds, commentLine, currentMemberIds, deleteCommentRow, deleteProjectRow, deleteTaskRow, updateCommentRow, getProjectRow, getTaskRow, insertComment,
  BOARD_LIMIT, historyRows, insertProject, insertTask, listActivity, listTaskRows, moveTaskRow, openAssignments, projectContext, projectManagerIds,
  setProjectArchived, taskContext, tasksDueOn, updateProjectRow, updateTaskRow,
  type ActivityRow, type AssigneeRow, type ProjectMemberRow, type ProjectRow, type TaskRow, type WrittenTask,
} from '../db/tasks';
import type { Env } from '../env';
import { signTasksTicket } from '../lib/crypto';
import { badRequest, forbidden, notFound, fieldError } from '../lib/errors';
import { pushTasks, tasksLiveOn } from '../live/task-push';
import { deliver, deliverEach } from './inbox';
import { can } from './rbac';
import { taskDueTitle } from './schedule';
import { changedFields, editSummary, moveEvent, sanitizeComment, sanitizeMove, sanitizeProject, sanitizeTask, vnDate } from './task-rules';

/**
 * Projects and their task boards (Plans L, M). Every current member reads
 * everything; what they may change comes from their role in the task's project
 * (taskAccess, in the contract). The rules are pure (task-rules.ts, contract);
 * this file reads, decides with them, writes, and then tells the people
 * concerned through the in-app inbox (after the write, never throwing).
 */

const iso = (utc: string) => vnIso(utc);
const person = (id: number, fullName: string): TaskPerson => ({ memberId: String(id), fullName });
const linkTo = (publicId: string) => `/tasks?task=${publicId}`;
const clip = (s: string, n = 200) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const ARCHIVED = 'Dự án đã lưu trữ nên chỉ xem được.';

function toCard(r: TaskRow, assignees: AssigneeRow[]): TaskCard {
  return {
    id: r.id,
    publicId: r.public_id,
    projectId: r.project_id,
    title: r.title,
    status: r.status,
    priority: r.priority,
    dueDate: r.due_date,
    dueTime: r.due_time,
    assignees: assignees.map((a) => person(a.member_id, a.full_name)),
    createdBy: person(r.created_by, r.created_by_name),
    updatedAt: iso(r.updated_at),
    doneAt: r.done_at ? iso(r.done_at) : null,
    commentCount: r.comment_count,
    linkCount: r.link_count ?? (JSON.parse(r.links) as TaskLink[]).length,
  };
}

function toTask(r: TaskRow, assignees: AssigneeRow[]): Task {
  return { ...toCard(r, assignees), description: r.description, links: JSON.parse(r.links) as TaskLink[], createdAt: iso(r.created_at) };
}

function toActivity(a: ActivityRow): TaskActivity {
  return {
    id: a.id,
    kind: a.kind,
    by: person(a.member_id, a.full_name),
    body: a.body,
    fromStatus: a.from_status,
    toStatus: a.to_status,
    at: iso(a.created_at),
    ...(a.edited_at ? { editedAt: iso(a.edited_at) } : {}),
  };
}

/** A write's answer (Plan AJ 1.2), built from what its own batch read back. */
function saved(w: WrittenTask): TaskSaved {
  if (!w.task) throw notFound('Không tìm thấy việc.');
  return { kind: 'task', rev: w.rev, task: toTask(w.task, w.assignees), activity: w.activity ? toActivity(w.activity) : null };
}

function toProject(p: ProjectRow, members: ProjectMemberRow[]): Project {
  return {
    id: p.id,
    publicId: p.public_id,
    name: p.name,
    description: p.description,
    kind: p.kind,
    genName: p.gen_name,
    genCurrent: p.gen_current === 1,
    startsOn: p.starts_on,
    endsOn: p.ends_on,
    archivedAt: p.archived_at ? iso(p.archived_at) : null,
    members: members.map((m) => ({ memberId: String(m.member_id), fullName: m.full_name, role: m.role })),
    createdBy: person(p.created_by, p.created_by_name),
    teamId: p.team_id,
    partnerTeamIds: idList(p.partner_team_ids),
    eventId: p.event_id,
    eventPublicId: p.event_public_id,
    eventTitle: p.event_title,
  };
}

/**
 * The inbox, for current members only: someone who has left (or is locked out)
 * cannot open a task, so a notice about one would lead nowhere.
 */
async function tell(env: Env, ids: number[], n: Parameters<typeof deliver>[2]): Promise<void> {
  const to = await currentMemberIds(env.DB, ids);
  if (to.length) await deliver(env, to, n);
}

/**
 * A write's follow-ups (Plan AJ 1.3): the inbox and the log. They run after the
 * answer has been sent (env.defer, like a check-in's push) and never throw: a
 * notification that fails must not look like a save that failed.
 */
function after(env: Env, work: () => Promise<unknown>): void {
  const done = work().catch((e) => console.warn('task follow-up failed:', e instanceof Error ? e.message : e));
  env.defer?.(done);
}

/**
 * After a change the live channel does not describe (a project, its members,
 * archiving): boards that do not have the new revision read the board again.
 */
export function refreshBoards(env: Env): void {
  after(env, async () => pushTasks(env, { kind: 'refresh', rev: (await boardRev(env.DB)).rev }));
}

/** The board is for current members; alumni settle old bills, they do not take on work. */
function mustBeCurrent(me: Me): void {
  if (me.status !== 'active') throw forbidden('tasks: alumni');
}

async function load(env: Env, id: number): Promise<{ row: TaskRow; assignees: AssigneeRow[] }> {
  const { task, assignees } = await getTaskRow(env.DB, id);
  if (!task) throw notFound('Không tìm thấy việc.');
  return { row: task, assignees };
}

async function loadProject(env: Env, id: number): Promise<{ project: ProjectRow; members: ProjectMemberRow[] }> {
  const { project, members } = await getProjectRow(env.DB, id);
  if (!project) throw notFound('Không tìm thấy dự án.');
  return { project, members };
}

/** Projects and cards, or only the revision when the caller already holds it (the usual poll). */
/** A ticket onto the live channel for the caller (Plan AJ 3.1), with every board read; none while it is switched off. */
const liveTicketFor = (env: Env, me: Me, setting: string | null) =>
  tasksLiveOn(env, setting) ? signTasksTicket(env.AUTH_SECRET, Number(me.memberId)) : Promise.resolve(null);

export async function listTasks(env: Env, me: Me, since: unknown): Promise<TaskBoard> {
  mustBeCurrent(me);
  if (typeof since === 'number') {
    const head = await boardRev(env.DB);
    if (since === head.rev) return { rev: since, cards: null, projects: null, liveTicket: await liveTicketFor(env, me, head.live) };
  }
  const { rev, live, projects, members, tasks, assignees } = await listTaskRows(env.DB);
  // More work in progress than the board carries: older cards are cut. Visible in `wrangler tail`.
  if (tasks.length >= BOARD_LIMIT) console.warn(`task board cut at ${BOARD_LIMIT} cards`);
  const byTask = new Map<number, AssigneeRow[]>();
  for (const a of assignees) byTask.set(a.task_id, [...(byTask.get(a.task_id) ?? []), a]);
  const byProject = new Map<number, ProjectMemberRow[]>();
  for (const m of members) byProject.set(m.project_id, [...(byProject.get(m.project_id) ?? []), m]);
  return {
    rev,
    cards: tasks.map((t) => toCard(t, byTask.get(t.id) ?? [])),
    projects: projects.map((p) => toProject(p, byProject.get(p.id) ?? [])),
    liveTicket: await liveTicketFor(env, me, live),
  };
}

/**
 * A project's tasks that are not on the board (Plan AV), a page at a time, on
 * request: an archived project's, or another's finished more than
 * TASK_BOARD_DONE_DAYS ago. Readable by every current member, like the board.
 */
export async function listProjectHistory(env: Env, me: Me, projectId: number, before: unknown): Promise<TaskHistoryPage> {
  mustBeCurrent(me);
  if (!Number.isInteger(projectId) || projectId <= 0) throw badRequest('Dự án không hợp lệ.');
  const from = before === null || before === undefined ? null : Number(before);
  if (from !== null && (!Number.isInteger(from) || from <= 0)) throw badRequest('Trang không hợp lệ.');
  const { tasks, assignees } = await historyRows(env.DB, projectId, from, TASK_HISTORY_PAGE + 1);
  const byTask = new Map<number, AssigneeRow[]>();
  for (const a of assignees) byTask.set(a.task_id, [...(byTask.get(a.task_id) ?? []), a]);
  return { cards: tasks.slice(0, TASK_HISTORY_PAGE).map((t) => toCard(t, byTask.get(t.id) ?? [])), hasMore: tasks.length > TASK_HISTORY_PAGE };
}

/**
 * One task and its activity. An open task is polled every 15 s (Plan AE 3.3):
 * every task write moves the board's revision, so when the caller already
 * holds this revision nothing changed and one row answers.
 */
export async function getTask(env: Env, me: Me, id: number, since?: unknown): Promise<TaskDetailPoll> {
  mustBeCurrent(me);
  // Read before the task, so a write landing in between shows up at the next poll.
  const { rev } = await boardRev(env.DB);
  if (typeof since === 'number' && since === rev) return { rev, unchanged: true };
  const [{ row, assignees }, activity] = await Promise.all([load(env, id), listActivity(env.DB, id)]);
  return {
    rev,
    task: toTask(row, assignees),
    activity: activity.map(toActivity),
  };
}

function assignedNotice(task: { publicId: string; title: string; dueDate: string | null }, by: string, to: number[]) {
  const due = task.dueDate ? ` Hạn ${task.dueDate.split('-').reverse().join('/')}.` : '';
  return { ids: to, n: { kind: 'TASK_ASSIGNED' as const, title: `Việc mới: ${task.title}`, body: `${by} giao cho bạn.${due}`, link: linkTo(task.publicId) } };
}

// --- Projects ----------------------------------------------------------------

/** Members of a project must be current club members; `keep` are people already in it. */
async function checkProjectMembers(env: Env, input: ProjectInput, keep: number[] = []): Promise<void> {
  const ids = input.members.map((m) => Number(m.memberId));
  const ok = new Set([...(await currentMemberIds(env.DB, ids)), ...keep]);
  if (ids.some((id) => !ok.has(id))) throw badRequest('Chỉ thêm được thành viên đang sinh hoạt vào dự án.');
}

async function tellAdded(env: Env, me: Me, projectId: number, name: string, ids: number[]): Promise<void> {
  const to = ids.filter((m) => m !== Number(me.memberId));
  if (to.length) {
    const project = await env.DB.prepare('SELECT public_id FROM projects WHERE id = ?').bind(projectId).first<{ public_id: string }>();
    if (project) await tell(env, to, { kind: 'PROJECT_ADDED', title: `Bạn được thêm vào dự án: ${name}`, body: `${me.fullName} đã thêm bạn.`, link: `/tasks?project=${project.public_id}` });
  }
}

async function projectOut(env: Env, id: number): Promise<Project> {
  const { project, members } = await loadProject(env, id);
  return toProject(project, members);
}

/**
 * The event a project may be tied to (Plan DI D): one that exists and has no other project. Said in words, since the
 * unique index would only say "UNIQUE". `own` is the project being edited, which may keep its event.
 */
async function checkProjectEvent(env: Env, me: Me, eventId: number | null | undefined, own: number | null, ownEvent: number | null = null): Promise<void> {
  if (eventId == null) return;
  // Naming an event is the events' side of the link: whoever may not list events does not tie a project to one (letting go is open).
  if (eventId !== ownEvent && !can(me, 'events.manage')) throw fieldError('eventId', 'Bạn không có quyền gắn sự kiện. Nhờ người phụ trách sự kiện gắn từ phía sự kiện.');
  const row = await env.DB.prepare('SELECT e.title, p.id AS project_id FROM events e LEFT JOIN projects p ON p.event_id = e.id WHERE e.id = ?').bind(eventId).first<{ title: string; project_id: number | null }>();
  if (!row) throw fieldError('eventId', 'Không tìm thấy sự kiện.');
  if (row.project_id !== null && row.project_id !== own) throw fieldError('eventId', `Sự kiện "${row.title}" đã có dự án khác.`);
}

/**
 * The project an event is tied to (Plan DI D): of the kind "event", not archived, with no other event, and one the
 * caller manages (its manager, or tasks.manage). `eventId` is the event being edited (null while creating).
 * Returns false when it is already the event's own, so nothing needs writing.
 */
export async function checkProjectToLink(env: Env, me: Me, projectId: unknown, eventId: number | null): Promise<boolean> {
  const id = Number(projectId);
  if (!Number.isInteger(id) || id <= 0) throw fieldError('project', 'Chọn dự án để gắn.');
  const { project, members } = await getProjectRow(env.DB, id);
  if (!project) throw fieldError('project', 'Không tìm thấy dự án.');
  if (project.kind !== 'event') throw fieldError('project', 'Chỉ gắn được dự án loại sự kiện hoặc dự án chung.');
  if (project.archived_at) throw fieldError('project', 'Dự án đã lưu trữ nên không gắn được.');
  if (project.event_id !== null && project.event_id === eventId) return false;
  if (project.event_id !== null) throw fieldError('project', `Dự án "${project.name}" đã gắn với sự kiện khác.`);
  const role = members.find((m) => m.member_id === Number(me.memberId))?.role ?? null;
  if (!canManageProject(role, can(me, 'tasks.manage'))) throw fieldError('project', `Bạn không quản lý dự án "${project.name}" nên không gắn được.`);
  return true;
}

/** The project made with an event (Plan DI D): its name and days, its Ban, the caller its manager, no sample tasks. */
export async function eventProjectDraft(
  env: Env, me: Me, event: { title: string; startsAt: string; endsAt: string | null; teamId: number | null; partnerTeamIds: number[] },
): Promise<ProjectInput> {
  if (!can(me, 'projects.create')) throw fieldError('project', 'Bạn không có quyền tạo dự án. Chọn dự án có sẵn hoặc không gắn.');
  const draft = sanitizeProject({
    name: event.title, description: '', kind: 'event', startsOn: event.startsAt.slice(0, 10), endsOn: event.endsAt ? event.endsAt.slice(0, 10) : null,
    members: [{ memberId: me.memberId, role: 'manager' }], teamId: event.teamId, partnerTeamIds: event.partnerTeamIds,
  });
  if (await nameTaken(env.DB, 'projects', draft.name, null)) throw fieldError('project', `Đã có dự án tên "${draft.name}". Đổi tên sự kiện hoặc gắn dự án đó.`);
  return draft;
}

/** projects.create (checked by the router, Plan AS). The creator is always a manager of what they create. */
export async function createProject(env: Env, me: Me, raw: unknown): Promise<Project> {
  mustBeCurrent(me);
  const draft = sanitizeProject({ ...(raw as object), members: [...(((raw as ProjectInput | null)?.members) ?? []), { memberId: me.memberId, role: 'manager' }] });
  await checkProjectMembers(env, draft);
  await checkTeamLead(env.DB, { teamId: draft.teamId ?? null, partnerTeamIds: draft.partnerTeamIds ?? [] });
  if (draft.kind === 'event') await checkProjectEvent(env, me, draft.eventId, null);
  if (await nameTaken(env.DB, 'projects', draft.name, null)) throw fieldError('name', 'Đã có dự án cùng tên.');
  let id: number;
  try {
    id = await insertProject(env.DB, draft, Number(me.memberId));
  } catch (e) {
    if (String(e).includes('UNIQUE')) throw fieldError('name', 'Đã có dự án cùng tên.');
    throw e;
  }
  await logEvent(env.DB, 'INFO', 'CREATE_PROJECT', `#${id} "${draft.name}"`, me.fullName);
  await tellAdded(env, me, id, draft.name, draft.members.map((m) => Number(m.memberId)));
  refreshBoards(env);
  return projectOut(env, id);
}

/** Its managers or tasks.manage. Someone with unfinished tasks cannot be removed until they are reassigned. */
export async function updateProject(env: Env, me: Me, id: number, raw: unknown): Promise<Project> {
  mustBeCurrent(me);
  const { project, members } = await loadProject(env, id);
  const role = members.find((m) => m.member_id === Number(me.memberId))?.role ?? null;
  if (!canManageProject(role, can(me, 'tasks.manage'))) throw forbidden(`updateProject #${id}`);
  if (project.archived_at) throw badRequest(ARCHIVED);
  const input = sanitizeProject(raw);
  const before = members.map((m) => m.member_id);
  await checkProjectMembers(env, input, before);
  await checkTeamLead(env.DB, { teamId: input.teamId ?? null, partnerTeamIds: input.partnerTeamIds ?? [] }, { teamId: project.team_id, partnerTeamIds: idList(project.partner_team_ids) });
  if (input.kind === 'event') await checkProjectEvent(env, me, input.eventId, id, project.event_id);
  const after = new Set(input.members.map((m) => Number(m.memberId)));
  const removed = before.filter((m) => !after.has(m));
  const stuck = await openAssignments(env.DB, id, removed);
  if (stuck.length) throw badRequest(`Giao lại các việc sau trước khi bỏ người khỏi dự án: ${stuck.join(', ')}.`);
  if (await nameTaken(env.DB, 'projects', input.name, id)) throw fieldError('name', 'Đã có dự án cùng tên.');
  try {
    await updateProjectRow(env.DB, id, input);
  } catch (e) {
    if (String(e).includes('UNIQUE')) throw fieldError('name', 'Đã có dự án cùng tên.');
    throw e;
  }
  await logEvent(env.DB, 'INFO', 'UPDATE_PROJECT', `#${id} "${input.name}"`, me.fullName);
  await tellAdded(env, me, id, input.name, [...after].filter((m) => !before.includes(m)));
  refreshBoards(env);
  return projectOut(env, id);
}

/** Its managers or tasks.manage, and only once it has no tasks left. */
export async function deleteProject(env: Env, me: Me, id: number): Promise<Ok> {
  mustBeCurrent(me);
  const { project, members } = await loadProject(env, id);
  const role = members.find((m) => m.member_id === Number(me.memberId))?.role ?? null;
  if (!canManageProject(role, can(me, 'tasks.manage'))) throw forbidden(`deleteProject #${id}`);
  const left = await deleteProjectRow(env.DB, id);
  if (left > 0) throw badRequest(`Dự án còn ${left} việc. Xoá hết việc trước khi xoá dự án.`);
  await logEvent(env.DB, 'INFO', 'DELETE_PROJECT', `#${id} "${project.name}"`, me.fullName);
  refreshBoards(env);
  return { success: true };
}

/**
 * Its managers or tasks.manage. Archiving keeps every task and comment, makes
 * the project read-only for everyone and drops it from counts and reminders.
 */
export async function archiveProject(env: Env, me: Me, id: number, archived: unknown): Promise<Project> {
  mustBeCurrent(me);
  if (typeof archived !== 'boolean') throw badRequest('Yêu cầu không hợp lệ.');
  const { project, members } = await loadProject(env, id);
  const role = members.find((m) => m.member_id === Number(me.memberId))?.role ?? null;
  if (!canManageProject(role, can(me, 'tasks.manage'))) throw forbidden(`archiveProject #${id}`);
  if (Boolean(project.archived_at) !== archived) {
    await setProjectArchived(env.DB, id, archived);
    await logEvent(env.DB, 'INFO', archived ? 'ARCHIVE_PROJECT' : 'REOPEN_PROJECT', `#${id} "${project.name}"`, me.fullName);
  }
  refreshBoards(env);
  return projectOut(env, id);
}

// --- Tasks -------------------------------------------------------------------

/** Why these people cannot be on a task in this project, or null: project members who are current club members. */
function assigneeProblem(ids: number[], members: ProjectMemberRow[], current: number[]): string | null {
  const inProject = new Set(members.map((m) => m.member_id));
  if (ids.some((id) => !inProject.has(id))) return 'Chỉ giao việc được cho thành viên của dự án.';
  const ok = new Set(current);
  if (ids.some((id) => !ok.has(id))) return 'Chỉ giao việc được cho thành viên đang sinh hoạt.';
  return null;
}

/** A task and the caller's access to it, read in one round trip (Plan AJ 1.1). */
async function context(env: Env, me: Me, id: number, opts: { members?: boolean; check?: number[] } = {}) {
  const ctx = await taskContext(env.DB, id, Number(me.memberId), opts);
  if (!ctx.task) throw notFound('Không tìm thấy việc.');
  const assigned = ctx.assignees.some((a) => a.member_id === Number(me.memberId));
  const access = taskAccess(ctx.role, can(me, 'tasks.manage'), assigned, ctx.archived);
  return { ...ctx, row: ctx.task, access: { ...access, archived: ctx.archived } };
}

/** Anyone in the project (and tasks.manage), assigning anyone in it (Plan AS). */
export async function createTask(env: Env, me: Me, projectId: number, raw: unknown): Promise<TaskSaved> {
  mustBeCurrent(me);
  if (!Number.isInteger(projectId) || projectId <= 0) throw badRequest('Dự án không hợp lệ.');
  const input = sanitizeTask(raw);
  const ids = input.assigneeIds.map(Number);
  const { project, members, current } = await projectContext(env.DB, projectId, ids);
  if (!project) throw notFound('Không tìm thấy dự án.');
  const role: ProjectRole | null = members.find((m) => m.member_id === Number(me.memberId))?.role ?? null;
  if (project.archived_at) throw badRequest(ARCHIVED);
  if (!canCreateTask(role, can(me, 'tasks.manage'))) throw forbidden(`createTask in project #${projectId}`);
  const problem = assigneeProblem(ids, members, current);
  if (problem) throw badRequest(problem);
  const out = saved(await insertTask(env.DB, projectId, input, Number(me.memberId)));
  pushTasks(env, out);
  const id = out.task.id;
  after(env, async () => {
    await logEvent(env.DB, 'INFO', 'CREATE_TASK', `#${id} "${input.title}"`, me.fullName);
    const others = ids.filter((m) => m !== Number(me.memberId));
    const notice = assignedNotice({ publicId: out.task.publicId, title: input.title, dueDate: input.dueDate }, me.fullName, others);
    if (others.length) await tell(env, notice.ids, notice.n);
  });
  return out;
}

/** Its reviewers; its creator until it is submitted (`canEditTask`). */
export async function updateTask(env: Env, me: Me, id: number, raw: unknown): Promise<TaskSaved> {
  mustBeCurrent(me);
  const input = sanitizeTask(raw);
  const { row, assignees, access, members, current } = await context(env, me, id, { members: true, check: input.assigneeIds.map(Number) });
  if (access.archived) throw badRequest(ARCHIVED);
  if (!canEditTask(access, row.created_by === Number(me.memberId), row.status)) throw forbidden(`updateTask #${id}`);
  const before: TaskInput = {
    title: row.title,
    description: row.description,
    assigneeIds: assignees.map((a) => String(a.member_id)),
    dueDate: row.due_date,
    dueTime: row.due_time,
    priority: row.priority,
    links: JSON.parse(row.links) as TaskLink[],
  };
  const added = input.assigneeIds.filter((m) => !before.assigneeIds.includes(m));
  // Newcomers must be in the project; people already on the task may stay.
  const problem = assigneeProblem(added.map(Number), members, current);
  if (problem) throw badRequest(problem);
  const names = new Map(assignees.map((a) => [String(a.member_id), a.full_name]));
  for (const m of members) if (!names.has(String(m.member_id))) names.set(String(m.member_id), m.full_name);
  const out = saved(await updateTaskRow(env.DB, id, input, Number(me.memberId), editSummary(before, input, names)));
  pushTasks(env, out);

  // Everyone the task concerns hears about it, the editor excepted: newcomers get
  // "Việc mới", people taken off are told, and the rest learn what changed.
  after(env, async () => {
    const meId = Number(me.memberId);
    const newcomers = added.map(Number).filter((m) => m !== meId);
    if (newcomers.length) {
      const notice = assignedNotice({ publicId: row.public_id, title: input.title, dueDate: input.dueDate }, me.fullName, newcomers);
      await tell(env, notice.ids, notice.n);
    }
    const removed = before.assigneeIds.filter((m) => !input.assigneeIds.includes(m)).map(Number).filter((m) => m !== meId);
    if (removed.length) {
      await tell(env, removed, {
        kind: 'TASK_UPDATED', title: `Không còn được giao: ${input.title}`, body: `${me.fullName} đã bỏ bạn khỏi việc.`, link: linkTo(row.public_id),
      });
    }
    const fields = changedFields(before, input);
    const staying = [...new Set([row.created_by, ...input.assigneeIds.map(Number)])].filter(
      (m) => m !== meId && !newcomers.includes(m),
    );
    if (fields.length && staying.length) {
      await tell(env, staying, {
        kind: 'TASK_UPDATED', title: `Việc được sửa: ${input.title}`, body: `${me.fullName} sửa ${fields.join(', ')}.`, link: linkTo(row.public_id),
      });
    }
  });
  return out;
}

/** Nhận việc (Plan DE A): someone in the project takes a task nobody has yet; its creator is told. */
export async function claimTask(env: Env, me: Me, id: number): Promise<TaskSaved> {
  mustBeCurrent(me);
  const meId = Number(me.memberId);
  const { row, assignees, access, members } = await context(env, me, id, { members: true, check: [meId] });
  const problem = claimProblem({ inProject: members.some((m) => m.member_id === meId), assignees: assignees.length, status: row.status, archived: access.archived });
  if (problem) throw badRequest(problem);
  const before: TaskInput = {
    title: row.title,
    description: row.description,
    assigneeIds: [],
    dueDate: row.due_date,
    dueTime: row.due_time,
    priority: row.priority,
    links: JSON.parse(row.links) as TaskLink[],
  };
  const input: TaskInput = { ...before, assigneeIds: [String(meId)] };
  const names = new Map(members.map((m) => [String(m.member_id), m.full_name]));
  const out = saved(await updateTaskRow(env.DB, id, input, meId, editSummary(before, input, names)));
  pushTasks(env, out);
  after(env, async () => {
    await logEvent(env.DB, 'INFO', 'CLAIM_TASK', `#${id} "${row.title}"`, me.fullName);
    if (row.created_by !== meId) {
      await tell(env, [row.created_by], { kind: 'TASK_UPDATED', title: `${me.fullName} nhận việc: ${row.title}`, body: 'Việc chưa giao đã có người làm.', link: linkTo(row.public_id) });
    }
  });
  return out;
}

export async function deleteTask(env: Env, me: Me, id: number): Promise<TaskDeleted> {
  mustBeCurrent(me);
  const { row, assignees, access } = await context(env, me, id);
  if (access.archived) throw badRequest(ARCHIVED);
  if (!canEditTask(access, row.created_by === Number(me.memberId), row.status)) throw forbidden(`deleteTask #${id}`);
  const gone: TaskDeleted = { kind: 'deleted', rev: await deleteTaskRow(env.DB, id, Number(me.memberId)), taskId: id, projectId: row.project_id };
  pushTasks(env, gone);
  after(env, async () => {
    await logEvent(env.DB, 'INFO', 'DELETE_TASK', `#${id} "${row.title}"`, me.fullName);
    const concerned = [...new Set([row.created_by, ...assignees.map((a) => a.member_id)])].filter((m) => m !== Number(me.memberId));
    // No link: the task is gone.
    if (concerned.length) await tell(env, concerned, { kind: 'TASK_UPDATED', title: `Đã xoá việc: ${row.title}`, body: `${me.fullName} đã xoá việc.`, link: null });
  });
  return gone;
}

export async function moveTask(env: Env, me: Me, id: number, raw: unknown): Promise<TaskSaved> {
  mustBeCurrent(me);
  const move = sanitizeMove(raw);
  const { row, assignees, access } = await context(env, me, id);
  const meId = Number(me.memberId);
  if (row.status !== move.from) throw badRequest('Việc vừa được người khác chuyển cột. Bảng đã được tải lại.');
  // Rules of this task, not permissions: a 400 keeps the exact reason on screen.
  const problem = access.archived
    ? ARCHIVED
    : access.canComment
      ? taskMoveProblem(move.from, move.to, access, move.note)
      : 'Bạn không thuộc dự án này nên chỉ xem được.';
  if (problem) throw badRequest(problem);
  const { moved, written: w } = await moveTaskRow(env.DB, id, move.from, move.to, meId, move.note ?? '');
  if (!moved) throw badRequest('Việc vừa được người khác chuyển cột. Bảng đã được tải lại.');
  const out = saved(w);
  pushTasks(env, out);

  after(env, async () => {
    const note = move.note ? ` "${clip(move.note)}"` : '';
    const workers = assignees.map((a) => a.member_id).filter((m) => m !== meId);
    switch (moveEvent(move.from, move.to)) {
      case 'submitted': {
        // The task's creator and the project's managers review it.
        const reviewers = [...new Set([row.created_by, ...(await projectManagerIds(env.DB, row.project_id))])].filter((m) => m !== meId);
        if (reviewers.length) {
          await tell(env, reviewers, {
            kind: 'TASK_SUBMITTED', title: `Chờ duyệt: ${row.title}`, body: `${me.fullName} đã nộp.${note}`, link: linkTo(row.public_id),
          });
        }
        break;
      }
      case 'approved':
        if (workers.length) await tell(env, workers, { kind: 'TASK_APPROVED', title: `Đã duyệt: ${row.title}`, body: `${me.fullName} đã duyệt việc.`, link: linkTo(row.public_id) });
        break;
      case 'reopened':
        if (workers.length) await tell(env, workers, { kind: 'TASK_UPDATED', title: `Mở lại: ${row.title}`, body: `${me.fullName} mở lại việc.${note}`, link: linkTo(row.public_id) });
        break;
      case 'returned':
        if (workers.length) await tell(env, workers, {
          kind: 'TASK_RETURNED', title: `Cần sửa: ${row.title}`, body: `${me.fullName} trả lại việc.${note}`, link: linkTo(row.public_id),
        });
        break;
    }
  });
  return out;
}

/** Members of the task's project (and tasks.manage holders) only; everyone else reads. */
export async function commentTask(env: Env, me: Me, id: number, raw: unknown): Promise<TaskSaved> {
  mustBeCurrent(me);
  const body = sanitizeComment(raw);
  const { row, assignees, access } = await context(env, me, id);
  if (access.archived) throw badRequest(ARCHIVED);
  if (!access.canComment) throw badRequest('Chỉ thành viên dự án mới bình luận được.');
  const meId = Number(me.memberId);
  const out = saved(await insertComment(env.DB, id, meId, body));
  pushTasks(env, out);
  // The task's people (creator, assignees) and anyone already in the discussion; never the writer.
  after(env, async () => {
    const commenters = await commenterIds(env.DB, id);
    const concerned = [...new Set([row.created_by, ...assignees.map((a) => a.member_id), ...commenters])].filter((m) => m !== meId);
    if (concerned.length) await tell(env, concerned, { kind: 'TASK_COMMENT', title: `${me.fullName} bình luận: ${row.title}`, body: clip(body), link: linkTo(row.public_id) });
  });
  return out;
}

/** Its writer edits their comment within five minutes of sending it (Plan DE B); nobody is told, open screens see it. */
export async function editTaskComment(env: Env, me: Me, id: number, activityId: number, raw: unknown): Promise<TaskSaved> {
  mustBeCurrent(me);
  const body = sanitizeComment(raw);
  const { access } = await context(env, me, id);
  const line = await commentLine(env.DB, id, activityId);
  const problem = commentChangeProblem('edit', line && { kind: line.kind, mine: line.member_id === Number(me.memberId), at: iso(line.created_at) }, access.archived, Date.now());
  if (problem) throw badRequest(problem);
  const out: TaskSaved = { ...saved(await updateCommentRow(env.DB, id, activityId, body)), replaced: true };
  pushTasks(env, out);
  after(env, () => logEvent(env.DB, 'INFO', 'EDIT_TASK_COMMENT', `#${id} bình luận ${activityId}`, me.fullName));
  return out;
}

/** Its writer deletes their comment, at any time (Plan DE B); nobody is told, open screens see it go. */
export async function deleteTaskComment(env: Env, me: Me, id: number, activityId: number): Promise<TaskSaved> {
  mustBeCurrent(me);
  const { access } = await context(env, me, id);
  const line = await commentLine(env.DB, id, activityId);
  const problem = commentChangeProblem('delete', line && { kind: line.kind, mine: line.member_id === Number(me.memberId), at: iso(line.created_at) }, access.archived, Date.now());
  if (problem) throw badRequest(problem);
  const out: TaskSaved = { ...saved(await deleteCommentRow(env.DB, id, activityId)), removedActivityId: activityId };
  pushTasks(env, out);
  after(env, () => logEvent(env.DB, 'INFO', 'DELETE_TASK_COMMENT', `#${id} bình luận ${activityId}`, me.fullName));
  return out;
}

/** The 09:00 cron: tasks due tomorrow that nobody has submitted. Never throws. */
export async function remindTasksDue(env: Env, nowMs = Date.now()): Promise<{ ok: boolean; summary: string }> {
  // How many days ahead, from Cài đặt (Plan X1); 1 = the day before, as it always was.
  const daysBefore = Number(await getConfigValue(env.DB, 'TASK_REMINDER_DAYS_BEFORE', '1'));
  const ahead = Number.isInteger(daysBefore) && daysBefore >= 0 ? daysBefore : 1;
  const rows = await tasksDueOn(env.DB, vnDate(nowMs, ahead));
  await deliverEach(
    env,
    rows.map((r) => ({
      memberId: r.member_id,
      kind: 'TASK_DUE' as const,
      title: taskDueTitle(r.title, ahead),
      body: 'Việc chưa được nộp.',
      link: linkTo(r.public_id),
    })),
  );
  return { ok: true, summary: rows.length ? `nhắc ${rows.length} người` : 'không có việc đến hạn' };
}
