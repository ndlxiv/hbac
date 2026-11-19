/**
 * Time in this system (Plan U, part 0; decided 28/09/2026): every instant is
 * stored in Vietnam time as 'YYYY-MM-DD HH:MM:SS' (defaults are
 * datetime('now', '+7 hours')), next to the wall-clock and calendar-day
 * columns that always were Vietnam time. These are the only conversions.
 * Vietnam has no daylight saving, so the offset is fixed.
 */

export const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/** A stored time as ISO with its offset, for the API: '2026-10-01 19:05:00' → '2026-10-01T19:05:00+07:00'. */
export function vnIso(stored: string): string;
export function vnIso(stored: string | null | undefined): string | null;
export function vnIso(stored: string | null | undefined): string | null {
  if (!stored) return null;
  const s = stored.replace(' ', 'T');
  return /[zZ]|[+-]\d\d:\d\d$/.test(s) ? s : `${s.length === 16 ? `${s}:00` : s}+07:00`;
}

/** Epoch milliseconds of a stored Vietnam time; NaN when unreadable. */
export const vnMs = (stored: string | null | undefined): number => (stored ? Date.parse(vnIso(stored)!) : NaN);

/** Now, as it is stored: '2026-10-01 19:05:00' in Vietnam time. */
export const vnStamp = (nowMs: number = Date.now()): string => new Date(nowMs + VN_OFFSET_MS).toISOString().slice(0, 19).replace('T', ' ');

/** Today in Vietnam, 'YYYY-MM-DD'. */
export const vnDate = (nowMs: number = Date.now()): string => vnStamp(nowMs).slice(0, 10);

/** Whole calendar days from a Vietnam date 'YYYY-MM-DD' to today in Vietnam (negative if it is in the future). */
export function vnDaysSince(day: string, nowMs: number = Date.now()): number {
  const a = Date.parse(`${day.slice(0, 10)}T00:00:00Z`);
  const b = Date.parse(`${vnDate(nowMs)}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/**
 * When a share is due and how late it is (Plan CE A4): the khoản's date plus REMINDER_DAYS_THRESHOLD, the same
 * day the reminders start. Screens and reminder mails say "quá hạn N ngày" from this, never from the khoản's date,
 * which made a 9-day-old khoản read "quá hạn 9 ngày" when it had been due for 7. A date that cannot be read is
 * due on itself and never late.
 */
export function dueOf(day: string, thresholdDays: number, nowMs: number = Date.now()): { dueDate: string; daysPastDue: number } {
  const start = Date.parse(`${day.slice(0, 10)}T00:00:00Z`);
  const days = Number.isFinite(thresholdDays) ? Math.max(0, Math.round(thresholdDays)) : 0;
  if (Number.isNaN(start)) return { dueDate: day, daysPastDue: 0 };
  const dueDate = new Date(start + days * 86_400_000).toISOString().slice(0, 10);
  return { dueDate, daysPastDue: Math.max(0, vnDaysSince(day, nowMs) - days) };
}
