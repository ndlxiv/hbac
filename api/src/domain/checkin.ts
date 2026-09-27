import { vnTime, type AttendanceStatus, type Audience, type EventInput } from '@hbac/contract';
import { badRequest } from '../lib/errors';
import { sanitizeAudience } from './inbox';

/**
 * The rules of QR check-in, as pure functions: no database, so they are
 * tested directly. db/events.ts stores; domain/events.ts puts them together.
 */

/** The presentation counts as open for this long after its last keep-alive. */
export const PRESENT_TTL_MS = 30_000;

/** Is a code the one being shown right now? Compared in constant time. */
export function codeIsLive(
  scanned: string,
  stored: { code: string | null; seenMs: number | null },
  nowMs: number,
): boolean {
  if (!stored.code || stored.seenMs === null || nowMs - stored.seenMs > PRESENT_TTL_MS) return false;
  if (scanned.length !== stored.code.length) return false;
  let diff = 0;
  for (let i = 0; i < scanned.length; i++) diff |= scanned.charCodeAt(i) ^ stored.code.charCodeAt(i);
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

/** Whether a member is in an audience, from what we already know about them (no query). */
export function inAudience(
  audience: Audience,
  member: { id: number; status: string; active: boolean; roleIds: number[] },
): boolean {
  if (!member.active || member.status !== 'active') return false;
  if (audience.kind === 'all') return true;
  if (audience.kind === 'members') return audience.memberIds.map(Number).includes(member.id);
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
  if (!title) throw badRequest('Sự kiện cần có tên.');
  if (title.length > TITLE_MAX) throw badRequest(`Tên sự kiện tối đa ${TITLE_MAX} ký tự.`);
  if (location.length > LOCATION_MAX) throw badRequest(`Địa điểm tối đa ${LOCATION_MAX} ký tự.`);
  if (Number.isNaN(vnTime(startsAt))) throw badRequest('Giờ bắt đầu không hợp lệ.');
  if (!Number.isInteger(lateMinutes) || lateMinutes < 0 || lateMinutes > 240) {
    throw badRequest('Mốc tính muộn phải từ 0 đến 240 phút.');
  }
  const kind = (d.kind ?? 'event') as EventInput['kind'];
  if (kind !== 'meeting' && kind !== 'event' && kind !== 'other') throw badRequest('Loại sự kiện không hợp lệ.');
  return { title, kind, location, startsAt, lateMinutes, audience: sanitizeAudience(d.audience) };
}
