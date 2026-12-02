import { TASK_STATUSES, type Task, type TaskActivity, type TaskBoard, type TaskCard, type TaskChange, type TaskDetail, type TaskLiveMessage } from '@hbac/contract';

/**
 * Applying one change to what the page holds (Plan AJ): the answer to the
 * member's own write, and later what the live channel pushes about everyone
 * else's. Pure, so the rules are tested without a server.
 *
 * Every write moves the board's revision by exactly one, so a change numbered
 * `rev` was made on top of `rev - 1`. A board holding exactly that applies it
 * and moves to `rev`; one already past it has it (a reload got there first);
 * any other has missed something in between: the change is still shown, the
 * revision stays where it was, and the caller reloads the board.
 */

/** A card is a task without its description, links and creation time: what the board holds. */
export function cardOf(t: Task | TaskCard): TaskCard {
  return {
    id: t.id,
    publicId: t.publicId,
    projectId: t.projectId,
    title: t.title,
    status: t.status,
    priority: t.priority,
    dueDate: t.dueDate,
    dueTime: t.dueTime,
    assignees: t.assignees,
    createdBy: t.createdBy,
    updatedAt: t.updatedAt,
    doneAt: t.doneAt,
    commentCount: t.commentCount,
    linkCount: t.linkCount,
  };
}

export type Applied = { board: TaskBoard; gap: boolean };

export function applyToBoard(board: TaskBoard, change: TaskChange): Applied {
  if (!board.cards || change.rev <= board.rev) return { board, gap: false };
  const cards =
    change.kind === 'deleted'
      ? board.cards.filter((c) => c.id !== change.taskId)
      : board.cards.some((c) => c.id === change.task.id)
        ? board.cards.map((c) => (c.id === change.task.id ? cardOf(change.task) : c))
        : [cardOf(change.task), ...board.cards];
  const next = change.rev === board.rev + 1;
  return { board: { ...board, cards, rev: next ? change.rev : board.rev }, gap: !next };
}

/**
 * The open task as the page holds it: `applied` is the newest change already
 * shown; `deleted` once it is gone; `partial` while only its card is known.
 */
export type HeldDetail = TaskDetail & { applied?: number; deleted?: boolean; partial?: boolean };

/**
 * What a task shows before it has been read (Plan AJ 2.4): its card from the
 * board, so the title, column, people and deadline are there at once; the
 * description, links and timeline follow.
 */
export function fromCard(card: TaskCard): HeldDetail {
  return { task: { ...card, description: '', links: [], createdAt: card.updatedAt }, activity: [], rev: -1, partial: true };
}

/**
 * The open task: its new state and the line the change wrote, once (a line
 * both answered and pushed is not doubled). Null when it was deleted; the same
 * object when the change is about another task. Lines always merge; the task's
 * fields only move forward, so a change arriving late never undoes a newer one.
 * Its own revision is left alone, so its next poll still reads it whole.
 */
export function applyToDetail(detail: HeldDetail, change: TaskChange): HeldDetail | null {
  if (change.kind === 'deleted') return change.taskId === detail.task.id ? null : detail;
  if (change.task.id !== detail.task.id) return detail;
  const seen = detail.applied ?? detail.rev;
  // A comment edited in place replaces its line; one deleted goes (Plan DE B).
  const activity =
    change.removedActivityId !== undefined
      ? withoutLine(detail.activity, change.removedActivityId)
      : change.replaced && change.activity
        ? replaceLine(detail.activity, change.activity)
        : withLine(detail.activity, change.activity);
  if (change.rev <= seen) return activity === detail.activity ? detail : { ...detail, activity };
  return { ...detail, task: change.task, activity, applied: change.rev };
}

function withoutLine(lines: TaskActivity[], id: number): TaskActivity[] {
  return lines.some((a) => a.id === id) ? lines.filter((a) => a.id !== id) : lines;
}

function replaceLine(lines: TaskActivity[], line: TaskActivity): TaskActivity[] {
  return lines.some((a) => a.id === line.id) ? lines.map((a) => (a.id === line.id ? line : a)) : lines;
}

function withLine(lines: TaskActivity[], line: TaskActivity | null): TaskActivity[] {
  if (!line || lines.some((a) => a.id === line.id)) return lines;
  return [...lines, line].sort((a, b) => a.id - b.id);
}

/**
 * A frame from the board's live channel (Plan AJ 3.3), or null for anything
 * unexpected: it is checked, not trusted, before it touches what is on screen.
 */
export function parseTaskLive(data: unknown): TaskLiveMessage | null {
  if (typeof data !== 'string' || data === 'pong') return null;
  let m: Record<string, unknown>;
  try {
    m = JSON.parse(data) as Record<string, unknown>;
  } catch {
    return null;
  }
  const int = (v: unknown) => Number.isInteger(v) && (v as number) >= 0;
  if (!m || !int(m.rev)) return null;
  if (m.kind === 'refresh') return { kind: 'refresh', rev: m.rev as number };
  if (m.kind === 'deleted') return int(m.taskId) && int(m.projectId) ? (m as unknown as TaskLiveMessage) : null;
  if (m.kind !== 'task') return null;
  const t = m.task as Record<string, unknown> | null;
  const a = m.activity as Record<string, unknown> | null;
  const taskOk =
    !!t && int(t.id) && int(t.projectId) && typeof t.title === 'string' && TASK_STATUSES.includes(t.status as never) &&
    Array.isArray(t.assignees) && Array.isArray(t.links) && typeof t.description === 'string';
  const lineOk = a === null || (!!a && int(a.id) && typeof a.body === 'string' && typeof a.kind === 'string');
  return taskOk && lineOk ? (m as unknown as TaskLiveMessage) : null;
}

/** A refresh (a project changed) matters only to a board that does not have its revision yet. */
export const refreshNeeded = (board: TaskBoard | undefined, rev: number) => !board?.cards || rev > board.rev;

/** Whether a task change can move the nav's "tasks for me": its status or its people, or the task coming or going. */
export function countsMayMove(change: TaskChange, before: { status: string; assignees: Array<{ memberId: string }> } | undefined): boolean {
  if (change.kind !== 'task' || !before) return true;
  const ids = (a: Array<{ memberId: string }>) => a.map((x) => x.memberId).sort().join(',');
  return change.task.status !== before.status || ids(change.task.assignees) !== ids(before.assignees);
}
