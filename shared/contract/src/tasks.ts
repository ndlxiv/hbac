/**
 * Projects and their tasks on a Kanban board (Plans L and M).
 *
 * Like OpenProject: a project has members, each a manager or a member. Every
 * current club member can READ every project; its members comment, move tasks,
 * are assigned and create tasks (assigned to anyone in the project), and edit or
 * delete the tasks they created until those are submitted (Plan AS, decided
 * 01/10/2026, as in Trello, Asana or Jira); its managers edit, review and delete
 * every task and manage its members. Holders of `projects.create` create
 * projects and manage the ones they create; holders of `tasks.manage` act as a
 * manager everywhere. Alumni see nothing.
 *
 * A project is a team's (one gen, then archived and replaced) or an event /
 * joint project (optional dates). An archived project is read-only for all.
 */

export type TaskStatus = 'todo' | 'doing' | 'review' | 'done';

/**
 * The board holds the work in progress only (Plan AV): tasks not done, or done
 * within this many days, of projects not archived. Older finished tasks and an
 * archived project's are read on request (listProjectHistory), 100 at a time.
 */
export const TASK_BOARD_DONE_DAYS = 30;
export const TASK_HISTORY_PAGE = 100;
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

export type ProjectRole = 'manager' | 'member';

export const PROJECT_ROLE_LABEL: Record<ProjectRole, string> = { manager: 'Quản lý', member: 'Thành viên' };

export type ProjectKind = 'team' | 'event';

export const PROJECT_KIND_LABEL: Record<ProjectKind, string> = { team: 'Dự án ban', event: 'Sự kiện, dự án chung' };

/** How the caller relates to a task. A reviewer is a manager of its project or a holder of tasks.manage. */
export interface TaskActor {
  isAssignee: boolean;
  isReviewer: boolean;
}

/** Everything the caller may do on one task, from their role in its project. */
export interface TaskAccess extends TaskActor {
  /** Members of the project (and tasks.manage holders) comment; everyone else only reads. */
  canComment: boolean;
}

/**
 * The one access rule, used by the server to decide and by the UI to offer
 * only what will succeed. `role` is the caller's role in the task's project
 * (null when not a member); `manageAll` is holding tasks.manage. Nobody
 * changes anything in an archived project.
 */
export function taskAccess(role: ProjectRole | null, manageAll: boolean, assigned: boolean, archived = false): TaskAccess {
  if (archived) return { isAssignee: false, isReviewer: false, canComment: false };
  return {
    isAssignee: assigned && role !== null,
    isReviewer: role === 'manager' || manageAll,
    canComment: role !== null || manageAll,
  };
}

/**
 * Edit a project's details and members, archive or reopen it: its managers and
 * tasks.manage holders (only reopening while archived).
 */
export const canManageProject = (role: ProjectRole | null, manageAll: boolean) => role === 'manager' || manageAll;

/** Create a task in a project: anyone in it, and tasks.manage holders; nobody while it is archived (Plan AS). */
export const canCreateTask = (role: ProjectRole | null, manageAll: boolean, archived = false) =>
  !archived && (role !== null || manageAll);

/** A comment is edited within this many minutes of being sent; deleted at any time (Plan DE B, 29/11/2026). */
export const COMMENT_EDIT_MINUTES = 5;

/**
 * May the caller edit or delete this line of a task's conversation? Only their own comment (never a line of history), on a
 * project not archived; an edit only within `COMMENT_EDIT_MINUTES` of sending it. Null when they may, else why not.
 */
export function commentChangeProblem(
  what: 'edit' | 'delete',
  line: { kind: TaskActivityKind; mine: boolean; at: string } | null,
  archived: boolean,
  nowMs: number,
): string | null {
  if (!line || line.kind !== 'comment') return 'Không tìm thấy bình luận.';
  if (!line.mine) return 'Chỉ người viết mới sửa hoặc xoá được bình luận.';
  if (archived) return 'Dự án đã lưu trữ.';
  if (what === 'edit' && nowMs - Date.parse(line.at) > COMMENT_EDIT_MINUTES * 60_000) return `Chỉ sửa được trong ${COMMENT_EDIT_MINUTES} phút sau khi gửi.`;
  return null;
}

/**
 * Take a task nobody has yet (Plan DE A, 29/11/2026): anyone in its project, while it is still to do or being done, on a
 * project not archived. Null when they may, else why not, in words for the screen.
 */
export function claimProblem(t: { inProject: boolean; assignees: number; status: TaskStatus; archived: boolean }): string | null {
  if (t.archived) return 'Dự án đã lưu trữ.';
  if (!t.inProject) return 'Chỉ người trong dự án nhận được việc.';
  if (t.assignees > 0) return 'Việc đã có người làm.';
  if (t.status !== 'todo' && t.status !== 'doing') return 'Việc đã nộp hoặc đã xong.';
  return null;
}

/**
 * Edit or delete a task: its reviewers always; its creator, while still in the
 * project, until it is submitted. Once in Chờ duyệt or Hoàn thành it is the
 * reviewers' alone, so nobody rewrites work that is being or has been approved.
 */
export function canEditTask(access: TaskAccess, createdByMe: boolean, status: TaskStatus): boolean {
  return access.isReviewer || (createdByMe && access.canComment && (status === 'todo' || status === 'doing'));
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
  if (from === to) return 'Việc đã ở cột này.';
  if (!actor.isAssignee && !actor.isReviewer) return 'Chỉ người được giao hoặc người giao việc được chuyển việc này.';
  if (to === 'done' || from === 'done') {
    return actor.isReviewer ? null : 'Chỉ người giao việc được duyệt hoặc mở lại việc.';
  }
  if (from === 'review') {
    if (!actor.isReviewer) return 'Việc đang chờ duyệt: chỉ người giao việc được trả lại.';
    return note.trim() ? null : 'Ghi rõ cần sửa gì khi trả lại việc.';
  }
  return null;
}

export interface TaskInput {
  title: string;
  description: string;
  assigneeIds: string[];
  /** Vietnam calendar date 'YYYY-MM-DD', or null for no deadline. */
  dueDate: string | null;
  /** 'HH:MM' Vietnam time on that day, or null: due on the day (Plan notification rules, 03/12/2026). */
  dueTime?: string | null;
  priority: TaskPriority;
  links: TaskLink[];
}

export interface TaskPerson {
  memberId: string;
  fullName: string;
}

export interface ProjectMember {
  memberId: string;
  fullName: string;
  role: ProjectRole;
}

export interface Project {
  id: number;
  publicId: string;
  name: string;
  description: string;
  kind: ProjectKind;
  /** A team project's gen, set when it is created (or turned into one). */
  genName: string | null;
  /** False once the club has moved to a newer gen: time to archive it. */
  genCurrent: boolean;
  /** Vietnam calendar dates 'YYYY-MM-DD'; events only. */
  startsOn: string | null;
  endsOn: string | null;
  /** ISO instant, or null while open. */
  archivedAt: string | null;
  /** Managers first, then by name. */
  members: ProjectMember[];
  createdBy: TaskPerson;
  /** The Ban leading it and those taking part (Plan U): labels for the reports, they add no one. */
  teamId: number | null;
  partnerTeamIds: number[];
  /** The event it belongs to (Plan DI D), if any. */
  eventId: number | null;
  eventPublicId: string | null;
  eventTitle: string | null;
}

export interface ProjectInput {
  name: string;
  description: string;
  kind: ProjectKind;
  /** Ignored for a team project. */
  startsOn: string | null;
  endsOn: string | null;
  members: Array<{ memberId: string; role: ProjectRole }>;
  teamId?: number | null;
  partnerTeamIds?: number[];
  /**
   * An event project's event (Plan DI D): an event with no project yet. Left out, the link is not touched; null lets
   * it go. Ignored for a team project.
   */
  eventId?: number | null;
}

/** A card on the board: what the board needs, without the description or timeline. */
export interface TaskCard {
  id: number;
  publicId: string;
  projectId: number;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  dueTime: string | null;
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
  projects: Project[] | null;
  /**
   * Opens the board's live channel (Plan AJ) for 2 minutes; a fresh one comes
   * with every read. Null while the channel is switched off.
   */
  liveTicket?: string | null;
}

/** A page of a project's tasks that are not on the board (Plan AV), newest first. */
export interface TaskHistoryPage {
  cards: TaskCard[];
  hasMore: boolean;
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
  /** When its writer last edited it (a comment, within five minutes of sending it, Plan DE B). */
  editedAt?: string;
}

export interface TaskDetail {
  task: Task;
  /** Oldest first. */
  activity: TaskActivity[];
  /** The board's revision when this was read (Plan AE 3.3). */
  rev: number;
}

/** An open task's poll: the whole task, or only "unchanged" when the board's revision is the one the caller holds. */
export type TaskDetailPoll = TaskDetail | { rev: number; unchanged: true };

/**
 * One change to the board (Plan AJ): what a task write answers, and what the
 * live channel pushes to everyone else. Every write moves the board's revision
 * by exactly one, so `rev - 1` is the revision it was applied on top of: a
 * client holding that one applies it, any other sees a gap and reloads.
 */
export type TaskChange = TaskSaved | TaskDeleted;
/** A task created or changed, with the timeline line the change wrote (none for an edit that changed nothing). */
export interface TaskSaved {
  kind: 'task';
  rev: number;
  task: Task;
  activity: TaskActivity | null;
  /** `activity` is a comment edited in place: it replaces the line of its id (Plan DE B). */
  replaced?: boolean;
  /** A comment its writer deleted: the line of this id goes (Plan DE B). */
  removedActivityId?: number;
}
export interface TaskDeleted {
  kind: 'deleted';
  rev: number;
  taskId: number;
  projectId: number;
}
/**
 * What the board's live channel carries: a task change, or `refresh` after a
 * change it does not describe (a project, its members), read again by boards
 * that do not have that revision yet.
 */
export type TaskLiveMessage = TaskChange | { kind: 'refresh'; rev: number };

/**
 * A notification pushed to its recipient the moment it lands in their inbox
 * (Plan AM): shown as a pop-up, the bell and counts refresh. Only ever sent to
 * the member it was written for.
 */
export interface LiveNotification {
  kind: 'notification';
  notificationKind: string;
  title: string;
  body: string;
  /** In-app path, or null. */
  link: string | null;
}

/**
 * A bill changed (Plan BM, 24/10/2026): only its number, sent to the people who read it (its
 * creator, payer, members, approvers, those who read the club's money). Each screen reads again
 * what it shows of it, so nobody waits for F5 or sees a figure another member no longer sees.
 * `what`: 'money' (shares, payments, the bill itself), 'mail' (only its mail moved).
 */
export interface BillLiveMessage {
  kind: 'bill';
  billId: number;
  what: 'money' | 'mail';
}

/** What a "read again" push names (Plan LIVE): a part of the app whose open screens read again. */
export const LIVE_TOPICS = ['members', 'events', 'docs', 'announcements', 'mail', 'posts', 'settings', 'analytics'] as const;
export type LiveTopic = (typeof LIVE_TOPICS)[number];

/** Something others read moved (Plan LIVE): only the topics travel, never the data. */
export interface StaleLiveMessage {
  kind: 'stale';
  topics: LiveTopic[];
}

/** Everything the member's live channel carries (Plan AM): board changes (current members only), their own notifications, bill changes, "read again". */
export type AppLiveMessage = TaskLiveMessage | LiveNotification | BillLiveMessage | StaleLiveMessage;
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
