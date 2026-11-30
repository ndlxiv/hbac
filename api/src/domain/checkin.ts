import { sanitizeTeamLead } from './team-lead';
import { vnTime, type AttendanceStatus, type Audience, type EventInput } from '@hbac/contract';
import { badRequest, fieldError } from '../lib/errors';
import { sanitizeAudience } from './inbox';

/**
 * The rules of QR check-in, as pure functions: no database, so they are
 * tested directly. db/events.ts stores; domain/events.ts puts them together.
 */

/**
 * Is a code the one being shown right now? It lives for as long as the
 * presentation is open and dies only when it is closed (decided 29/09/2026: no
 * 30 s life any more, a sleeping projector keeps its code). Constant time.
 */
export function codeIsLive(scanned: string, stored: string | null): boolean {
  if (!stored) return false;
  if (scanned.length !== stored.length) return false;
  let diff = 0;
  for (let i = 0; i < scanned.length; i++) diff |= scanned.charCodeAt(i) ^ stored.charCodeAt(i);
  return diff === 0;
}

/** A fresh presentation code: 128 random bits, URL-safe. */
export function newPresentCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Present, late (more than `lateMinutes` after the start) or absent. */
export function attendanceStatus(checkedInMs: number | null, startsAt: string, lateMinutes: number): AttendanceStatus {
  if (checkedInMs === null) return 'absent';
  const start = vnTime(startsAt);
  if (Number.isNaN(start)) return 'present';
  return checkedInMs > start + lateMinutes * 60_000 ? 'late' : 'present';
}

/** Who is expected at an event: the audience without the members of a Ban left out of attendance (Plan DI C). */
export const withoutExempt = (ids: readonly number[], exempt: ReadonlySet<number>): number[] => ids.filter((id) => !exempt.has(id));

/** What an exempt member (an advisor) is told when they scan, or are added by hand. */
export const NO_ATTENDANCE_MESSAGE = 'Ban Cố vấn không cần điểm danh.';

/** Whether a member is in an audience, from what we already know about them (no query). */
export function inAudience(
  audience: Audience,
  member: { id: number; status: string; active: boolean; roleIds: number[]; teamId: number | null },
): boolean {
  if (!member.active || member.status !== 'active') return false;
  if (audience.kind === 'all') return true;
  if (audience.kind === 'members') return audience.memberIds.map(Number).includes(member.id);
  if (audience.kind === 'teams') return member.teamId !== null && audience.teamIds.includes(member.teamId);
  return audience.roleIds.some((r) => member.roleIds.includes(r));
}

const TITLE_MAX = 120;
const LOCATION_MAX = 120;

export function sanitizeEvent(raw: unknown): EventInput {
  const d = (raw ?? {}) as Partial<Record<keyof EventInput, unknown>>;
  const title = String(d.title ?? '').trim();
  const location = String(d.location ?? '').trim();
  const startsAt = String(d.startsAt ?? '').trim();
  const lateMinutes = Number(d.lateMinutes ?? 15);
  if (!title) throw fieldError('title', 'Sự kiện cần có tên.');
  if (title.length > TITLE_MAX) throw fieldError('title', `Tên sự kiện tối đa ${TITLE_MAX} ký tự.`);
  if (location.length > LOCATION_MAX) throw fieldError('location', `Địa điểm tối đa ${LOCATION_MAX} ký tự.`);
  if (Number.isNaN(vnTime(startsAt))) throw fieldError('startsAt', 'Giờ bắt đầu không hợp lệ.');
  if (!Number.isInteger(lateMinutes) || lateMinutes < 0 || lateMinutes > 240) {
    throw fieldError('lateMinutes', 'Mốc tính muộn phải từ 0 đến 240 phút.');
  }
  const kind = (d.kind ?? 'event') as EventInput['kind'];
  if (kind !== 'meeting' && kind !== 'event' && kind !== 'other') throw badRequest('Loại sự kiện không hợp lệ.');
  const endsAt = d.endsAt == null || String(d.endsAt).trim() === '' ? null : String(d.endsAt).trim();
  if (endsAt !== null) {
    if (Number.isNaN(vnTime(endsAt))) throw fieldError('endsAt', 'Giờ kết thúc không hợp lệ.');
    if (vnTime(endsAt) <= vnTime(startsAt)) throw fieldError('endsAt', 'Giờ kết thúc phải sau giờ bắt đầu.');
  }
  const lead = sanitizeTeamLead(d.teamId, d.partnerTeamIds);
  return { title, kind, location, startsAt, lateMinutes, audience: sanitizeAudience(d.audience), endsAt, ...lead, remindByMail: d.remindByMail === true };
}
