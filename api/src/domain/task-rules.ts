import { sanitizeTeamLead } from './team-lead';
import {
  TASK_STATUSES, type ProjectInput, type ProjectKind, type ProjectRole, type TaskInput, type TaskLink, type TaskMove, type TaskPriority, type TaskStatus,
} from '@hbac/contract';
import { badRequest, fieldError } from '../lib/errors';

/**
 * The rules of the task board, as pure functions: no database, so they are
 * tested directly. db/tasks.ts stores; domain/tasks.ts puts them together.
 */

export const TITLE_MAX = 120;
export const DESCRIPTION_MAX = 4000;
export const COMMENT_MAX = 2000;
export const LINKS_MAX = 10;
export const ASSIGNEES_MAX = 30;
const URL_MAX = 2000;
const LINK_TITLE_MAX = 120;

const PRIORITIES: readonly TaskPriority[] = ['low', 'normal', 'high'];
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export const isTaskStatus = (s: unknown): s is TaskStatus => TASK_STATUSES.includes(s as TaskStatus);

/** A real calendar date 'YYYY-MM-DD' (31/02 refused). */
export function isCalendarDate(s: string): boolean {
  const m = DATE.exec(s);
  if (!m) return false;
  const [y, mo, d] = m.slice(1).map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

/** Today's date in Vietnam, 'YYYY-MM-DD', shifted by `days`. */
export function vnDate(nowMs: number, days = 0): string {
  return new Date(nowMs + 7 * 3_600_000 + days * 86_400_000).toISOString().slice(0, 10);
}

export function sanitizeLinks(raw: unknown): TaskLink[] {
  if (raw == null) return [];
  if (!Array.isArray(raw)) throw badRequest('Danh sách liên kết không hợp lệ.');
  const links = raw.map((l) => {
    const d = (l ?? {}) as Partial<Record<keyof TaskLink, unknown>>;
    const url = String(d.url ?? '').trim();
    const title = String(d.title ?? '').trim();
    let ok = false;
    try {
      ok = url.length <= URL_MAX && new URL(url).protocol === 'https:';
    } catch {
      ok = false;
    }
    if (!ok) throw badRequest('Liên kết phải bắt đầu bằng https://');
    if (title.length > LINK_TITLE_MAX) throw badRequest(`Tên liên kết tối đa ${LINK_TITLE_MAX} ký tự.`);
    return { url, title };
  });
  if (links.length > LINKS_MAX) throw badRequest(`Tối đa ${LINKS_MAX} link.`);
  return links;
}

export function sanitizeTask(raw: unknown): TaskInput {
  const d = (raw ?? {}) as Partial<Record<keyof TaskInput, unknown>>;
  const title = String(d.title ?? '').trim();
  const description = String(d.description ?? '').trim();
  const dueRaw = d.dueDate == null ? '' : String(d.dueDate).trim();
  const timeRaw = d.dueTime == null ? '' : String(d.dueTime).trim();
  const priority = (d.priority ?? 'normal') as TaskPriority;
  if (!title) throw fieldError('title', 'Việc cần có tiêu đề.');
  if (title.length > TITLE_MAX) throw fieldError('title', `Tiêu đề tối đa ${TITLE_MAX} ký tự.`);
  if (description.length > DESCRIPTION_MAX) throw fieldError('description', `Mô tả tối đa ${DESCRIPTION_MAX} ký tự.`);
  if (dueRaw && !isCalendarDate(dueRaw)) throw fieldError('dueDate', 'Hạn chót không hợp lệ.');
  if (timeRaw && !/^([01]\d|2[0-3]):[0-5]\d$/.test(timeRaw)) throw fieldError('dueTime', 'Giờ hạn không hợp lệ.');
  if (!PRIORITIES.includes(priority)) throw badRequest('Mức ưu tiên không hợp lệ.');
  if (!Array.isArray(d.assigneeIds)) throw badRequest('Chọn người được giao.');
  const assigneeIds = [...new Set(d.assigneeIds.map((x) => String(x)))];
  if (assigneeIds.some((x) => !/^\d+$/.test(x))) throw badRequest('Người được giao không hợp lệ.');
  // No one yet is allowed (Plan DE A): a task can wait for someone to take it.
  if (assigneeIds.length > ASSIGNEES_MAX) throw badRequest(`Tối đa ${ASSIGNEES_MAX} người được giao.`);
  return { title, description, assigneeIds, dueDate: dueRaw || null, dueTime: dueRaw && timeRaw ? timeRaw : null, priority, links: sanitizeLinks(d.links) };
}

export const PROJECT_NAME_MAX = 80;
export const PROJECT_DESCRIPTION_MAX = 500;
export const PROJECT_MEMBERS_MAX = 200;

/**
 * A project: a name, a description, its kind, and its members with their roles
 * (at least one manager). Dates are for events only, both optional, in order.
 */
export function sanitizeProject(raw: unknown): ProjectInput {
  const d = (raw ?? {}) as Partial<Record<keyof ProjectInput, unknown>>;
  const name = String(d.name ?? '').trim().replace(/\s+/g, ' ');
  const description = String(d.description ?? '').trim();
  if (!name) throw fieldError('name', 'Dự án cần có tên.');
  if (name.length > PROJECT_NAME_MAX) throw fieldError('name', `Tên dự án tối đa ${PROJECT_NAME_MAX} ký tự.`);
  if (description.length > PROJECT_DESCRIPTION_MAX) throw fieldError('description', `Mô tả tối đa ${PROJECT_DESCRIPTION_MAX} ký tự.`);
  const kind = (d.kind ?? 'event') as ProjectKind;
  if (kind !== 'team' && kind !== 'event') throw badRequest('Loại dự án không hợp lệ.');
  const date = (v: unknown, what: string, field: string) => {
    const s = v == null ? '' : String(v).trim();
    if (s && !isCalendarDate(s)) throw fieldError(field, `Ngày ${what} không hợp lệ.`);
    return s || null;
  };
  const startsOn = kind === 'event' ? date(d.startsOn, 'bắt đầu', 'startsOn') : null;
  const endsOn = kind === 'event' ? date(d.endsOn, 'kết thúc', 'endsOn') : null;
  if (startsOn && endsOn && endsOn < startsOn) throw fieldError('endsOn', 'Ngày kết thúc phải sau ngày bắt đầu.');
  if (!Array.isArray(d.members)) throw badRequest('Danh sách thành viên dự án không hợp lệ.');
  const byId = new Map<string, ProjectRole>();
  for (const m of d.members as Array<Record<string, unknown>>) {
    const memberId = String(m?.memberId ?? '');
    const role = m?.role;
    if (!/^\d+$/.test(memberId) || (role !== 'manager' && role !== 'member')) throw badRequest('Thành viên dự án không hợp lệ.');
    byId.set(memberId, role);
  }
  if (byId.size > PROJECT_MEMBERS_MAX) throw badRequest(`Tối đa ${PROJECT_MEMBERS_MAX} thành viên mỗi dự án.`);
  const members = [...byId].map(([memberId, role]) => ({ memberId, role }));
  if (!members.some((m) => m.role === 'manager')) throw badRequest('Dự án cần ít nhất một người quản lý.');
  const eventId = d.eventId === undefined ? undefined : d.eventId === null || d.eventId === '' ? null : Number(d.eventId);
  if (eventId !== undefined && eventId !== null && !(Number.isInteger(eventId) && eventId > 0)) throw badRequest('Sự kiện không hợp lệ.');
  return { name, description, kind, startsOn, endsOn, members, ...sanitizeTeamLead(d.teamId, d.partnerTeamIds), ...(eventId === undefined ? {} : { eventId }) };
}

export function sanitizeComment(raw: unknown): string {
  const body = String(raw ?? '').trim();
  if (!body) throw badRequest('Bình luận trống.');
  if (body.length > COMMENT_MAX) throw badRequest(`Bình luận tối đa ${COMMENT_MAX} ký tự.`);
  return body;
}

export function sanitizeMove(raw: unknown): TaskMove {
  const d = (raw ?? {}) as Partial<Record<keyof TaskMove, unknown>>;
  if (!isTaskStatus(d.from) || !isTaskStatus(d.to)) throw badRequest('Trạng thái không hợp lệ.');
  const note = String(d.note ?? '').trim();
  if (note.length > COMMENT_MAX) throw badRequest(`Ghi chú tối đa ${COMMENT_MAX} ký tự.`);
  return { from: d.from, to: d.to, note };
}

/**
 * The notification a move raises, if any. Starting or pausing work (Cần làm ↔
 * Đang làm) tells nobody: it is the assignee's own business and would be noise.
 */
export function moveEvent(from: TaskStatus, to: TaskStatus): 'submitted' | 'approved' | 'returned' | 'reopened' | null {
  if (to === 'review') return 'submitted';
  if (to === 'done') return 'approved';
  if (from === 'review') return 'returned';
  if (from === 'done') return 'reopened';
  return null;
}

/** What an edit changed, in words, for the timeline. Empty when nothing did. */
/** Which details an edit changed, in words ('tiêu đề', 'hạn chót', ...). Assignees are not details. */
export function changedFields(before: TaskInput, after: TaskInput): string[] {
  const parts: string[] = [];
  if (before.title !== after.title) parts.push('tiêu đề');
  if (before.description !== after.description) parts.push('mô tả');
  if (before.dueDate !== after.dueDate || (before.dueTime ?? null) !== (after.dueTime ?? null)) parts.push('hạn chót');
  if (before.priority !== after.priority) parts.push('ưu tiên');
  if (JSON.stringify(before.links) !== JSON.stringify(after.links)) parts.push('link');
  return parts;
}

export function editSummary(
  before: TaskInput,
  after: TaskInput,
  names: Map<string, string>,
): string {
  const parts = changedFields(before, after);
  const added = after.assigneeIds.filter((id) => !before.assigneeIds.includes(id));
  const removed = before.assigneeIds.filter((id) => !after.assigneeIds.includes(id));
  const who = (ids: string[]) => ids.map((id) => names.get(id) ?? `#${id}`).join(', ');
  const lines: string[] = [];
  if (parts.length) lines.push(`Sửa ${parts.join(', ')}`);
  if (added.length) lines.push(`Giao thêm: ${who(added)}`);
  if (removed.length) lines.push(`Bỏ giao: ${who(removed)}`);
  return lines.join('. ');
}
