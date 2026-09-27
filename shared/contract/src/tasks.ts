/**
 * Tasks on the club's Kanban board (Plan L).
 *
 * Created by holders of `tasks.manage`, assigned to one or more current
 * members, reviewed by their creator: assignees submit ('review'), the
 * creator approves ('done') or sends the task back with a note. Every
 * current member sees the whole board; alumni do not.
 */

export type TaskStatus = 'todo' | 'doing' | 'review' | 'done';
export type TaskPriority = 'low' | 'normal' | 'high';

export const TASK_STATUSES: readonly TaskStatus[] = ['todo', 'doing', 'review', 'done'];

export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  todo: 'Cần làm',
  doing: 'Đang làm',
  review: 'Chờ duyệt',
  done: 'Hoàn thành',
};

export const TASK_PRIORITY_LABEL: Record<TaskPriority, string> = {
  low: 'Thấp',
  normal: 'Vừa',
  high: 'Cao',
};

/** A link attached to a task: https only. The title is optional. */
export interface TaskLink {
  url: string;
  title: string;
}

export type TaskLinkKind = 'sheet' | 'doc' | 'slides' | 'form' | 'drive' | 'link';

/** What a link points at, from its address alone (the file is never read). */
export function taskLinkKind(url: string): TaskLinkKind {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return 'link';
  }
  const host = u.hostname.toLowerCase();
  if (host === 'docs.google.com') {
    if (u.pathname.startsWith('/spreadsheets')) return 'sheet';
    if (u.pathname.startsWith('/document')) return 'doc';
    if (u.pathname.startsWith('/presentation')) return 'slides';
    if (u.pathname.startsWith('/forms')) return 'form';
  }
  if (host === 'forms.gle') return 'form';
  if (host === 'drive.google.com') return 'drive';
  return 'link';
}

/** How the caller relates to a task. A reviewer is its creator or a holder of tasks.manage. */
export interface TaskActor {
  isAssignee: boolean;
  isReviewer: boolean;
}

/**
 * Why this move is not allowed, or null when it is.
 *
 * - Cần làm ↔ Đang làm: an assignee or a reviewer.
 * - To Chờ duyệt (submitting): an assignee or a reviewer.
 * - To Hoàn thành (approving) and out of it (reopening): a reviewer only.
 * - Out of Chờ duyệt back to work (sending back): a reviewer only, with a note.
 */
export function taskMoveProblem(from: TaskStatus, to: TaskStatus, actor: TaskActor, note = ''): string | null {
  if (from === to) return 'Task đã ở cột này.';
  if (!actor.isAssignee && !actor.isReviewer) return 'Chỉ người được giao hoặc người giao việc được chuyển task này.';
  if (to === 'done' || from === 'done') {
    return actor.isReviewer ? null : 'Chỉ người giao việc được duyệt hoặc mở lại task.';
  }
  if (from === 'review') {
    if (!actor.isReviewer) return 'Task đang chờ duyệt: chỉ người giao việc được trả lại.';
    return note.trim() ? null : 'Ghi rõ cần sửa gì khi trả lại task.';
  }
  return null;
}

export interface TaskInput {
  title: string;
  description: string;
  assigneeIds: string[];
  /** Vietnam calendar date 'YYYY-MM-DD', or null for no deadline. */
  dueDate: string | null;
  priority: TaskPriority;
  links: TaskLink[];
}

export interface TaskPerson {
  memberId: string;
  fullName: string;
}

/** A card on the board: what the board needs, without the description or timeline. */
export interface TaskCard {
  id: number;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  assignees: TaskPerson[];
  createdBy: TaskPerson;
  /** ISO instants. */
  updatedAt: string;
  doneAt: string | null;
  commentCount: number;
  linkCount: number;
}

/**
 * The board and its revision. Polls send the revision they hold; when nothing
 * has changed since, `cards` is null and the client keeps what it has.
 */
export interface TaskBoard {
  rev: number;
  cards: TaskCard[] | null;
}

export interface Task extends TaskCard {
  description: string;
  links: TaskLink[];
  createdAt: string;
}

export type TaskActivityKind = 'created' | 'comment' | 'status' | 'edit';

/** One line of a task's timeline: a comment, or something that happened to it. */
export interface TaskActivity {
  id: number;
  kind: TaskActivityKind;
  by: TaskPerson;
  /** The comment, the note sent with a status change, or what an edit changed. */
  body: string;
  fromStatus: TaskStatus | null;
  toStatus: TaskStatus | null;
  /** ISO instant. */
  at: string;
}

export interface TaskDetail {
  task: Task;
  /** Oldest first. */
  activity: TaskActivity[];
}

/**
 * A status change. `from` is the column the caller saw the card in: if the
 * task has moved since, the change is refused instead of applied to a state
 * the caller never saw.
 */
export interface TaskMove {
  from: TaskStatus;
  to: TaskStatus;
  /** Optional when submitting, required when sending a task back. */
  note?: string;
}
