import { parseReminderOffsets, vnMs, vnStamp, type Audience } from '@hbac/contract';
import { getConfigValue } from '../db/config';
import { resolveAudience } from '../db/notification-delivery';
import { attendanceExemptIds } from '../db/teams';
import type { Env } from '../env';
import { eventWhen } from './events';
import { deliverEach } from './inbox';

/**
 * The reminder before an event: each moment the club chose (`EVENT_REMINDER_OFFSETS`, minutes before the start, 1 hour
 * until chosen) tells the people invited, except those already checked in. Run by the minute job (`mailTick`) while
 * `EVENT_REMINDER_ENABLED` is on; every event takes part (the mail is the club's setting, a member turns it off for
 * themselves). The reminder is an in-app notification (`EVENT_REMINDER`) that also goes by mail through the one outbox.
 *
 * Once only per moment: a person's row in `event_reminder_marks` is claimed first, in one statement, and only the rows
 * that statement really inserted are reminded. An event made after a moment passed is reminded at the nearest moment
 * still ahead (with the real time left in its title), never several at once.
 */

const MIN_MS = 60_000;

/**
 * The moment that is due now for an event starting at `startsMs`: the smallest chosen offset already reached while the
 * event has not started, or null (no moment reached yet, or the event began).
 */
export function dueOffset(startsMs: number, nowMs: number, offsets: readonly number[]): number | null {
  if (!(startsMs > nowMs)) return null;
  const reached = offsets.filter((o) => startsMs - o * MIN_MS <= nowMs);
  return reached.length ? Math.min(...reached) : null;
}

/** How far off the event is, for the notification's title. */
export function eventReminderTitle(title: string, startsMs: number, nowMs: number): string {
  const min = Math.max(1, Math.round((startsMs - nowMs) / MIN_MS));
  if (min >= 1440) return `Sự kiện sau ${Math.round(min / 1440)} ngày: ${title}`;
  if (min >= 60) return `Sự kiện sau ${Math.round(min / 60)} giờ: ${title}`;
  return `Sự kiện sau ${min} phút: ${title}`;
}

/**
 * What the reminder says about checking in (Plan DI F): how, and from when it counts as late. Left out for someone
 * not counted in attendance (Plan DI C, the advisors), who need not check in.
 */
export function checkInNote(startsAt: string, lateMinutes: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(startsAt);
  if (!m) return '';
  const total = Number(m[4]) * 60 + Number(m[5]) + Math.max(0, lateMinutes);
  const at = `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  const late = lateMinutes > 0 ? `Đến sau ${at} (quá ${lateMinutes} phút từ lúc bắt đầu) sẽ tính là đi muộn.` : `Đến sau ${at} sẽ tính là đi muộn.`;
  return `Điểm danh: khi đến nơi, quét mã QR trên màn hình của sự kiện bằng điện thoại đã đăng nhập. ${late}`;
}

interface DueRow {
  id: number;
  title: string;
  location: string;
  starts_at: string;
  audience: string;
  late_minutes: number;
}

export async function remindEventsDue(env: Env, nowMs = Date.now()): Promise<{ ok: boolean; summary: string; people: number }> {
  const offsets = parseReminderOffsets(await getConfigValue(env.DB, 'EVENT_REMINDER_OFFSETS', ''));
  if (offsets.length === 0) return { ok: true, summary: 'không có mốc nhắc', people: 0 };
  // Events starting between now and the furthest moment; starts_at is Vietnam time, 'YYYY-MM-DDTHH:mm'.
  const from = vnStamp(nowMs).slice(0, 16).replace(' ', 'T');
  const to = vnStamp(nowMs + Math.max(...offsets) * MIN_MS).slice(0, 16).replace(' ', 'T');
  const { results } = await env.DB.prepare(
    `SELECT id, title, location, starts_at, audience, late_minutes FROM events
     WHERE replace(starts_at, ' ', 'T') > ?1 AND replace(starts_at, ' ', 'T') <= ?2 ORDER BY starts_at, id`,
  ).bind(from, to).all<DueRow>();
  const due = results.flatMap((e) => {
    const startsMs = vnMs(e.starts_at.replace('T', ' '));
    const offset = dueOffset(startsMs, nowMs, offsets);
    return offset === null ? [] : [{ e, startsMs, offset }];
  });
  if (due.length === 0) return { ok: true, summary: 'không có sự kiện cần nhắc', people: 0 };

  // Those not counted in attendance (Plan DI C, the advisors) get the reminder without the check-in note.
  const exempt = await attendanceExemptIds(env.DB);
  let people = 0;
  for (const { e, startsMs, offset } of due) {
    const audience = JSON.parse(e.audience) as Audience;
    const expected = await resolveAudience(env.DB, audience);
    if (expected.length === 0) continue;
    // Claim first: only the people this statement inserted are reminded. Those checked in already, and those
    // reminded at this moment, are left out by the statement itself. The ids travel as one JSON parameter (D1 binds 100).
    const { results: claimed } = await env.DB.prepare(
      `INSERT OR IGNORE INTO event_reminder_marks (event_id, member_id, offset_minutes)
       SELECT ?1, CAST(j.value AS INTEGER), ?3 FROM json_each(?2) j
       WHERE CAST(j.value AS INTEGER) NOT IN (SELECT member_id FROM event_checkins WHERE event_id = ?1)
       RETURNING member_id`,
    ).bind(e.id, JSON.stringify(expected), offset).all<{ member_id: number }>();
    if (claimed.length === 0) continue;
    const place = e.location ? `, tại ${e.location}` : '';
    await deliverEach(
      env,
      claimed.map((c) => ({
        memberId: c.member_id,
        kind: 'EVENT_REMINDER' as const,
        title: eventReminderTitle(e.title, startsMs, nowMs),
        body: exempt.has(c.member_id) ? `Sự kiện diễn ra lúc ${eventWhen(e.starts_at)}${place}.` : `Sự kiện diễn ra lúc ${eventWhen(e.starts_at)}${place}.\n${checkInNote(e.starts_at, e.late_minutes)}`,
        link: `/home?day=${e.starts_at.slice(0, 10)}&event=${e.id}`,
        audience,
        // Plan DX 4: one channel message per moment, whoever is reminded in a later run; a new start is a new one.
        webhookKey: `ev:${e.id}:${offset}:${e.starts_at.replace(' ', 'T')}`,
      })),
    );
    people += claimed.length;
  }
  return { ok: true, summary: `${due.length} sự kiện, nhắc ${people} người`, people };
}
