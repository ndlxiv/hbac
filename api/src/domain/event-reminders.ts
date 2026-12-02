import { vnDate, vnStamp, type Audience } from '@hbac/contract';
import { getConfigValue } from '../db/config';
import { resolveAudience } from '../db/notification-delivery';
import { attendanceExemptIds } from '../db/teams';
import type { Env } from '../env';
import { eventWhen } from './events';
import { deliverEach } from './inbox';

/**
 * The mail that reminds people of an event the day before (Plan DI F). A job of the hourly cron (`events`, switched
 * on and timed in Cài đặt, Thông báo tự động) takes the events starting `daysBefore` days from today that chose to remind
 * (`events.remind_by_mail`) and tells the people invited, except those already checked in. The reminder is an in-app
 * notification (`EVENT_REMINDER`) that also goes by mail through the one outbox, like every system mail.
 *
 * Once only: a person's row in `event_reminders` is claimed first, in one statement, and only the rows that statement
 * really inserted are reminded; a rerun of the job, or two at once, claims nothing the second time.
 */

const DAY_MS = 86_400_000;

/** How many days ahead, from the setting; anything but a whole number from 0 to 14 means tomorrow. */
export function reminderDaysAhead(raw: string | undefined): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 && n <= 14 ? n : 1;
}

export interface ReminderCandidate {
  /** 'YYYY-MM-DDTHH:mm' or with a space, Vietnam time. */
  startsAt: string;
  remindByMail: boolean;
}

/**
 * Is this event to be reminded now: it chose to be, it starts on the day `daysAhead` days from today (Vietnam time)
 * and it has not started yet (a same-day job after the start would remind of an event already over).
 */
export function eventIsDue(e: ReminderCandidate, nowMs: number, daysAhead: number): boolean {
  if (!e.remindByMail) return false;
  if (e.startsAt.slice(0, 10) !== vnDate(nowMs + daysAhead * DAY_MS)) return false;
  return e.startsAt.slice(0, 16).replace(' ', 'T') > vnStamp(nowMs).slice(0, 16).replace(' ', 'T');
}

/** The notification's title: how far off the event is. */
export function eventReminderTitle(title: string, daysAhead: number): string {
  if (daysAhead <= 0) return `Sự kiện hôm nay: ${title}`;
  if (daysAhead === 1) return `Sự kiện ngày mai: ${title}`;
  return `Sự kiện sau ${daysAhead} ngày: ${title}`;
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
  remind_by_mail: number;
  late_minutes: number;
}

export async function remindEventsDue(env: Env, nowMs = Date.now()): Promise<{ ok: boolean; summary: string }> {
  const ahead = reminderDaysAhead(await getConfigValue(env.DB, 'EVENT_REMINDER_DAYS_BEFORE', '1'));
  const day = vnDate(nowMs + ahead * DAY_MS);
  const { results } = await env.DB.prepare(
    `SELECT id, title, location, starts_at, audience, remind_by_mail, late_minutes FROM events
     WHERE remind_by_mail = 1 AND substr(starts_at, 1, 10) = ? ORDER BY starts_at, id`,
  ).bind(day).all<DueRow>();
  const due = results.filter((e) => eventIsDue({ startsAt: e.starts_at, remindByMail: e.remind_by_mail === 1 }, nowMs, ahead));
  if (due.length === 0) return { ok: true, summary: 'không có sự kiện cần nhắc' };

  // Those not counted in attendance (Plan DI C, the advisors) get the reminder without the check-in note.
  const exempt = await attendanceExemptIds(env.DB);
  let people = 0;
  for (const e of due) {
    const expected = await resolveAudience(env.DB, JSON.parse(e.audience) as Audience);
    if (expected.length === 0) continue;
    // Claim first: only the people this statement inserted are reminded. Those checked in already, and those
    // reminded before, are left out by the statement itself. The ids travel as one JSON parameter (D1 binds 100).
    const { results: claimed } = await env.DB.prepare(
      `INSERT OR IGNORE INTO event_reminders (event_id, member_id)
       SELECT ?1, CAST(j.value AS INTEGER) FROM json_each(?2) j
       WHERE CAST(j.value AS INTEGER) NOT IN (SELECT member_id FROM event_checkins WHERE event_id = ?1)
       RETURNING member_id`,
    ).bind(e.id, JSON.stringify(expected)).all<{ member_id: number }>();
    if (claimed.length === 0) continue;
    const place = e.location ? `, tại ${e.location}` : '';
    await deliverEach(
      env,
      claimed.map((c) => ({
        memberId: c.member_id,
        kind: 'EVENT_REMINDER' as const,
        title: eventReminderTitle(e.title, ahead),
        body: exempt.has(c.member_id) ? `Sự kiện diễn ra lúc ${eventWhen(e.starts_at)}${place}.` : `Sự kiện diễn ra lúc ${eventWhen(e.starts_at)}${place}.\n${checkInNote(e.starts_at, e.late_minutes)}`,
        link: `/portal?cal=${e.starts_at.slice(0, 7)}&day=${e.starts_at.slice(0, 10)}&event=${e.id}#portal-cal`,
      })),
    );
    people += claimed.length;
  }
  return { ok: true, summary: `${due.length} sự kiện, nhắc ${people} người` };
}
