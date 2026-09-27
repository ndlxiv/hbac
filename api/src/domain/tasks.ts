import {
  type Me, type Ok, type Task, type TaskActivity, type TaskBoard, type TaskCard, type TaskDetail, type TaskInput,
  type TaskLink, type TaskPerson, taskMoveProblem,
} from '@hbac/contract';
import { logEvent } from '../db/log';
import {
  boardRev, commenterIds, currentMemberIds, deleteTaskRow, getTaskRow, insertComment, insertTask, listActivity, listTaskRows, memberNames, moveTaskRow,
  tasksDueOn, updateTaskRow, type AssigneeRow, type TaskRow,
} from '../db/tasks';
import type { Env } from '../env';
import { badRequest, forbidden, notFound } from '../lib/errors';
import { deliver, deliverEach } from './inbox';
import { can } from './rbac';
import { changedFields, editSummary, moveEvent, sanitizeComment, sanitizeMove, sanitizeTask, vnDate } from './task-rules';

/**
 * The task board (Plan L). The rules are in task-rules.ts; this file reads,
 * decides with them, writes, and then tells the people concerned through the
 * in-app inbox (after the write, never throwing).
 */

const iso = (utc: string) => `${utc.replace(' ', 'T')}Z`;
const person = (id: number, fullName: string): TaskPerson => ({ memberId: String(id), fullName });
const linkTo = (id: number) => `/tasks?task=${id}`;
const clip = (s: string, n = 200) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

function toCard(r: TaskRow, assignees: AssigneeRow[]): TaskCard {
  return {
    id: r.id,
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

/** The board is for current members; alumni settle old bills, they do not take on work. */
function mustBeCurrent(me: Me): void {
  if (me.status !== 'active') throw forbidden('tasks: alumni');
}

async function load(env: Env, id: number): Promise<{ row: TaskRow; assignees: AssigneeRow[] }> {
  const { task, assignees } = await getTaskRow(env.DB, id);
  if (!task) throw notFound('Không tìm thấy task.');
  return { row: task, assignees };
}

const isReviewer = (me: Me, row: TaskRow) => row.created_by === Number(me.memberId) || can(me, 'tasks.manage');

/** Only current members can be given work; `keep` are people already on the task. */
async function checkAssignees(env: Env, input: TaskInput, keep: number[] = []): Promise<void> {
  const ids = input.assigneeIds.map(Number);
  const ok = new Set([...(await currentMemberIds(env.DB, ids)), ...keep]);
  if (ids.some((id) => !ok.has(id))) throw badRequest('Chỉ giao việc được cho thành viên đang sinh hoạt.');
}

/** The board, or only its revision when the caller already holds that revision (the usual poll). */
export async function listTasks(env: Env, me: Me, since: unknown): Promise<TaskBoard> {
  mustBeCurrent(me);
  if (typeof since === 'number' && since === (await boardRev(env.DB))) return { rev: since, cards: null };
  const { rev, tasks, assignees } = await listTaskRows(env.DB);
  const byTask = new Map<number, AssigneeRow[]>();
  for (const a of assignees) byTask.set(a.task_id, [...(byTask.get(a.task_id) ?? []), a]);
  return { rev, cards: tasks.map((t) => toCard(t, byTask.get(t.id) ?? [])) };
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

export async function createTask(env: Env, me: Me, raw: unknown): Promise<Task> {
  mustBeCurrent(me);
  const input = sanitizeTask(raw);
  await checkAssignees(env, input);
  const id = await insertTask(env.DB, input, Number(me.memberId));
  await logEvent(env.DB, 'INFO', 'CREATE_TASK', `#${id} "${input.title}"`, me.fullName);
  const others = input.assigneeIds.map(Number).filter((m) => m !== Number(me.memberId));
  const notice = assignedNotice({ id, title: input.title, dueDate: input.dueDate }, me.fullName, others);
  if (others.length) await deliver(env, notice.ids, notice.n);
  return one(env, id);
}

export async function updateTask(env: Env, me: Me, id: number, raw: unknown): Promise<Task> {
  mustBeCurrent(me);
  const { row, assignees } = await load(env, id);
  if (!isReviewer(me, row)) throw forbidden(`updateTask #${id}`);
  const input = sanitizeTask(raw);
  const before: TaskInput = {
    title: row.title,
    description: row.description,
    assigneeIds: assignees.map((a) => String(a.member_id)),
    dueDate: row.due_date,
    priority: row.priority,
    links: JSON.parse(row.links) as TaskLink[],
  };
  // Someone already on the task stays allowed even if they have since left: removing them is the editor's call.
  await checkAssignees(env, input, assignees.map((a) => a.member_id));
  const names = new Map(assignees.map((a) => [String(a.member_id), a.full_name]));
  const added = input.assigneeIds.filter((m) => !before.assigneeIds.includes(m));
  for (const [mid, name] of await memberNames(env.DB, added.map(Number))) names.set(String(mid), name);
  await updateTaskRow(env.DB, id, input, Number(me.memberId), editSummary(before, input, names));

  // Everyone the task concerns hears about it, the editor excepted: newcomers get
  // "Việc mới", people taken off are told, and the rest learn what changed.
  const meId = Number(me.memberId);
  const newcomers = added.map(Number).filter((m) => m !== meId);
  if (newcomers.length) {
    const notice = assignedNotice({ id, title: input.title, dueDate: input.dueDate }, me.fullName, newcomers);
    await deliver(env, notice.ids, notice.n);
  }
  const removed = before.assigneeIds.filter((m) => !input.assigneeIds.includes(m)).map(Number).filter((m) => m !== meId);
  if (removed.length) {
    await deliver(env, removed, {
      kind: 'TASK_UPDATED', title: `Không còn được giao: ${input.title}`, body: `${me.fullName} đã bỏ bạn khỏi task.`, link: linkTo(id),
    });
  }
  const fields = changedFields(before, input);
  const staying = [...new Set([row.created_by, ...input.assigneeIds.map(Number)])].filter(
    (m) => m !== meId && !newcomers.includes(m),
  );
  if (fields.length && staying.length) {
    await deliver(env, staying, {
      kind: 'TASK_UPDATED', title: `Task được sửa: ${input.title}`, body: `${me.fullName} sửa ${fields.join(', ')}.`, link: linkTo(id),
    });
  }
  return one(env, id);
}

export async function deleteTask(env: Env, me: Me, id: number): Promise<Ok> {
  mustBeCurrent(me);
  const { row, assignees } = await load(env, id);
  if (!isReviewer(me, row)) throw forbidden(`deleteTask #${id}`);
  await deleteTaskRow(env.DB, id);
  await logEvent(env.DB, 'INFO', 'DELETE_TASK', `#${id} "${row.title}"`, me.fullName);
  const concerned = [...new Set([row.created_by, ...assignees.map((a) => a.member_id)])].filter((m) => m !== Number(me.memberId));
  if (concerned.length) {
    // No link: the task is gone.
    await deliver(env, concerned, { kind: 'TASK_UPDATED', title: `Đã xoá task: ${row.title}`, body: `${me.fullName} đã xoá task.`, link: null });
  }
  return { success: true };
}

export async function moveTask(env: Env, me: Me, id: number, raw: unknown): Promise<Task> {
  mustBeCurrent(me);
  const move = sanitizeMove(raw);
  const { row, assignees } = await load(env, id);
  const meId = Number(me.memberId);
  if (row.status !== move.from) throw badRequest('Task vừa được người khác chuyển cột. Bảng đã được tải lại.');
  const problem = taskMoveProblem(move.from, move.to, {
    isAssignee: assignees.some((a) => a.member_id === meId),
    isReviewer: isReviewer(me, row),
  }, move.note);
  // Rules of this task, not permissions: a 400 keeps the exact reason on screen.
  if (problem) throw badRequest(problem);
  if (!(await moveTaskRow(env.DB, id, move.from, move.to, meId, move.note ?? ''))) {
    throw badRequest('Task vừa được người khác chuyển cột. Bảng đã được tải lại.');
  }

  const note = move.note ? ` "${clip(move.note)}"` : '';
  const workers = assignees.map((a) => a.member_id).filter((m) => m !== meId);
  switch (moveEvent(move.from, move.to)) {
    case 'submitted':
      if (row.created_by !== meId) {
        await deliver(env, [row.created_by], {
          kind: 'TASK_SUBMITTED', title: `Chờ duyệt: ${row.title}`, body: `${me.fullName} đã nộp.${note}`, link: linkTo(id),
        });
      }
      break;
    case 'approved':
      if (workers.length) await deliver(env, workers, { kind: 'TASK_APPROVED', title: `Đã duyệt: ${row.title}`, body: `${me.fullName} đã duyệt task.`, link: linkTo(id) });
      break;
    case 'reopened':
      if (workers.length) await deliver(env, workers, { kind: 'TASK_UPDATED', title: `Mở lại: ${row.title}`, body: `${me.fullName} mở lại task.${note}`, link: linkTo(id) });
      break;
    case 'returned':
      if (workers.length) await deliver(env, workers, {
        kind: 'TASK_RETURNED', title: `Cần sửa: ${row.title}`, body: `${me.fullName} trả lại task.${note}`, link: linkTo(id),
      });
      break;
  }
  return one(env, id);
}

export async function commentTask(env: Env, me: Me, id: number, raw: unknown): Promise<Ok> {
  mustBeCurrent(me);
  const body = sanitizeComment(raw);
  const [{ row, assignees }, commenters] = await Promise.all([load(env, id), commenterIds(env.DB, id)]);
  const meId = Number(me.memberId);
  await insertComment(env.DB, id, meId, body);
  // The task's people (creator, assignees) and anyone already in the discussion; never the writer.
  const concerned = [...new Set([row.created_by, ...assignees.map((a) => a.member_id), ...commenters])].filter((m) => m !== meId);
  if (concerned.length) await deliver(env, concerned, { kind: 'TASK_COMMENT', title: `${me.fullName} bình luận: ${row.title}`, body: clip(body), link: linkTo(id) });
  return { success: true };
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

