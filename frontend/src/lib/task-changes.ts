import type { Task, TaskActivity, TaskBoard, TaskCard, TaskChange, TaskDetail } from '@hbac/contract';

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
    projectId: t.projectId,
    title: t.title,
    status: t.status,
    priority: t.priority,
    dueDate: t.dueDate,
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
  const activity = withLine(detail.activity, change.activity);
  if (change.rev <= seen) return activity === detail.activity ? detail : { ...detail, activity };
  return { ...detail, task: change.task, activity, applied: change.rev };
}

function withLine(lines: TaskActivity[], line: TaskActivity | null): TaskActivity[] {
  if (!line || lines.some((a) => a.id === line.id)) return lines;
  return [...lines, line].sort((a, b) => a.id - b.id);
}
