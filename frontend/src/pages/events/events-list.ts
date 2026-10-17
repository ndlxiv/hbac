/** Which events the list shows (Plan BD): all, those still to start, or those started. */
export type EventFilter = 'all' | 'upcoming' | 'past';

/**
 * Events split by their start against now, both Vietnam wall-clock strings 'YYYY-MM-DDTHH:mm'
 * (compared as text: same zone, same shape). An event on screen right now counts as upcoming:
 * it is still being run. Upcoming soonest first; past most recent first.
 */
export function filterEvents<T extends { startsAt: string; live: boolean }>(events: T[], filter: EventFilter, now: string): T[] {
  const upcoming = (e: T) => e.live || e.startsAt >= now;
  if (filter === 'upcoming') return events.filter(upcoming).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  if (filter === 'past') return events.filter((e) => !upcoming(e)).sort((a, b) => b.startsAt.localeCompare(a.startsAt));
  return events;
}

/** The date block of a row: "TH 10" over "20" (month and day of a wall-clock string). */
export function dateBlock(startsAt: string): { month: string; day: string } {
  const m = /^\d{4}-(\d{2})-(\d{2})/.exec(startsAt);
  return m ? { month: `TH ${Number(m[1])}`, day: m[2]! } : { month: '', day: '' };
}

const WEEKDAY = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

/** When an event is, as drawn (Plan BF): "Thứ 2, 20/10 · 18:30", read from its wall-clock string. */
export function eventWhen(startsAt: string, withYear = false): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(startsAt);
  if (!m) return startsAt;
  const day = WEEKDAY[new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay()];
  return `${day}, ${m[3]}/${m[2]}${withYear ? `/${m[1]}` : ''} · ${m[4]}:${m[5]}`;
}

/** When one counts as late (Plan BF: "sau 14:15"): the start plus the late mark, on the wall clock. */
export function lateFrom(startsAt: string, lateMinutes: number): string {
  const m = /T(\d{2}):(\d{2})/.exec(startsAt);
  if (!m) return `${lateMinutes} phút`;
  const t = (Number(m[1]) * 60 + Number(m[2]) + lateMinutes) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}
