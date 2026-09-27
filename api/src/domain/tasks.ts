import {
  canManageProject, taskAccess, taskMoveProblem,
  type Me, type Ok, type Project, type ProjectInput, type ProjectRole, type Task, type TaskAccess, type TaskActivity,
  type TaskBoard, type TaskCard, type TaskDetail, type TaskInput, type TaskLink, type TaskPerson,
} from '@hbac/contract';
import { logEvent } from '../db/log';
import {
  boardRev, commenterIds, currentMemberIds, deleteProjectRow, deleteTaskRow, getProjectRow, getTaskRow, insertComment,
  insertProject, insertTask, listActivity, listTaskRows, memberNames, moveTaskRow, openAssignments, projectManagerIds,
  projectRoleOf, setProjectArchived, tasksDueOn, unassignedOpenTasks, updateProjectRow, updateTaskRow,
  type AssigneeRow, type ProjectMemberRow, type ProjectRow, type TaskRow,
} from '../db/tasks';
import type { Env } from '../env';
import { badRequest, forbidden, notFound } from '../lib/errors';
import { activeHoldersOf } from '../db/notification-delivery';
import { deliver, deliverEach } from './inbox';
import { can } from './rbac';
import { changedFields, editSummary, moveEvent, sanitizeComment, sanitizeMove, sanitizeProject, sanitizeTask, vnDate } from './task-rules';

/**
 * Projects and their task boards (Plans L, M). Every current member reads
 * everything; what they may change comes from their role in the task's project
 * (taskAccess, in the contract). The rules are pure (task-rules.ts, contract);
 * this file reads, decides with them, writes, and then tells the people
 * concerned through the in-app inbox (after the write, never throwing).
 */

const iso = (utc: string) => `${utc.replace(' ', 'T')}Z`;
const person = (id: number, fullName: string): TaskPerson => ({ memberId: String(id), fullName });
const linkTo = (id: number) => `/tasks?task=${id}`;
const clip = (s: string, n = 200) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const ARCHIVED = 'Dự án đã lưu trữ nên chỉ xem được.';

function toCard(r: TaskRow, assignees: AssigneeRow[]): TaskCard {
  return {
    id: r.id,
    projectId: r.project_id,
    title: r.title,
    status: r.status,
    priority: r.priority,
    dueDate: r.due_date,
    assignees: assignees.map((a) => person(a.member_id, a.full_name)),
    createdBy: person(r.created_by, r.created_by_name),
    updatedAt: iso(r.updated_at),
    doneAt: r.done_at ? iso(r.done_at) : null,
    commentCount: r.comment_count,
    linkCount: (JSON.parse(r.links) as TaskLink[]).length,
  };
}

function toTask(r: TaskRow, assignees: AssigneeRow[]): Task {
  return { ...toCard(r, assignees), description: r.description, links: JSON.parse(r.links) as TaskLink[], createdAt: iso(r.created_at) };
}

function toProject(p: ProjectRow, members: ProjectMemberRow[]): Project {
  return {
    id: p.id,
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

/** The board is for current members; alumni settle old bills, they do not take on work. */
function mustBeCurrent(me: Me): void {
  if (me.status !== 'active') throw forbidden('tasks: alumni');
}

async function load(env: Env, id: number): Promise<{ row: TaskRow; assignees: AssigneeRow[] }> {
  const { task, assignees } = await getTaskRow(env.DB, id);
  if (!task) throw notFound('Không tìm thấy task.');
  return { row: task, assignees };
}

async function loadProject(env: Env, id: number): Promise<{ project: ProjectRow; members: ProjectMemberRow[] }> {
  const { project, members } = await getProjectRow(env.DB, id);
  if (!project) throw notFound('Không tìm thấy dự án.');
  return { project, members };
}

/** What the caller may do on this task, from their role in its project (nothing once it is archived). */
async function accessTo(env: Env, me: Me, row: TaskRow, assignees: AssigneeRow[]): Promise<TaskAccess & { archived: boolean }> {
  const meId = Number(me.memberId);
  const { role, archived } = await projectRoleOf(env.DB, row.project_id, meId);
  return { ...taskAccess(role, can(me, 'tasks.manage'), assignees.some((a) => a.member_id === meId), archived), archived };
}

/**
 * Assignees must be members of the project and current club members; `keep` are
 * people already on the task (allowed to stay even if they have since left the club).
 */
async function checkAssignees(env: Env, projectId: number, input: TaskInput, keep: number[] = []): Promise<void> {
  const ids = input.assigneeIds.map(Number);
  const { members } = await getProjectRow(env.DB, projectId);
  const inProject = new Set(members.map((m) => m.member_id));
  if (ids.some((id) => !inProject.has(id))) throw badRequest('Chỉ giao việc được cho thành viên của dự án.');
  const ok = new Set([...(await currentMemberIds(env.DB, ids)), ...keep]);
  if (ids.some((id) => !ok.has(id))) throw badRequest('Chỉ giao việc được cho thành viên đang sinh hoạt.');
}

/** Projects and cards, or only the revision when the caller already holds it (the usual poll). */
export async function listTasks(env: Env, me: Me, since: unknown): Promise<TaskBoard> {
  mustBeCurrent(me);
  if (typeof since === 'number' && since === (await boardRev(env.DB))) return { rev: since, cards: null, projects: null };
  const { rev, projects, members, tasks, assignees } = await listTaskRows(env.DB);
  const byTask = new Map<number, AssigneeRow[]>();
  for (const a of assignees) byTask.set(a.task_id, [...(byTask.get(a.task_id) ?? []), a]);
  const byProject = new Map<number, ProjectMemberRow[]>();
  for (const m of members) byProject.set(m.project_id, [...(byProject.get(m.project_id) ?? []), m]);
  return {
    rev,
    cards: tasks.map((t) => toCard(t, byTask.get(t.id) ?? [])),
    projects: projects.map((p) => toProject(p, byProject.get(p.id) ?? [])),
  };
}

export async function getTask(env: Env, me: Me, id: number): Promise<TaskDetail> {
  mustBeCurrent(me);
  const [{ row, assignees }, activity] = await Promise.all([load(env, id), listActivity(env.DB, id)]);
  return {
    task: toTask(row, assignees),
    activity: activity.map(
      (a): TaskActivity => ({
        id: a.id,
        kind: a.kind,
        by: person(a.member_id, a.full_name),
        body: a.body,
        fromStatus: a.from_status,
        toStatus: a.to_status,
        at: iso(a.created_at),
      }),
    ),
  };
}

async function one(env: Env, id: number): Promise<Task> {
  const { row, assignees } = await load(env, id);
  return toTask(row, assignees);
}

function assignedNotice(task: { id: number; title: string; dueDate: string | null }, by: string, to: number[]) {
  const due = task.dueDate ? ` Hạn ${task.dueDate.split('-').reverse().join('/')}.` : '';
  return { ids: to, n: { kind: 'TASK_ASSIGNED' as const, title: `Việc mới: ${task.title}`, body: `${by} giao cho bạn.${due}`, link: linkTo(task.id) } };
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
    await tell(env, to, { kind: 'PROJECT_ADDED', title: `Bạn được thêm vào dự án: ${name}`, body: `${me.fullName} đã thêm bạn.`, link: `/tasks?project=${projectId}` });
  }
}

async function projectOut(env: Env, id: number): Promise<Project> {
  const { project, members } = await loadProject(env, id);
  return toProject(project, members);
}

/** tasks.manage (checked by the router). The creator is always a manager of what they create. */
export async function createProject(env: Env, me: Me, raw: unknown): Promise<Project> {
  mustBeCurrent(me);
  const draft = sanitizeProject({ ...(raw as object), members: [...(((raw as ProjectInput | null)?.members) ?? []), { memberId: me.memberId, role: 'manager' }] });
  await checkProjectMembers(env, draft);
  let id: number;
  try {
    id = await insertProject(env.DB, draft, Number(me.memberId));
  } catch (e) {
    if (String(e).includes('UNIQUE')) throw badRequest('Đã có dự án cùng tên.');
    throw e;
  }
  await logEvent(env.DB, 'INFO', 'CREATE_PROJECT', `#${id} "${draft.name}"`, me.fullName);
  await tellAdded(env, me, id, draft.name, draft.members.map((m) => Number(m.memberId)));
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
  const after = new Set(input.members.map((m) => Number(m.memberId)));
  const removed = before.filter((m) => !after.has(m));
  const stuck = await openAssignments(env.DB, id, removed);
  if (stuck.length) throw badRequest(`Giao lại các task sau trước khi bỏ người khỏi dự án: ${stuck.join(', ')}.`);
  try {
    await updateProjectRow(env.DB, id, input);
  } catch (e) {
    if (String(e).includes('UNIQUE')) throw badRequest('Đã có dự án cùng tên.');
    throw e;
  }
  await logEvent(env.DB, 'INFO', 'UPDATE_PROJECT', `#${id} "${input.name}"`, me.fullName);
  await tellAdded(env, me, id, input.name, [...after].filter((m) => !before.includes(m)));
  return projectOut(env, id);
}

/** Its managers or tasks.manage, and only once it has no tasks left. */
export async function deleteProject(env: Env, me: Me, id: number): Promise<Ok> {
  mustBeCurrent(me);
  const { project, members } = await loadProject(env, id);
  const role = members.find((m) => m.member_id === Number(me.memberId))?.role ?? null;
  if (!canManageProject(role, can(me, 'tasks.manage'))) throw forbidden(`deleteProject #${id}`);
  const left = await deleteProjectRow(env.DB, id);
  if (left > 0) throw badRequest(`Dự án còn ${left} task. Xoá hết task trước khi xoá dự án.`);
  await logEvent(env.DB, 'INFO', 'DELETE_PROJECT', `#${id} "${project.name}"`, me.fullName);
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
  return projectOut(env, id);
}

// --- Tasks -------------------------------------------------------------------

/** A project's managers or tasks.manage; assignees must be in the project. */
export async function createTask(env: Env, me: Me, projectId: number, raw: unknown): Promise<Task> {
  mustBeCurrent(me);
  if (!Number.isInteger(projectId) || projectId <= 0) throw badRequest('Dự án không hợp lệ.');
  const { project, members } = await loadProject(env, projectId);
  const role: ProjectRole | null = members.find((m) => m.member_id === Number(me.memberId))?.role ?? null;
  if (!canManageProject(role, can(me, 'tasks.manage'))) throw forbidden(`createTask in project #${projectId}`);
  if (project.archived_at) throw badRequest(ARCHIVED);
  const input = sanitizeTask(raw);
  await checkAssignees(env, projectId, input);
  const id = await insertTask(env.DB, projectId, input, Number(me.memberId));
  await logEvent(env.DB, 'INFO', 'CREATE_TASK', `#${id} "${input.title}"`, me.fullName);
  const others = input.assigneeIds.map(Number).filter((m) => m !== Number(me.memberId));
  const notice = assignedNotice({ id, title: input.title, dueDate: input.dueDate }, me.fullName, others);
  if (others.length) await tell(env, notice.ids, notice.n);
  return one(env, id);
}

export async function updateTask(env: Env, me: Me, id: number, raw: unknown): Promise<Task> {
  mustBeCurrent(me);
  const { row, assignees } = await load(env, id);
  const access = await accessTo(env, me, row, assignees);
  if (access.archived) throw badRequest(ARCHIVED);
  if (!access.isReviewer) throw forbidden(`updateTask #${id}`);
  const input = sanitizeTask(raw);
  const before: TaskInput = {
    title: row.title,
    description: row.description,
    assigneeIds: assignees.map((a) => String(a.member_id)),
    dueDate: row.due_date,
    priority: row.priority,
    links: JSON.parse(row.links) as TaskLink[],
  };
  const added = input.assigneeIds.filter((m) => !before.assigneeIds.includes(m));
  // Newcomers must be in the project; people already on the task may stay.
  await checkAssignees(env, row.project_id, { ...input, assigneeIds: added }, []);
  const names = new Map(assignees.map((a) => [String(a.member_id), a.full_name]));
  for (const [mid, name] of await memberNames(env.DB, added.map(Number))) names.set(String(mid), name);
  await updateTaskRow(env.DB, id, input, Number(me.memberId), editSummary(before, input, names));

  // Everyone the task concerns hears about it, the editor excepted: newcomers get
  // "Việc mới", people taken off are told, and the rest learn what changed.
  const meId = Number(me.memberId);
  const newcomers = added.map(Number).filter((m) => m !== meId);
  if (newcomers.length) {
    const notice = assignedNotice({ id, title: input.title, dueDate: input.dueDate }, me.fullName, newcomers);
    await tell(env, notice.ids, notice.n);
  }
  const removed = before.assigneeIds.filter((m) => !input.assigneeIds.includes(m)).map(Number).filter((m) => m !== meId);
  if (removed.length) {
    await tell(env, removed, {
      kind: 'TASK_UPDATED', title: `Không còn được giao: ${input.title}`, body: `${me.fullName} đã bỏ bạn khỏi task.`, link: linkTo(id),
    });
  }
  const fields = changedFields(before, input);
  const staying = [...new Set([row.created_by, ...input.assigneeIds.map(Number)])].filter(
    (m) => m !== meId && !newcomers.includes(m),
  );
  if (fields.length && staying.length) {
    await tell(env, staying, {
      kind: 'TASK_UPDATED', title: `Task được sửa: ${input.title}`, body: `${me.fullName} sửa ${fields.join(', ')}.`, link: linkTo(id),
    });
  }
  return one(env, id);
}

export async function deleteTask(env: Env, me: Me, id: number): Promise<Ok> {
  mustBeCurrent(me);
  const { row, assignees } = await load(env, id);
  const access = await accessTo(env, me, row, assignees);
  if (access.archived) throw badRequest(ARCHIVED);
  if (!access.isReviewer) throw forbidden(`deleteTask #${id}`);
  await deleteTaskRow(env.DB, id);
  await logEvent(env.DB, 'INFO', 'DELETE_TASK', `#${id} "${row.title}"`, me.fullName);
  const concerned = [...new Set([row.created_by, ...assignees.map((a) => a.member_id)])].filter((m) => m !== Number(me.memberId));
  if (concerned.length) {
    // No link: the task is gone.
    await tell(env, concerned, { kind: 'TASK_UPDATED', title: `Đã xoá task: ${row.title}`, body: `${me.fullName} đã xoá task.`, link: null });
  }
  return { success: true };
}

export async function moveTask(env: Env, me: Me, id: number, raw: unknown): Promise<Task> {
  mustBeCurrent(me);
  const move = sanitizeMove(raw);
  const { row, assignees } = await load(env, id);
  const meId = Number(me.memberId);
  if (row.status !== move.from) throw badRequest('Task vừa được người khác chuyển cột. Bảng đã được tải lại.');
  const access = await accessTo(env, me, row, assignees);
  // Rules of this task, not permissions: a 400 keeps the exact reason on screen.
  const problem = access.archived
    ? ARCHIVED
    : access.canComment
      ? taskMoveProblem(move.from, move.to, access, move.note)
      : 'Bạn không thuộc dự án này nên chỉ xem được.';
  if (problem) throw badRequest(problem);
  if (!(await moveTaskRow(env.DB, id, move.from, move.to, meId, move.note ?? ''))) {
    throw badRequest('Task vừa được người khác chuyển cột. Bảng đã được tải lại.');
  }

  const note = move.note ? ` "${clip(move.note)}"` : '';
  const workers = assignees.map((a) => a.member_id).filter((m) => m !== meId);
  switch (moveEvent(move.from, move.to)) {
    case 'submitted': {
      // The task's creator and the project's managers review it.
      const reviewers = [...new Set([row.created_by, ...(await projectManagerIds(env.DB, row.project_id))])].filter((m) => m !== meId);
      if (reviewers.length) {
        await tell(env, reviewers, {
          kind: 'TASK_SUBMITTED', title: `Chờ duyệt: ${row.title}`, body: `${me.fullName} đã nộp.${note}`, link: linkTo(id),
        });
      }
      break;
    }
    case 'approved':
      if (workers.length) await tell(env, workers, { kind: 'TASK_APPROVED', title: `Đã duyệt: ${row.title}`, body: `${me.fullName} đã duyệt task.`, link: linkTo(id) });
      break;
    case 'reopened':
      if (workers.length) await tell(env, workers, { kind: 'TASK_UPDATED', title: `Mở lại: ${row.title}`, body: `${me.fullName} mở lại task.${note}`, link: linkTo(id) });
      break;
    case 'returned':
      if (workers.length) await tell(env, workers, {
        kind: 'TASK_RETURNED', title: `Cần sửa: ${row.title}`, body: `${me.fullName} trả lại task.${note}`, link: linkTo(id),
      });
      break;
  }
  return one(env, id);
}

/** Members of the task's project (and tasks.manage holders) only; everyone else reads. */
export async function commentTask(env: Env, me: Me, id: number, raw: unknown): Promise<Ok> {
  mustBeCurrent(me);
  const body = sanitizeComment(raw);
  const [{ row, assignees }, commenters] = await Promise.all([load(env, id), commenterIds(env.DB, id)]);
  const access = await accessTo(env, me, row, assignees);
  if (access.archived) throw badRequest(ARCHIVED);
  if (!access.canComment) throw badRequest('Chỉ thành viên dự án mới bình luận được.');
  const meId = Number(me.memberId);
  await insertComment(env.DB, id, meId, body);
  // The task's people (creator, assignees) and anyone already in the discussion; never the writer.
  const concerned = [...new Set([row.created_by, ...assignees.map((a) => a.member_id), ...commenters])].filter((m) => m !== meId);
  if (concerned.length) await tell(env, concerned, { kind: 'TASK_COMMENT', title: `${me.fullName} bình luận: ${row.title}`, body: clip(body), link: linkTo(id) });
  return { success: true };
}

/**
 * After members have left the club (and been taken off their unfinished
 * tasks): tasks nobody is on any more go to their project's managers to
 * reassign, or to tasks.manage holders when the project has no current
 * manager left. Never throws: the leaving has already committed.
 */
export async function tellUnassigned(env: Env, taskIds: number[], leavers: string): Promise<void> {
  try {
    const orphans = await unassignedOpenTasks(env.DB, taskIds);
    const byProject = new Map<number, typeof orphans>();
    for (const t of orphans) byProject.set(t.project_id, [...(byProject.get(t.project_id) ?? []), t]);
    for (const [projectId, tasks] of byProject) {
      let to = await projectManagerIds(env.DB, projectId);
      if (to.length === 0) to = await activeHoldersOf(env.DB, 'tasks.manage');
      if (to.length === 0) continue;
      const titles = tasks.map((t) => t.title);
      await tell(env, to, {
        kind: 'TASK_UPDATED',
        title: tasks.length === 1 ? `Cần giao lại: ${titles[0]}` : `Cần giao lại ${tasks.length} task`,
        body: `${leavers} đã rời CLB, task không còn ai làm.${tasks.length > 1 ? ` ${clip(titles.join(', '))}` : ''}`,
        link: tasks.length === 1 ? linkTo(tasks[0]!.id) : `/tasks?project=${projectId}`,
      });
    }
  } catch (e) {
    try {
      await logEvent(env.DB, 'WARN', 'TASKS_RELEASE_NOTICE_FAILED', String(e));
    } catch {
      // Nothing left to do.
    }
  }
}

/** The 09:00 cron: tasks due tomorrow that nobody has submitted. Never throws. */
export async function remindTasksDue(env: Env, nowMs = Date.now()): Promise<void> {
  try {
    const rows = await tasksDueOn(env.DB, vnDate(nowMs, 1));
    await deliverEach(
      env,
      rows.map((r) => ({
        memberId: r.member_id,
        kind: 'TASK_DUE' as const,
        title: `Hạn ngày mai: ${r.title}`,
        body: 'Task chưa được nộp.',
        link: linkTo(r.id),
      })),
    );
    if (rows.length) await logEvent(env.DB, 'INFO', 'CRON_TASKS_DUE', `notified=${rows.length}`);
  } catch (e) {
    try {
      await logEvent(env.DB, 'WARN', 'CRON_TASKS_DUE_FAILED', String(e));
    } catch {
      // Nothing left to do.
    }
  }
}
